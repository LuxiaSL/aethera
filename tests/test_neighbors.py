"""neighbors: friends' sites, from aethera/neighbors.json."""

import json
from pathlib import Path

from fastapi.testclient import TestClient

from aethera.api import neighbors
from aethera.api.neighbors import DIRECTORY, HOUSES, Neighbor, load_neighbors


def _write(tmp_path: Path, data: object) -> Path:
    path = tmp_path / "neighbors.json"
    path.write_text(data if isinstance(data, str) else json.dumps(data), encoding="utf-8")
    return path


def test_the_real_list_is_valid():
    """The site skips a bad entry and carries on; this is where it gets caught."""
    entries = json.loads(DIRECTORY.read_text(encoding="utf-8"))
    for entry in entries:
        Neighbor.model_validate(entry)
    assert len(load_neighbors()) == len(entries)


def test_a_bad_entry_is_left_out(tmp_path: Path):
    street = load_neighbors(_write(tmp_path, [
        {"name": "ok", "url": "https://www.example.com"},
        {"name": "script", "url": "javascript:alert(1)"},
        {"name": "no url"},
        {"name": "typo", "url": "https://example.com", "colour": "#ffffff"},
        {"name": "lost button", "url": "https://example.com", "button": "nope.gif"},
        "not even an object",
    ]))
    assert [n["name"] for n in street] == ["ok"]
    assert street[0]["host"] == "example.com"
    assert street[0]["house"] in HOUSES


def test_an_unreadable_list_is_an_empty_street(tmp_path: Path):
    assert load_neighbors(tmp_path / "missing.json") == []
    assert load_neighbors(_write(tmp_path, "[{,")) == []
    assert load_neighbors(_write(tmp_path, {"name": "x"})) == []


def test_page_links_out_in_a_new_tab(client: TestClient, monkeypatch, tmp_path: Path):
    street = load_neighbors(_write(tmp_path, [{"name": "<b>friend</b>", "url": "https://example.com/~me"}]))
    monkeypatch.setattr(neighbors, "NEIGHBORS", street)
    html = client.get("/neighbors").text
    assert 'href="https://example.com/~me" target="_blank" rel="noopener"' in html
    assert "<b>friend</b>" not in html


def test_empty_street(client: TestClient, monkeypatch):
    monkeypatch.setattr(neighbors, "NEIGHBORS", [])
    r = client.get("/neighbors")
    assert r.status_code == 200
    assert "no neighbors yet" in r.text


def test_houses_are_square_with_the_page():
    for name, rows in HOUSES.items():
        assert len(rows) == 12 and {len(r) for r in rows} == {16}, name
