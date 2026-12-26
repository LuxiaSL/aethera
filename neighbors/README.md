# neighbors

The street at [`/neighbors`](https://aetherawi.red/neighbors): a house for each
friend's site, on foot. `←` `→` (or `a` `d`, the wheel, a tap) walk, and `↑` or
`Enter` goes in. `Space`, or a tap on yourself, hops.

The others you see are the other people on the page (`src/company.ts` and
`aethera/api/street.py`). Each is a position and a colour, with no name, and
nothing is kept.

To add a friend, put them in `aethera/neighbors.json` (the fields are in
`aethera/api/neighbors.py`). They get a plain house in their colour straight
away. To build them their own, add a `House` to `src/houses.ts` and name it in
their entry's `"house"`.

Nothing on the street flashes or strobes. Keep it that way.

`npm ci && npm run build` writes `aethera/static/neighbors/neighbors.js`, which
is committed. The room's neighbors screen runs the same street from this
source, so rebuild `oikos/` as well.
