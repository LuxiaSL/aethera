"""/ws/neighbors: who else is out on the street."""

import asyncio
import json

from fastapi.testclient import TestClient

from aethera.api import street
from aethera.api.street import Pavement


class FakeSocket:
    def __init__(self, broken: bool = False) -> None:
        self.got: list[dict] = []
        self.broken = broken
        self.closed = False

    async def send_text(self, data: str) -> None:
        if self.broken:
            raise RuntimeError("gone")
        self.got.append(json.loads(data))

    async def close(self, code: int = 1000) -> None:
        self.closed = True


def test_walkers_see_each_other_come_move_and_go():
    async def run() -> None:
        p, a, b = Pavement(), FakeSocket(), FakeSocket()
        wa = p.join(a, "1")
        assert wa
        p.step(wa, '{"x": 40, "to": 200}')
        await p.tick()
        assert a.got == [{"you": wa.id, "all": [[wa.id, 40, 200, wa.tint]]}]

        wb = p.join(b, "2")
        assert wb
        await p.tick()
        assert b.got[0]["all"] == [[wa.id, 40, 200, wa.tint]]
        assert len(a.got) == 1, "nobody is announced before they say where they are"

        p.step(wb, '{"x": 10, "to": null, "hop": 1}')
        await p.tick()
        assert a.got[-1] == {"moved": [[wb.id, 10, None, wb.tint]], "hops": [wb.id], "left": []}

        p.leave(wb)
        await p.tick()
        assert a.got[-1]["left"] == [wb.id]
        n = len(a.got)
        await p.tick()
        assert len(a.got) == n, "a still street is silent"
        p.leave(wa)

    asyncio.run(run())


def test_nonsense_and_floods_are_ignored():
    async def run() -> None:
        p = Pavement()
        w = p.join(FakeSocket(), "1")
        assert w
        for raw in ("", "[]", '{"x": -5}', '{"x": 1e999}', '{"x": "<b>"}', '{"x": 1, "pad": "' + "a" * 200 + '"}'):
            p.step(w, raw)
        assert not w.placed
        for i in range(200):
            p.step(w, json.dumps({"x": i}))
        assert w.x < 60
        p.leave(w)

    asyncio.run(run())


def test_the_street_has_room_for_only_so_many(monkeypatch):
    async def run() -> None:
        p = Pavement()
        monkeypatch.setattr(street, "MAX_WALKERS", 4)
        monkeypatch.setattr(street, "MAX_PER_IP", 2)
        assert p.join(FakeSocket(), "1") and p.join(FakeSocket(), "1")
        assert p.join(FakeSocket(), "1") is None
        assert p.join(FakeSocket(), "2") and p.join(FakeSocket(), "3")
        assert p.join(FakeSocket(), "4") is None
        p.walkers.clear()

    asyncio.run(run())


def test_a_dead_socket_does_not_hold_up_the_rest():
    async def run() -> None:
        p, ok, dead = Pavement(), FakeSocket(), FakeSocket(broken=True)
        assert p.join(ok, "1") and p.join(dead, "2")
        await p.tick()
        assert ok.got and dead.closed and len(p.walkers) == 1
        p.walkers.clear()

    asyncio.run(run())


def test_the_socket_answers(client: TestClient):
    with client.websocket_connect("/ws/neighbors") as ws:
        ws.send_text('{"x": 30, "to": null}')
        assert ws.receive_json()["you"] >= 1
