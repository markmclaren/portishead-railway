#!/usr/bin/env python3
"""
Find individual trees in Environment Agency 1 m LiDAR so the map can draw them
as 3D objects (trunk + crown) instead of a terrain sheet draped over them.

Method, on a 1 m British National Grid raster:
  canopy height  = first-return DSM - DTM
  tree pixels    = tall, split laser returns (first above last) and rough
                   (same test the terrain builder uses, so the two agree)
  tree tops      = local maxima of the smoothed canopy height, window growing
                   with tree height
  crowns         = watershed from the tops over the canopy, within tree pixels
  per tree       = position of the top, ground height, tree height, crown
                   radius (from crown area), crown shape (tall + narrow = conifer)

Output (JSON, columnar to keep it small):
  {"count": n, "lon": [...], "lat": [...], "ground": [...] (m ODN),
   "height": [...] (m), "radius": [...] (m), "conifer": [0/1 ...]}

Example:
  python3 tools/build_trees.py --dsm first-return/ --last last-return/ --dtm dtm/ \
      --out data/trees.json                      # the whole corridor
  python3 tools/build_trees.py ... --area -2.645 51.446 -2.620 51.462 --out leigh-woods.json

Requires: pip install rasterio numpy scipy scikit-image shapely pyproj
"""
import argparse
import json
import os
import sys

import numpy as np
import rasterio
from pyproj import Transformer
from rasterio.merge import merge
from scipy import ndimage
from shapely.geometry import box
from skimage.segmentation import watershed

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_dsm_pmtiles import BNG, find_rasters, load_mask, load_route, tree_weight  # noqa: E402

BLOCK = 1000      # metres processed at a time
OVERLAP = 40      # metres either side so trees on block edges are found once, whole


def open_all(paths):
    return [rasterio.open(p) for p in find_rasters(paths)]


def read(srcs, bounds):
    hits = [s for s in srcs if not (s.bounds.left >= bounds[2] or s.bounds.right <= bounds[0]
                                    or s.bounds.bottom >= bounds[3] or s.bounds.top <= bounds[1])]
    if not hits:
        return None
    a, _ = merge(hits, bounds=bounds, res=1, nodata=np.nan, dtype="float32")
    a = a[0]
    a[a < -100] = np.nan
    return a


def find_trees(dsm, last, dtm, min_height, conifer_ratio):
    chm = np.clip(np.nan_to_num(dsm - dtm, nan=0.0), 0, 60).astype(np.float32)
    split = np.nan_to_num(dsm - last, nan=0.0)
    veg = tree_weight(chm, split) > 0.5
    smooth = ndimage.gaussian_filter(chm, 1.0)

    # Local maxima with a window that grows with height (bigger trees, bigger crowns)
    tops = np.zeros_like(veg)
    for lo, hi, size in ((min_height, 8, 3), (8, 15, 5), (15, 25, 7), (25, 99, 9)):
        band = (smooth >= lo) & (smooth < hi)
        if band.any():
            tops |= band & (smooth == ndimage.maximum_filter(smooth, size=size))
    tops &= veg & (smooth >= min_height)

    markers, n = ndimage.label(tops)
    if n == 0:
        return []
    crowns = watershed(-smooth, markers, mask=veg & (smooth >= min_height * 0.5))
    idx = np.arange(1, n + 1)
    area = ndimage.sum(np.ones_like(chm), crowns, idx)
    height = ndimage.maximum(chm, crowns, idx)
    peak = ndimage.maximum_position(smooth, markers, idx)
    out = []
    for i in range(n):
        if area[i] < 2:
            continue
        r = float(np.sqrt(area[i] / np.pi))
        h = float(height[i])
        y, x = peak[i]
        out.append((x, y, h, r, 1 if r < h * conifer_ratio else 0))
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    here = os.path.dirname(os.path.abspath(__file__))
    ap.add_argument("--dsm", nargs="+", required=True, help="first-return DSM rasters/folders/zips")
    ap.add_argument("--last", nargs="+", required=True, help="last-return DSM rasters/folders/zips")
    ap.add_argument("--dtm", nargs="+", required=True, help="DTM rasters/folders/zips")
    ap.add_argument("--route", default=os.path.join(here, "..", "data", "route.geojson"))
    ap.add_argument("--mask", default=os.path.join(here, "..", "data", "terrain-mask.geojson"))
    ap.add_argument("--corridor", type=float, default=750, help="metres either side of the line")
    ap.add_argument("--carve", type=float, default=6, help="no trees within this distance of the track")
    ap.add_argument("--area", type=float, nargs=4, metavar=("W", "S", "E", "N"),
                    help="only this lon/lat box (previews)")
    ap.add_argument("--min-height", type=float, default=2.5, help="smallest tree or bush (m)")
    ap.add_argument("--conifer-ratio", type=float, default=0.15,
                    help="crown radius below this fraction of height = conifer shape")
    ap.add_argument("--out", default="trees.json")
    a = ap.parse_args()

    dsm_s, last_s, dtm_s = open_all(a.dsm), open_all(a.last), open_all(a.dtm)
    route = load_route(a.route)
    region = route.buffer(a.corridor)
    if a.area:
        to_bng = Transformer.from_crs(4326, 27700, always_xy=True)
        x0, y0 = to_bng.transform(a.area[0], a.area[1])
        x1, y1 = to_bng.transform(a.area[2], a.area[3])
        region = region.intersection(box(x0, y0, x1, y1))
    keep_out = route.buffer(a.carve)
    mask = load_mask(a.mask)
    if mask is not None:
        keep_out = keep_out.union(mask)

    import shapely
    rb = region.bounds
    xs = np.arange(np.floor(rb[0] / BLOCK) * BLOCK, rb[2], BLOCK)
    ys = np.arange(np.floor(rb[1] / BLOCK) * BLOCK, rb[3], BLOCK)
    trees = []
    for bx in xs:
        for by in ys:
            core = box(bx, by, bx + BLOCK, by + BLOCK)
            if not core.intersects(region):
                continue
            bounds = (bx - OVERLAP, by - OVERLAP, bx + BLOCK + OVERLAP, by + BLOCK + OVERLAP)
            dsm, last, dtm = read(dsm_s, bounds), read(last_s, bounds), read(dtm_s, bounds)
            if dsm is None or last is None or dtm is None:
                continue
            found = find_trees(dsm, last, dtm, a.min_height, a.conifer_ratio)
            if not found:
                continue
            f = np.array(found)
            ex = bounds[0] + f[:, 0] + 0.5
            ny = bounds[3] - f[:, 1] - 0.5
            inside = (ex >= bx) & (ex < bx + BLOCK) & (ny >= by) & (ny < by + BLOCK)
            pts = shapely.points(ex, ny)
            inside &= shapely.contains(region, pts) & ~shapely.contains(keep_out, pts)
            g = dtm[f[:, 1].astype(int), f[:, 0].astype(int)]
            for k in np.nonzero(inside & np.isfinite(g))[0]:
                trees.append((ex[k], ny[k], float(g[k]), f[k, 2], f[k, 3], int(f[k, 4])))
            print(f"  block {int(bx)},{int(by)}: {int(inside.sum())} trees (total {len(trees)})", file=sys.stderr)

    if not trees:
        sys.exit("No trees found")
    t = np.array(trees)
    lon, lat = Transformer.from_crs(27700, 4326, always_xy=True).transform(t[:, 0], t[:, 1])
    out = {
        "count": len(t),
        "attribution": "Trees derived from Environment Agency LiDAR © Environment Agency (OGL)",
        "lon": [round(v, 6) for v in lon], "lat": [round(v, 6) for v in lat],
        "ground": [round(v, 1) for v in t[:, 2]], "height": [round(v, 1) for v in t[:, 3]],
        "radius": [round(v, 1) for v in t[:, 4]], "conifer": [int(v) for v in t[:, 5]],
    }
    with open(a.out, "w") as fh:
        json.dump(out, fh, separators=(",", ":"))
    h = t[:, 3]
    print(f"wrote {a.out}: {len(t)} trees, height median {np.median(h):.1f} m (max {h.max():.0f}), "
          f"{int(t[:, 5].sum())} conifers, {os.path.getsize(a.out) / 1e6:.2f} MB", file=sys.stderr)


if __name__ == "__main__":
    main()
