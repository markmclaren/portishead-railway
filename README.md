# Portishead Station & New Road Layout (unofficial map)

An interactive map of the new Portishead railway station and the road changes around the Harbour Road / Quays Avenue roundabout. You can compare today's roads with the new layout, switch layers on and off, and jump to the main changes.

**Unofficial.** Made by a local resident from published plans and information boards. It is not produced or endorsed by Network Rail, GWR, North Somerset Council or the West of England Mayoral Combined Authority. Positions are approximate.

Official updates: [Network Rail – The Portishead Line](https://www.networkrail.co.uk/running-the-railway/our-routes/western/the-portishead-line/)

## Shareable links

Each "Key changes" view has its own link, for example:

- `…/portishead-railway/#roundabout`: the moved roundabout and Phoenix Way
- `…/portishead-railway/#station`: the station and Car Park A
- `…/portishead-railway/#quays`: Quays Avenue bus stops and crossing
- `…/portishead-railway/#boulevard`: Car Park B and the walking/cycling route
- `…/portishead-railway/#south`: Quays Avenue south of the station
- `…/portishead-railway/#trinity`: Trinity Primary School footbridge

## Publishing on GitHub Pages

1. Create a public repository called `portishead-railway` and upload the contents of this folder (including the hidden `.nojekyll` file).
2. In the repository, go to **Settings → Pages**, set **Source** to *Deploy from a branch*, and choose `main` / `(root)`.
3. The site will appear at `https://<your-username>.github.io/portishead-railway/`.

If your username or repository name differs from `markmclaren/portishead-railway`, update the `og:url` and `og:image` lines near the top of `index.html`. Facebook needs those to be full web addresses to show the preview card. After publishing, paste the link into the [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/) and press "Scrape Again" so Facebook picks up the preview image.

## Running locally

```
python3 -m http.server 8000
```

Then open <http://localhost:8000>. The page has to be served over HTTP, not opened as a file, because it loads `data/portishead-layout.geojson`.

## Files

- `index.html`, `styles.css`, `app.js`: the page (plain HTML/CSS/JS, MapLibre GL JS from unpkg)
- `data/portishead-layout.geojson`: the traced layout (roads, station, car parks, crossings, landscaping, local landmarks)
- `social-preview.png`: the image shown when the link is shared

## Sources

- DCO plan 2.38, *Portishead Station Car Park Layout, Landscaping and New Boulevard and Access Plan* (Planning Inspectorate project TR040011, November 2019)
- West of England / North Somerset Council / Network Rail / GWR "Portishead" road changes information board
- North Somerset planning application 24/P/0474/DCW (station design, 2024)
- [Portishead Railway Group](https://portisheadrailwaygroup.org/) news and construction updates

The source drawings aren't included in this repository because they're based on Ordnance Survey mapping that can't be redistributed. Follow the links above instead.

Background map: [OpenFreeMap](https://openfreemap.org/) © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
