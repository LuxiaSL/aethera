"""
neighbors — other people's sites, as a street at night.

Everyone in `aethera/neighbors.json` gets a house: on the page at /neighbors,
and on the neighbors screen in the room. Each entry:

    {
      "name": "a friend",                  required
      "url": "https://example.com",        required, http(s)
      "blurb": "what's there",             optional, one line
      "color": "#ff8fc7",                  optional, the roof (else the street picks)
      "house": "cottage",                  optional: cottage | tower | annex
      "button": "friend.gif"               optional, their 88x31, in static/neighbors/
    }

A bad entry is logged and left out, so a typo here can't take the homepage
down with it; tests/test_neighbors.py fails on one before it deploys.
"""

import json
import logging
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, ConfigDict, Field, HttpUrl, ValidationError, field_validator

from aethera.utils.templates import templates

logger = logging.getLogger(__name__)

router = APIRouter(tags=["neighbors"])

PACKAGE = Path(__file__).resolve().parents[1]
DIRECTORY = PACKAGE / "neighbors.json"
BUTTONS = PACKAGE / "static" / "neighbors"

HouseName = Literal["cottage", "tower", "annex"]

# Pixels: r roof, # wall, w window, d door, c chimney. The page draws these as
# SVG and the room's screen as canvas, from this one copy.
HOUSES: dict[HouseName, list[str]] = {
    "cottage": [
        "...........c....",
        "......rr...c....",
        ".....rrrr..c....",
        "....rrrrrr.c....",
        "...rrrrrrrrr....",
        "..rrrrrrrrrrrr..",
        ".rrrrrrrrrrrrrr.",
        "..############..",
        "..#ww#####ww##..",
        "..#ww#dd##ww##..",
        "..####dd######..",
        "..####dd######..",
    ],
    "tower": [
        "....c...........",
        "...rrrrrrrrrr...",
        "...##########...",
        "...#ww#ww#ww#...",
        "...#ww#ww#ww#...",
        "...##########...",
        "...#ww#ww#ww#...",
        "...#ww#ww#ww#...",
        "...##########...",
        "...#ww#dd#ww#...",
        "...#ww#dd#ww#...",
        "...####dd####...",
    ],
    "annex": [
        "....rrrr........",
        "...rrrrrr.......",
        "..rrrrrrrr......",
        "..########......",
        "..#ww##ww#......",
        "..#ww##ww#......",
        "..########......",
        "..########rrrrr.",
        "..#############.",
        "..#ww#dd##ww###.",
        "..#ww#dd##ww###.",
        "..####dd#######.",
    ],
}

ROOFS = ("#ff8fc7", "#7fd8ff", "#ffd166", "#9be07a", "#c9a0ff", "#ff9b73")


class Neighbor(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=40)
    url: HttpUrl
    blurb: str = Field(default="", max_length=120)
    color: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    house: HouseName | None = None
    button: str | None = Field(default=None, pattern=r"^[\w-]+\.(gif|png|webp|jpg)$")

    @field_validator("button")
    @classmethod
    def _button_exists(cls, value: str | None) -> str | None:
        if value is not None and not (BUTTONS / value).is_file():
            raise ValueError(f"no such file: static/neighbors/{value}")
        return value


def load_neighbors(path: Path = DIRECTORY) -> list[dict]:
    """Every valid entry, ready to draw. Never raises: see the module docstring."""
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(raw, list):
            raise ValueError("expected a list")
    except (OSError, ValueError) as e:
        logger.error("neighbors: cannot read %s: %s", path, e)
        return []

    street: list[dict] = []
    kinds = list(HOUSES)
    for n, item in enumerate(raw):
        try:
            who = Neighbor.model_validate(item)
        except ValidationError as e:
            logger.error("neighbors: entry %d left out: %s", n, e)
            continue
        i = len(street)
        url = str(who.url)
        street.append({
            "name": who.name,
            "url": url,
            "host": (urlsplit(url).hostname or "").removeprefix("www."),
            "blurb": who.blurb,
            "color": who.color or ROOFS[i % len(ROOFS)],
            "house": who.house or kinds[i % len(kinds)],
            "button": who.button,
        })
    return street


def _runs(rows: list[str]) -> list[tuple[int, int, int, str]]:
    """(x, y, width, pixel) for each horizontal run, so a house is ~40 rects."""
    out: list[tuple[int, int, int, str]] = []
    for y, row in enumerate(rows):
        x = 0
        while x < len(row):
            end = x
            while end < len(row) and row[end] == row[x]:
                end += 1
            if row[x] != ".":
                out.append((x, y, end - x, "wall" if row[x] == "#" else row[x]))
            x = end
    return out


NEIGHBORS: list[dict] = load_neighbors()
_HOUSE_RUNS = {name: _runs(rows) for name, rows in HOUSES.items()}


@router.get("/neighbors", response_class=HTMLResponse)
def neighbors_page(request: Request):
    return templates.TemplateResponse(
        request=request,
        name="neighbors/street.html",
        context={"neighbors": NEIGHBORS, "houses": _HOUSE_RUNS},
    )
