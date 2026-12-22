"""
heresiarch — the roguelike, at /heresiarch/.

In production this path never reaches the app: the proxy in front of æthera
(Caddy, /etc/caddy/heresiarch.caddy) passes /heresiarch/* straight through to
the game's GitHub Pages build, so it is served same-origin and the oikos room
can tune it in. The game is a static bundle (a Python engine in wasm); its
saves live in the visitor's browser.

These routes are the app's own answer for when no proxy is in front (local
development, tests): a page that frames the published build, so the tape
still plays and a tuned-in screen still shows the real game.
"""

from fastapi import APIRouter
from fastapi.responses import HTMLResponse, RedirectResponse

router = APIRouter(tags=["heresiarch"])

PUBLISHED = "https://luxiasl.github.io/heresiarch/"

_FALLBACK = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>heresiarch | æthera</title>
<style>
  html, body {{ margin: 0; height: 100%; background: #0d0d12; }}
  iframe {{ border: 0; width: 100%; height: 100%; display: block; }}
</style>
</head>
<body>
<iframe src="{PUBLISHED}" title="heresiarch" allow="fullscreen"></iframe>
</body>
</html>
"""


@router.get("/heresiarch", include_in_schema=False)
async def heresiarch_bare() -> RedirectResponse:
    return RedirectResponse("/heresiarch/", status_code=308)


@router.get("/heresiarch/", response_class=HTMLResponse)
async def heresiarch_fallback() -> HTMLResponse:
    return HTMLResponse(_FALLBACK)
