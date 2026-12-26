"""
street — whoever else is out on /neighbors right now.

  /ws/neighbors
    client → {x, to}          walking from x to `to`, or stopped at x (to: null)
             {x, to, hop: 1}  the same, and a hop
    server → {you, all: [walker]}                   once, on arrival
             {moved: [walker], hops: [id], left: [id]}   every change since the last tick
    walker = [id, x, to, tint]

Everyone is a position and a colour: no names, no words, nothing kept. Only
the page opens this, and only while somebody can see it; the room's screen
doesn't. One task does all the sending, so a socket never has two writers.
"""

import asyncio
import json
import logging
import time
from dataclasses import dataclass, field
from itertools import count
from typing import Protocol

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field, ValidationError

from aethera.utils.rate_limit import check_rate_limit

logger = logging.getLogger(__name__)

router = APIRouter(tags=["neighbors"])

TICK_S = 0.2
SEND_S = 2.0
MAX_WALKERS = 60
MAX_PER_IP = 6
JOINS_PER_MIN = 30
MAX_FRAME = 128
#: steps a second a client may send, and how many it may save up
STEP_RATE = 10.0
STEP_BURST = 20.0
TINTS = 8


class Socket(Protocol):
    async def send_text(self, data: str) -> None: ...

    async def close(self, code: int = 1000) -> None: ...


class Step(BaseModel):
    x: int = Field(ge=0, le=100_000)
    to: int | None = Field(default=None, ge=0, le=100_000)
    hop: bool = False


@dataclass(eq=False)
class Walker:
    id: int
    ip: str
    socket: Socket
    tint: int
    x: int = 0
    to: int | None = None
    #: hasn't been told who is here yet
    fresh: bool = True
    #: has said where they are, so the others can see them
    placed: bool = False
    tokens: float = STEP_BURST
    at: float = field(default_factory=time.monotonic)

    def seen(self) -> list[int | None]:
        return [self.id, self.x, self.to, self.tint]


class Pavement:
    def __init__(self) -> None:
        self.walkers: dict[int, Walker] = {}
        self._ids = count(1)
        self._moved: set[int] = set()
        self._hops: set[int] = set()
        self._left: set[int] = set()
        self._task: asyncio.Task[None] | None = None

    def join(self, socket: Socket, ip: str) -> Walker | None:
        """None when the street is full, or that address has enough people on it."""
        if len(self.walkers) >= MAX_WALKERS or sum(w.ip == ip for w in self.walkers.values()) >= MAX_PER_IP:
            return None
        n = next(self._ids)
        walker = self.walkers[n] = Walker(id=n, ip=ip, socket=socket, tint=n % TINTS)
        if self._task is None or self._task.done():
            self._task = asyncio.create_task(self._run())
        return walker

    def step(self, walker: Walker, raw: str) -> None:
        """Anything malformed or too fast is ignored: the next step corrects it."""
        now = time.monotonic()
        walker.tokens = min(STEP_BURST, walker.tokens + (now - walker.at) * STEP_RATE)
        walker.at = now
        if walker.tokens < 1 or len(raw) > MAX_FRAME:
            return
        walker.tokens -= 1
        try:
            step = Step.model_validate_json(raw)
        except ValidationError:
            return
        walker.x, walker.to, walker.placed = step.x, step.to, True
        self._moved.add(walker.id)
        if step.hop:
            self._hops.add(walker.id)

    def leave(self, walker: Walker) -> None:
        if self.walkers.pop(walker.id, None) and walker.placed:
            self._left.add(walker.id)

    async def tick(self) -> None:
        moved = [w.seen() for i in sorted(self._moved) if (w := self.walkers.get(i))]
        hops, left = sorted(self._hops & self.walkers.keys()), sorted(self._left)
        self._moved.clear()
        self._hops.clear()
        self._left.clear()
        news = json.dumps({"moved": moved, "hops": hops, "left": left}) if moved or left else None

        sends = []
        for w in list(self.walkers.values()):
            if w.fresh:
                w.fresh = False
                here = [o.seen() for o in self.walkers.values() if o.placed]
                sends.append(self._send(w, json.dumps({"you": w.id, "all": here})))
            elif news:
                sends.append(self._send(w, news))
        if sends:
            await asyncio.gather(*sends)

    async def _send(self, walker: Walker, data: str) -> None:
        try:
            await asyncio.wait_for(walker.socket.send_text(data), timeout=SEND_S)
        except Exception:  # gone, or too slow to walk with
            self.leave(walker)
            try:
                await asyncio.wait_for(walker.socket.close(), timeout=SEND_S)
            except Exception:
                pass  # already closed

    async def _run(self) -> None:
        while self.walkers:
            await asyncio.sleep(TICK_S)
            try:
                await self.tick()
            except Exception:
                logger.exception("street: a tick failed")


pavement = Pavement()


@router.websocket("/ws/neighbors")
async def street_socket(websocket: WebSocket) -> None:
    await websocket.accept()
    ip = websocket.client.host if websocket.client else "unknown"  # never sent out
    allowed, _ = check_rate_limit(f"street:{ip}", window=60, max_requests=JOINS_PER_MIN)
    walker = pavement.join(websocket, ip) if allowed else None
    if walker is None:
        await websocket.close(code=4003)
        return
    try:
        while True:
            pavement.step(walker, await websocket.receive_text())
    except WebSocketDisconnect:
        pass
    except Exception as e:
        logger.warning("street: a walker dropped: %s", e)
    finally:
        pavement.leave(walker)
