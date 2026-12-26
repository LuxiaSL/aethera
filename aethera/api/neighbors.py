"""
neighbors — other people's sites, as a street at night.

Everyone in `aethera/neighbors.json` gets a house, on the page at /neighbors
and on the neighbors screen in the room. Each entry:

    {
      "name": "a friend",                  required
      "url": "https://example.com",        required, http(s)
      "blurb": "what's there",             optional, one line
      "color": "#ff8fc7",                  optional (else the street picks)
      "house": "synestheizure"             optional: one built by hand, by its
    }                                      name in neighbors/src/houses.ts

A bad entry is logged and left out, so a typo here can't take the homepage
down with it; tests/test_neighbors.py fails on one before it deploys.
"""

import json
import logging
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, ConfigDict, Field, HttpUrl, ValidationError

from aethera.utils.templates import templates

logger = logging.getLogger(__name__)

router = APIRouter(tags=["neighbors"])

PACKAGE = Path(__file__).resolve().parents[1]
DIRECTORY = PACKAGE / "neighbors.json"

ROOFS = ("#ff8fc7", "#7fd8ff", "#ffd166", "#9be07a", "#c9a0ff", "#ff9b73")


class Neighbor(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=40)
    url: HttpUrl
    blurb: str = Field(default="", max_length=120)
    color: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    house: str | None = Field(default=None, pattern=r"^[a-z0-9_-]+$")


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
            "house": who.house,
        })
    return street


NEIGHBORS: list[dict] = load_neighbors()


@router.get("/neighbors", response_class=HTMLResponse)
def neighbors_page(request: Request):
    return templates.TemplateResponse(
        request=request,
        name="neighbors/street.html",
        context={"neighbors": NEIGHBORS},
    )
