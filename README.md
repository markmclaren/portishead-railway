# Portishead Line: New Stations & Road Layout (unofficial map)

[![Parody departure board: Portishead to Bristol Temple Meads, counting down to 2028](departures.svg)](https://markmclaren.github.io/portishead-railway/)

An interactive map of the reopening Portishead railway: the route to Bristol Temple Meads, the new stations at Portishead and Pill, and the road changes around the Harbour Road / Quays Avenue roundabout. You can compare today's roads with the new layout, switch layers on and off, jump to the main changes, and ride the line in 3D.

**Unofficial.** Made by a local resident from published plans and information boards. It is not produced or endorsed by Network Rail, GWR, North Somerset Council or the West of England Mayoral Combined Authority. Positions are approximate.

Official updates: [Network Rail – The Portishead Line](https://www.networkrail.co.uk/running-the-railway/our-routes/western/the-portishead-line/)

## Shareable links

Each "Key changes" view has its own link, for example:

- `…/portishead-railway/#ride`: opens the 3D ride along the line, ready to play
- `…/portishead-railway/#ride-from-bristol`: the 3D ride the other way, from Bristol Temple Meads to Portishead
- `…/portishead-railway/#line`: the whole line to Bristol Temple Meads
- `…/portishead-railway/#pill`: the new Pill station
- `…/portishead-railway/#roundabout`: the moved roundabout and Phoenix Way
- `…/portishead-railway/#station`: the station and Car Park A
- `…/portishead-railway/#quays`: Quays Avenue bus stops and crossing
- `…/portishead-railway/#boulevard`: Car Park B and the walking/cycling route
- `…/portishead-railway/#south`: Quays Avenue south of the station
- `…/portishead-railway/#trinity`: Trinity Primary School footbridge

## Facebook/GitHub Pages note

Update the `og:url` and `og:image` lines near the top of `index.html`. Facebook needs those to be full web addresses to show the preview card. After publishing, paste the link into the [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/) and press "Scrape Again" so Facebook picks up the preview image.

## Feedback link

The "Spotted something wrong?" line in Sources & Notes stays hidden until you paste the Facebook post's link into `data-url` on `<p id="feedback-line">` in `index.html`.

## Departures board

`departures.svg` is a tongue-in-cheek dot-matrix departure board counting down to the first train. GitHub won't run scripts inside a README image, so a scheduled GitHub Action (`.github/workflows/departures-board.yml`) runs `node tools/departures-board.mjs` once a day and commits the updated SVG. To refresh it by hand, run the same command, or use **Actions → Departures board → Run workflow**.

There's no official opening date yet, only 2028, so the board counts down to the start of 2028. When a date is announced, set `FIRST_TRAIN` at the top of `tools/departures-board.mjs` (e.g. `'2028-05-17'`) and it switches to "First train in N days" with the date on the board.

## Running locally

```
./run.sh
```

Then open <http://localhost:8000> (requires Node.js; pass a port number such as `./run.sh 8080` to override). The page has to be served over HTTP with byte-range (`Range`) support, not opened as a file or via `python3 -m http.server`, because it loads the GeoJSON files and streams `data/terrain-dsm.pmtiles` via HTTP range requests.

## Files

- `index.html`, `styles.css`, `app.js`: the page (plain HTML/CSS/JS, MapLibre GL JS from unpkg)
- `data/portishead-layout.geojson`: the traced Portishead layout (roads, station, car parks, crossings, landscaping, local landmarks)
- `data/route.geojson`: the line to Temple Meads (from OpenStreetMap), the 3D ride path, the bridges and tunnels the ride uses to keep the train at track level, and the Pill station platform, ramp, forecourt and car park
- `data/landmarks.geojson`: simple 3D models of the Clifton Suspension Bridge, Ashton Gate Stadium and Bristol Temple Meads for the ride, built by `tools/build_landmarks.py` (needs `pip install shapely`) from OpenStreetMap footprints
- `social-preview.png`: the image shown when the link is shared
- `run.sh`: starts a local Node HTTP server (`tools/serve.mjs`) on port 8000 with HTTP Range support for PMTiles

## Sources

- DCO plan 2.38, *Portishead Station Car Park Layout, Landscaping and New Boulevard and Access Plan* (Planning Inspectorate project TR040011, November 2019)
- West of England / North Somerset Council / Network Rail / GWR "Portishead" road changes information board
- North Somerset planning application 24/P/0474/DCW (Portishead station design, 2024)
- North Somerset planning application 24/P/0749/DCW (Pill station, 2024)
- MetroWest Phase 1 Stage 2 consultation (October 2017): line speeds used by the 3D ride, Pill Junction and the approximate Pill station car park
- Track alignment from OpenStreetMap, © OpenStreetMap contributors, available under the [Open Database Licence](https://www.openstreetmap.org/copyright)
- [Portishead Railway Group](https://portisheadrailwaygroup.org/) news and construction updates

The source drawings aren't included in this repository because they're based on Ordnance Survey mapping that can't be redistributed. Follow the links above instead.

3D terrain and hillshading for the ride: [Mapterhorn](https://mapterhorn.com/attribution).

Background maps: [OpenFreeMap](https://openfreemap.org/) © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), and Esri World Imagery (Satellite basemap).

## Surface terrain (trees and buildings along the line)

The 3D view can use Environment Agency 1 m LiDAR so trees, hedges and buildings
along the railway show in 3D. `tools/build_dsm_pmtiles.py` builds
`data/terrain-dsm.pmtiles` (Terrarium-encoded, lossless WebP, 512 px tiles):

1. From the [Defra Survey Data Download](https://environment.data.gov.uk/survey),
   draw an area around the line and download **LIDAR Composite First Return DSM**,
   **LIDAR Composite Last Return DSM** and **LIDAR Composite DTM** (2022, 1 m).
   The first-return DSM includes tree canopies; the last-return one is used to
   tell trees from buildings. Zips are fine, but unpacking the `.tif` files first
   makes the build much faster.
2. `pip install rasterio numpy scipy pmtiles mercantile pillow shapely pyproj`
3. `python3 tools/build_dsm_pmtiles.py --dsm path/to/first-return --last path/to/last-return --dtm path/to/dtm --out data/terrain-dsm.pmtiles`

How it's built:

- The surface is used within 500 m of the line, fading to bare ground by 750 m
  (`--corridor`, `--feather`).
- Raw canopy data makes trees look like spiky rocks, because heights jump
  between neighbouring 1 m pixels. Trees are picked out where the first and
  last returns differ (pulses pass partly through foliage but not roofs) and
  the surface is rough. Gaps between their crowns are filled and the canopy is
  rounded (`--smooth-close`, `--smooth-median`, `--smooth-sigma`). Buildings
  only get a light filter, so roofs keep their edges. Add `--area W S E N` to
  preview settings on a small patch in a few seconds.
- The 6 m either side of the track is kept at ground level, so the ride camera
  doesn't pass through tree canopies (`--carve`).
- A surface model turns high bridge decks into solid walls down to the river.
  `data/terrain-mask.geojson` lists the decks to ignore (currently the Clifton
  Suspension Bridge and the M5 Avonmouth Bridge), each a line with a `buffer_m`.
  The Clifton bridge is drawn by the app's own model instead.
- LiDAR is sampled at z16 (about 0.75 m) and averaged down; tiles are written up
  to z15 (`--output-maxzoom`). MapLibre zooms z15 in smoothly.
- Ground continues 8 km beyond the line (`--margin`) so there's no visible edge.
  Within 2 km it's the 1 m DTM; further out it's smoothed Mapterhorn ground
  (`--detail-margin`, `--far-zoom`), which keeps those tiles small. In England
  Mapterhorn matches the EA DTM to within about 10 cm.
- The result is about 86 MB, under GitHub's 100 MB file limit. Each rebuild adds
  another copy to the repo history, so for frequent rebuilds or a z16 version
  (`--output-maxzoom 16`), host the file elsewhere (for example a Hugging Face
  dataset, which serves range requests) and set `SURFACE_TERRAIN_PMTILES` in
  `app.js` to its URL.

### Trees as 3D models

A terrain can't show a crown with air and a trunk under it, so trees are drawn
as separate 3D models instead (`trees.js`, deck.gl instanced meshes): a trunk
plus a lumpy, cauliflower-shaped crown for broadleaf trees, a cone for conifers.
The style follows the illustrated trees in the 2017 MetroWest consultation
drawings: bright lime crowns, sunlit on top and deeper green underneath (baked
into the crown meshes as vertex colours), on a slim trunk.

1. `python3 tools/build_trees.py --dsm path/to/first-return --last path/to/last-return --dtm path/to/dtm --out data/trees.json`
   finds each tree (crown peaks in the canopy height, crowns grown outwards
   from them) and writes position, ground height, height, crown radius and
   shape. About 58,000 trees along the corridor, 2 MB.
2. Build the terrain with `--trees-as-objects`, so it keeps only ground and
   buildings and the models don't sit inside a draped sheet.

`trees.js` draws only trees within 2.5 km of the view, and they show with the
other 3D models. Both scripts take `--area W S E N` for quick previews.
Requires `scikit-image` as well.

If the file is missing, the map falls back to Mapterhorn. The track-level profile
always uses Mapterhorn bare ground. Surface data: contains Environment Agency
information © Environment Agency and/or database right, Open Government Licence.
