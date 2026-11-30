# Portishead Line: New Stations & Road Layout (unofficial map)

An interactive map of the reopening Portishead railway: the route to Bristol Temple Meads, the new stations at Portishead and Pill, and the road changes around the Harbour Road / Quays Avenue roundabout. You can compare today's roads with the new layout, switch layers on and off, and jump to the main changes.

**Unofficial.** Made by a local resident from published plans and information boards. It is not produced or endorsed by Network Rail, GWR, North Somerset Council or the West of England Mayoral Combined Authority. Positions are approximate.

## Sharing links to specific changes

Each "Key changes" view has its own link, for example:

- `…/portishead-railway/#line`: the whole line to Bristol Temple Meads
- `…/portishead-railway/#pill`: the new Pill station
- `…/portishead-railway/#roundabout`: the moved roundabout and Phoenix Way
- `…/portishead-railway/#station`: the station and Car Park A
- `…/portishead-railway/#quays`: Quays Avenue bus stops and crossing
- `…/portishead-railway/#boulevard`: Car Park B and the footpath/cycleway
- `…/portishead-railway/#south`: Quays Avenue south of the station
- `…/portishead-railway/#trinity`: Trinity Primary School footbridge

## Facebook/GitHub Pages note

Update the `og:url` and `og:image` lines near the top of `index.html`. Facebook needs those to be full web addresses to show the preview card. After publishing, paste the link into the [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/) and press "Scrape Again" so Facebook picks up the preview image.

## Running locally

```
./run.sh
```

Then open <http://localhost:8000>. The page has to be served over HTTP, not opened as a file, because it loads `data/portishead-layout.geojson` and `data/route.geojson`.

## Files

- `index.html`, `styles.css`, `app.js`: the page (plain HTML/CSS/JS, MapLibre GL JS from unpkg)
- `data/portishead-layout.geojson`: the traced Portishead layout (roads, station, car parks, crossings, landscaping, local landmarks)
- `data/route.geojson`: the line to Temple Meads (from OpenStreetMap) and the Pill station platform, ramp and forecourt
- `social-preview.png`: the image shown when the link is shared
- `run.sh`: starts a local Python HTTP server on port 8000

## Sources

- DCO plan 2.38, *Portishead Station Car Park Layout, Landscaping and New Boulevard and Access Plan* (Planning Inspectorate project TR040011, November 2019)
- West of England / North Somerset Council / Network Rail / GWR "Portishead" road changes information board
- North Somerset planning application 24/P/0474/DCW (Portishead station design, 2024)
- North Somerset planning application 24/P/0749/DCW (Pill station, 2024)
- Track alignment from OpenStreetMap, © OpenStreetMap contributors, available under the [Open Database Licence](https://www.openstreetmap.org/copyright)
- [Portishead Railway Group](https://portisheadrailwaygroup.org/) news and construction updates

The source drawings aren't included in this repository because they're based on Ordnance Survey mapping that can't be redistributed. Follow the links above instead.
