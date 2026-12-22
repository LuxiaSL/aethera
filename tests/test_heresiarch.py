"""heresiarch at /heresiarch/: the app's own fallback when no proxy is in front.

Production serves the path from Caddy (a pass-through to the game's Pages
build); these routes only answer in local development and tests.
"""

from fastapi.testclient import TestClient

from aethera.api.heresiarch import PUBLISHED
from aethera.main import app

client = TestClient(app)


def test_fallback_frames_the_published_build():
    r = client.get("/heresiarch/")
    assert r.status_code == 200
    assert f'src="{PUBLISHED}"' in r.text
    # same-origin framing rules still apply: oikos can tune it in, nobody else
    assert r.headers["Content-Security-Policy"] == "frame-ancestors 'self'"


def test_bare_path_gains_its_slash():
    r = client.get("/heresiarch", follow_redirects=False)
    assert r.status_code == 308
    assert r.headers["location"] == "/heresiarch/"
