#!/usr/bin/env python3
"""
Build a display terrain (Terrarium-encoded, lossless WebP) PMTiles file for the
Portishead line from Environment Agency 1 m LiDAR.

The surface model (DSM: trees, hedges, roofs) is used only inside a corridor
around the railway, feathered into bare ground (DTM) outside it. A narrow strip
along the track itself is carved back to ground level so the ride camera doesn't
fly through tree canopies or into the decks of the M5 Avonmouth Bridge and the
Clifton Suspension Bridge.

Per pixel:
    ground  = EA DTM, else base terrain (Mapterhorn), else 0
    height  = clip(DSM - ground, 0, max_height)     # objects above ground
    out     = ground + height * corridor_weight * (1 - carve_weight)

Inputs (any mix of .tif / .asc files, folders, or the .zip files the Defra
Survey Data Download portal gives you):
    --dsm  LIDAR Composite / National LiDAR Programme DSM 1 m tiles
    --dtm  (recommended) the matching DTM 1 m tiles
    --last (recommended) LIDAR Composite Last Return DSM 1 m tiles. Pulses pass
           partly through foliage but not roofs, so first minus last return
           picks out trees: they get rounded, continuous canopies while
           buildings keep their edges.

Example:
    python3 tools/build_dsm_pmtiles.py --dsm ~/Downloads/dsm --dtm ~/Downloads/dtm \
        --out data/terrain-dsm.pmtiles

Requires: pip install rasterio numpy scipy pmtiles mercantile pillow shapely pyproj
"""
import argparse
import glob
import io
import json
import math
import os
import sys
import urllib.request
import zipfile
from functools import lru_cache

import mercantile
import numpy as np
import rasterio
import shapely
from scipy import ndimage
from PIL import Image
from pmtiles.tile import Compression, TileType, zxy_to_tileid
from pmtiles.writer import Writer
from pyproj import Transformer
from rasterio.crs import CRS
from rasterio.transform import from_bounds
from rasterio.warp import Resampling, reproject, transform_bounds
from shapely.geometry import shape
from shapely.ops import transform as shp_transform, unary_union  # noqa: E501

BNG = CRS.from_epsg(27700)
WEB = CRS.from_epsg(3857)
TILE = 512
ROUTE_CATEGORIES = {"route", "ride_path"}
USER_AGENT = "portishead-railway terrain builder (+https://github.com/markmclaren/portishead-railway)"


def http_get(url, timeout=30):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


# ---------------------------------------------------------------- inputs ----
def find_rasters(paths):
    """Expand folders/zips into GDAL-readable raster paths."""
    out = []
    for p in paths:
        p = os.path.expanduser(p)
        if os.path.isdir(p):
            for f in sorted(glob.glob(os.path.join(p, "**", "*"), recursive=True)):
                if f.lower().endswith((".tif", ".tiff", ".asc", ".zip")):
                    out += find_rasters([f])
        elif p.lower().endswith(".zip"):
            with zipfile.ZipFile(p) as z:
                for n in z.namelist():
                    if n.lower().endswith((".tif", ".tiff", ".asc")):
                        out.append(f"/vsizip/{os.path.abspath(p)}/{n}")
        elif os.path.exists(p):
            out.append(p)
    return out


class Mosaic:
    """A set of BNG rasters read on demand into Web Mercator tiles."""

    def __init__(self, paths, label):
        self.items = []
        for p in find_rasters(paths):
            ds = rasterio.open(p)
            crs = ds.crs or BNG  # EA .asc files often have no CRS
            b = transform_bounds(crs, BNG, *ds.bounds) if crs != BNG else tuple(ds.bounds)
            self.items.append((ds, crs, b))
        if paths:
            print(f"{label}: {len(self.items)} raster(s)", file=sys.stderr)

    def bounds(self):
        if not self.items:
            return None
        bs = np.array([b for _, _, b in self.items])
        return bs[:, 0].min(), bs[:, 1].min(), bs[:, 2].max(), bs[:, 3].max()

    def read(self, web_bounds, bng_bounds, size=TILE):
        out = np.full((size, size), np.nan, dtype=np.float32)
        dst_t = from_bounds(*web_bounds, size, size)
        for ds, crs, b in self.items:
            if b[0] > bng_bounds[2] or b[2] < bng_bounds[0] or b[1] > bng_bounds[3] or b[3] < bng_bounds[1]:
                continue
            tmp = np.full((size, size), np.nan, dtype=np.float32)
            nodata = ds.nodata if ds.nodata is not None else -9999
            reproject(
                rasterio.band(ds, 1), tmp,
                src_crs=crs, src_nodata=nodata,
                dst_transform=dst_t, dst_crs=WEB, dst_nodata=np.nan,
                resampling=Resampling.bilinear,
            )
            tmp[tmp < -100] = np.nan
            fill = np.isnan(out) & ~np.isnan(tmp)
            out[fill] = tmp[fill]
        return out


class BaseTerrain:
    """Terrarium tiles from a TileJSON (e.g. Mapterhorn), resampled to any tile."""

    def __init__(self, tilejson_url):
        self.template = None
        if not tilejson_url or tilejson_url == "none":
            return
        try:
            tj = json.loads(http_get(tilejson_url))
            self.template = tj["tiles"][0]
            self.maxzoom = int(tj.get("maxzoom", 16))  # Mapterhorn omits it; missing tiles fall back to parents
            print(f"base terrain: {self.template} (maxzoom {self.maxzoom})", file=sys.stderr)
        except Exception as e:  # noqa: BLE001
            print(f"WARNING: base terrain unavailable ({e}); ground outside the DTM will be 0 m",
                  file=sys.stderr)

    @lru_cache(maxsize=1024)
    def _tile(self, z, x, y):
        url = self.template.format(z=z, x=x, y=y)
        try:
            img = np.asarray(Image.open(io.BytesIO(http_get(url))).convert("RGB")).astype(np.float64)
        except Exception:  # noqa: BLE001
            return None
        return (img[..., 0] * 256 + img[..., 1] + img[..., 2] / 256 - 32768).astype(np.float32)

    def read(self, z, x, y, max_zoom=None):
        if self.template is None:
            return None
        src = None
        bz = min(z, self.maxzoom, max_zoom if max_zoom is not None else z)
        while src is None and bz >= 0:
            scale = 2 ** (z - bz)
            px, py = x // scale, y // scale
            src = self._tile(bz, px, py)
            if src is None:
                bz -= 1
        if src is None:
            return None
        n = src.shape[0]
        # pixel centres of the target tile, in source-tile pixel coordinates
        sub = (np.arange(TILE) + 0.5) / TILE
        cx = ((x - px * scale) + sub) / scale * n - 0.5
        cy = ((y - py * scale) + sub) / scale * n - 0.5
        X, Y = np.meshgrid(np.clip(cx, 0, n - 1), np.clip(cy, 0, n - 1))
        x0, y0 = np.floor(X).astype(int), np.floor(Y).astype(int)
        x1, y1 = np.minimum(x0 + 1, n - 1), np.minimum(y0 + 1, n - 1)
        fx, fy = X - x0, Y - y0
        top = src[y0, x0] * (1 - fx) + src[y0, x1] * fx
        bot = src[y1, x0] * (1 - fx) + src[y1, x1] * fx
        return (top * (1 - fy) + bot * fy).astype(np.float32)


# ------------------------------------------------------------ geometry ----
def load_route(path):
    with open(path) as f:
        fc = json.load(f)
    lines = [shape(f["geometry"]) for f in fc["features"]
             if f["properties"].get("category") in ROUTE_CATEGORIES
             and f["geometry"]["type"] in ("LineString", "MultiLineString")]
    if not lines:
        sys.exit(f"No route lines found in {path}")
    to_bng = Transformer.from_crs(4326, 27700, always_xy=True).transform
    return shp_transform(to_bng, unary_union(lines))


DIST_GRID = 128


def upsample(coarse):
    """Bilinear: (g+1)x(g+1) grid on tile edges -> TILE x TILE pixel centres."""
    g = coarse.shape[0] - 1
    c = (np.arange(TILE) + 0.5) / TILE * g
    i0 = np.minimum(np.floor(c).astype(int), g - 1)
    f = c - i0
    rows = coarse[i0] * (1 - f)[:, None] + coarse[i0 + 1] * f[:, None]
    return (rows[:, i0] * (1 - f)[None, :] + rows[:, i0 + 1] * f[None, :]).astype(np.float32)


MASK_FEATHER = 5.0


def disk(d):
    r = (d - 1) / 2
    y, x = np.ogrid[-r:r + 1, -r:r + 1]
    return x * x + y * y <= r * r + 0.5
SMOOTH_PAD = 16


def load_mask(path):
    if not path or not os.path.exists(path):
        return None
    with open(path) as f:
        fc = json.load(f)
    to_bng = Transformer.from_crs(4326, 27700, always_xy=True).transform
    polys = [shp_transform(to_bng, shape(f["geometry"])).buffer(float(f["properties"].get("buffer_m", 15)))
             for f in fc["features"]]
    print(f"mask: {len(polys)} feature(s) from {os.path.basename(path)}", file=sys.stderr)
    return unary_union(polys) if polys else None


def tree_weight(height, first_minus_last):
    """0..1 per pixel: how tree-like the surface is.

    Trees: tall, split returns (first above last), and rough. Roofs: tall but a
    single return and locally flat. Roof edges also split returns, so the
    evidence is smoothed and combined before thresholding.
    """
    pen = ndimage.gaussian_filter((first_minus_last > 0.5).astype(np.float32), 2)
    m = ndimage.uniform_filter(height, 5)
    rough = np.sqrt(np.clip(ndimage.uniform_filter(height * height, 5) - m * m, 0, None))
    veg = (height > 1.5) & (pen > 0.35) & (rough > 0.8)
    veg = ndimage.binary_opening(veg, iterations=1)
    veg = ndimage.binary_closing(veg, iterations=3)
    return ndimage.gaussian_filter(veg.astype(np.float32), 2)


def building_weight(height, first_minus_last, min_area=15):
    """0..1 per pixel: how building-like the surface is (for --trees-as-objects).

    Roofs are tall, single-return and planar (flat or pitched, so low curvature
    rather than low slope), and at least shed-sized. Everything else above
    ground (trees, bushes, cars, noise) is dropped from the terrain.
    """
    pen = ndimage.gaussian_filter((first_minus_last > 0.5).astype(np.float32), 1.5)
    curv = np.abs(ndimage.laplace(ndimage.gaussian_filter(height, 0.7)))
    cand = (height > 2.0) & (curv < 1.2) & (pen < 0.35)
    cand = ndimage.binary_opening(cand, iterations=1)
    lab, n = ndimage.label(cand)
    if n == 0:
        return np.zeros_like(height, dtype=np.float32)
    area = ndimage.sum(cand, lab, np.arange(1, n + 1))
    keep = np.isin(lab, np.nonzero(area >= min_area)[0] + 1)
    keep = ndimage.binary_closing(keep, iterations=2)
    keep = ndimage.binary_dilation(keep, iterations=1) & (height > 1.0)
    return ndimage.gaussian_filter(keep.astype(np.float32), 0.7)


def smoothstep(edge0, edge1, d):
    t = np.clip((d - edge0) / (edge1 - edge0), 0, 1)
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------- encoding ----
def terrarium_webp(h):
    v = np.clip(h, -1000, 9000).astype(np.float64) + 32768
    r = np.floor(v / 256)
    g = np.floor(v - r * 256)
    b = np.floor((v - r * 256 - g) * 256)
    rgb = np.stack([r, g, b], axis=-1).astype(np.uint8)
    buf = io.BytesIO()
    Image.fromarray(rgb, "RGB").save(buf, "WEBP", lossless=True, quality=100, method=4)
    return buf.getvalue()


# ---------------------------------------------------------------- build ----
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    here = os.path.dirname(os.path.abspath(__file__))
    ap.add_argument("--dsm", nargs="+", required=True, help="DSM rasters, folders or zips")
    ap.add_argument("--dtm", nargs="*", default=[], help="DTM rasters, folders or zips (recommended)")
    ap.add_argument("--last", nargs="*", default=[],
                    help="last-return DSM rasters (recommended): separates trees from buildings")
    ap.add_argument("--route", default=os.path.join(here, "..", "data", "route.geojson"))
    ap.add_argument("--mask", default=os.path.join(here, "..", "data", "terrain-mask.geojson"),
                    help="GeoJSON lines with a buffer_m property where the surface is ignored "
                         "(bridge decks, which a surface model turns into walls)")
    ap.add_argument("--out", default="terrain-dsm.pmtiles")
    ap.add_argument("--base", default="https://tiles.mapterhorn.com/tilejson.json",
                    help="Terrarium TileJSON for ground outside the DTM, or 'none'")
    ap.add_argument("--corridor", type=float, default=500, help="metres either side of the line with full DSM")
    ap.add_argument("--feather", type=float, default=250, help="metres to blend DSM out to bare ground")
    ap.add_argument("--carve", type=float, default=6, help="metres either side of the track kept at ground level")
    ap.add_argument("--carve-feather", type=float, default=6)
    ap.add_argument("--margin", type=float, default=8000,
                    help="metres of ground-only terrain around the route, so the edge isn't visible")
    ap.add_argument("--detail-margin", type=float, default=2000,
                    help="beyond this distance from the line, ground is smoothed base terrain "
                         "(at most --far-zoom detail), which keeps distant tiles tiny")
    ap.add_argument("--far-zoom", type=int, default=12)
    ap.add_argument("--max-height", type=float, default=80, help="cap on above-ground height (m)")
    ap.add_argument("--min-height", type=float, default=0.3, help="drop above-ground noise below this (m)")
    ap.add_argument("--quantize", type=float, default=1 / 64,
                    help="round heights to this step (m) for smaller files; coarser steps show as banding in hillshade")
    ap.add_argument("--smooth-close", type=int, default=11,
                    help="grey closing (pixels) on above-ground height before smoothing: fills the "
                         "dips between neighbouring tree crowns so woodland reads as one canopy; 0 = off")
    ap.add_argument("--smooth-median", type=int, default=5,
                    help="median filter (pixels at --maxzoom) on above-ground height: removes the "
                         "needle-like noise in tree canopies while keeping building edges; 0 = off")
    ap.add_argument("--smooth-sigma", type=float, default=2.5,
                    help="Gaussian blur (pixels) after the median, rounding tree crowns; 0 = off")
    ap.add_argument("--trees-as-objects", action="store_true",
                    help="keep only buildings on the ground (needs --last): the app draws trees as 3D "
                         "models from tools/build_trees.py")
    ap.add_argument("--building-median", type=int, default=3,
                    help="light median filter for non-tree surfaces when --last is given")
    ap.add_argument("--height-scale", type=float, default=1.0,
                    help="multiply above-ground heights, e.g. 1/1.3 to cancel the app's terrain "
                         "exaggeration for trees and buildings")
    ap.add_argument("--area", type=float, nargs=4, metavar=("W", "S", "E", "N"),
                    help="only build this lon/lat box (quick previews)")
    ap.add_argument("--minzoom", type=int, default=8)
    ap.add_argument("--maxzoom", type=int, default=16, help="zoom the LiDAR is sampled at")
    ap.add_argument("--output-maxzoom", type=int, default=15,
                    help="highest zoom written; lower than --maxzoom averages the detail down "
                         "(z15 keeps the file under GitHub's 100 MB limit for this corridor)")
    a = ap.parse_args()

    dsm = Mosaic(a.dsm, "DSM")
    dtm = Mosaic(a.dtm, "DTM")
    last = Mosaic(a.last, "last-return DSM")
    if a.trees_as_objects and not last.items:
        sys.exit("--trees-as-objects needs --last to tell trees from buildings")
    if not last.items:
        print("note: no --last given, so buildings get the same smoothing as trees", file=sys.stderr)
    if not dsm.items:
        sys.exit("No DSM rasters found")
    base = BaseTerrain(a.base)
    route = load_route(a.route)
    mask = load_mask(a.mask)
    track = route  # carve along every route line (tunnels are harmless: DTM is the hill top)
    reach = a.corridor + a.feather

    rb = route.bounds
    area_bng = (rb[0] - a.margin, rb[1] - a.margin, rb[2] + a.margin, rb[3] + a.margin)
    w, s, e, n = transform_bounds(BNG, CRS.from_epsg(4326), *area_bng)
    if a.area:
        w, s, e, n = a.area
    print(f"area: {w:.4f},{s:.4f},{e:.4f},{n:.4f}  zooms {a.minzoom}-{a.maxzoom}", file=sys.stderr)

    to_bng = Transformer.from_crs(3857, 27700, always_xy=True)
    stats = {"tiles": 0, "bytes": 0, "dsm_tiles": 0}

    def in_area(t):
        b = mercantile.bounds(t)
        return not (b.east < w or b.west > e or b.north < s or b.south > n)

    def compute_leaf(t):
        wb = mercantile.xy_bounds(t)
        web_bounds = (wb.left, wb.bottom, wb.right, wb.top)
        bng_bounds = transform_bounds(WEB, BNG, *web_bounds)
        if shapely.box(*bng_bounds).distance(route) > a.detail_margin:
            far = base.read(t.z, t.x, t.y, max_zoom=a.far_zoom)
            if far is not None:
                return far
        pad = 5
        bng_pad = (bng_bounds[0] - pad, bng_bounds[1] - pad, bng_bounds[2] + pad, bng_bounds[3] + pad)

        ground = dtm.read(web_bounds, bng_pad) if dtm.items else np.full((TILE, TILE), np.nan, np.float32)
        if np.isnan(ground).any():
            b = base.read(t.z, t.x, t.y)
            if b is not None:
                ground = np.where(np.isnan(ground), b, ground)
        ground = np.nan_to_num(ground, nan=0.0)

        tile_box = shapely.box(*bng_bounds)
        if tile_box.distance(route) > reach:
            return ground

        surf = dsm.read(web_bounds, bng_pad)
        if np.isnan(surf).all():
            return ground
        stats["dsm_tiles"] += 1

        # distance from each pixel centre to the line (BNG metres)
        # (computed on a coarse grid and interpolated: distance varies smoothly)
        local = route.intersection(tile_box.buffer(reach + 50))
        if local.is_empty:
            return ground
        g = DIST_GRID
        gx = np.linspace(web_bounds[0], web_bounds[2], g + 1)
        gy = np.linspace(web_bounds[3], web_bounds[1], g + 1)
        GX, GY = np.meshgrid(gx, gy)
        bx, by = to_bng.transform(GX.ravel(), GY.ravel())
        coarse = shapely.distance(shapely.points(bx, by), local).reshape(g + 1, g + 1)
        dist = upsample(coarse)

        w_corr = 1 - smoothstep(a.corridor, reach, dist)
        w_carve = 1 - smoothstep(a.carve, a.carve + a.carve_feather, dist)
        height = above_ground(web_bounds, bng_bounds, surf, ground)
        weight = w_corr * (1 - w_carve)
        if mask is not None and tile_box.distance(mask) < MASK_FEATHER:
            mcoarse = shapely.distance(shapely.points(bx, by), mask).reshape(g + 1, g + 1)
            weight = weight * smoothstep(0, MASK_FEATHER, upsample(mcoarse))
        return ground + height * weight

    def above_ground(web_bounds, bng_bounds, surf, ground):
        """Smoothed height of trees/buildings above the ground for one tile."""
        if a.smooth_median <= 1 and a.smooth_sigma <= 0 and a.smooth_close <= 1:
            h = np.clip(np.nan_to_num(surf - ground, nan=0.0), 0, a.max_height)
        else:
            # filter a padded window so tile edges match their neighbours
            p = SMOOTH_PAD
            res = (web_bounds[2] - web_bounds[0]) / TILE
            wp = (web_bounds[0] - p * res, web_bounds[1] - p * res,
                  web_bounds[2] + p * res, web_bounds[3] + p * res)
            bp = transform_bounds(WEB, BNG, *wp)
            bp = (bp[0] - 5, bp[1] - 5, bp[2] + 5, bp[3] + 5)
            size = TILE + 2 * p
            sp = dsm.read(wp, bp, size)
            gp = dtm.read(wp, bp, size) if dtm.items else None
            if gp is None or np.isnan(gp).all():
                gp = np.pad(ground, p, mode="edge")
            gp = np.where(np.isnan(gp), np.pad(ground, p, mode="edge"), gp)
            raw = np.clip(np.nan_to_num(sp - gp, nan=0.0), 0, a.max_height)
            trees = raw
            if a.smooth_close > 1:
                trees = ndimage.grey_closing(trees, footprint=disk(a.smooth_close))
            if a.smooth_median > 1:
                trees = ndimage.median_filter(trees, size=a.smooth_median)
            if a.smooth_sigma > 0:
                trees = ndimage.gaussian_filter(trees, a.smooth_sigma)
            if last.items:
                lp = last.read(wp, bp, size)
                split = np.nan_to_num(sp - lp, nan=0.0)
                built = ndimage.median_filter(raw, size=a.building_median) if a.building_median > 1 else raw
                if a.trees_as_objects:
                    h = building_weight(raw, split) * built
                else:
                    w = tree_weight(raw, split)
                    h = w * trees + (1 - w) * built
            else:
                h = trees
            h = h[p:-p, p:-p]
        h = h * a.height_scale
        h[h < a.min_height] = 0
        return h

    writer_entries = []

    def emit(t, h):
        if a.quantize > 0:
            h = np.round(h / a.quantize) * a.quantize
        data = terrarium_webp(h)
        writer_entries.append((zxy_to_tileid(t.z, t.x, t.y), data))
        stats["tiles"] += 1
        stats["bytes"] += len(data)
        if stats["tiles"] % 200 == 0:
            print(f"  {stats['tiles']} tiles, {stats['bytes'] / 1e6:.1f} MB", file=sys.stderr)

    def build(t):
        """Return the tile's float heights, writing it and its descendants."""
        if t.z == a.maxzoom:
            h = compute_leaf(t)
        else:
            kids = mercantile.children(t)
            arrs = [build(k) if in_area(k) else None for k in kids]
            if all(x is None for x in arrs):
                return None
            for i, k in enumerate(kids):
                if arrs[i] is None:  # outside area: ground only
                    b = base.read(k.z, k.x, k.y, max_zoom=a.far_zoom)
                    arrs[i] = b if b is not None else np.zeros((TILE, TILE), np.float32)
            # kids order: top-left, top-right, bottom-right, bottom-left
            tl, tr, br, bl = arrs
            full = np.block([[tl, tr], [bl, br]])
            h = full.reshape(TILE, 2, TILE, 2).mean(axis=(1, 3)).astype(np.float32)
        if a.minzoom <= t.z <= a.output_maxzoom:
            emit(t, h)
        return h

    roots = list(mercantile.tiles(w, s, e, n, a.minzoom))
    for r in roots:
        build(r)

    writer_entries.sort(key=lambda x: x[0])
    with open(a.out, "wb") as f:
        wr = Writer(f)
        for tid, data in writer_entries:
            wr.write_tile(tid, data)
        cw, cs, ce, cn = w, s, e, n
        wr.finalize(
            {
                "tile_type": TileType.WEBP,
                "tile_compression": Compression.NONE,
                "min_zoom": a.minzoom,
                "max_zoom": min(a.maxzoom, a.output_maxzoom),
                "min_lon_e7": int(cw * 1e7), "min_lat_e7": int(cs * 1e7),
                "max_lon_e7": int(ce * 1e7), "max_lat_e7": int(cn * 1e7),
                "center_zoom": 13,
                "center_lon_e7": int((cw + ce) / 2 * 1e7), "center_lat_e7": int((cs + cn) / 2 * 1e7),
            },
            {
                "name": "Portishead line surface terrain",
                "encoding": "terrarium",
                "tileSize": TILE,
                "attribution": "Contains Environment Agency LiDAR © Environment Agency (OGL); Mapterhorn",
            },
        )
    print(f"wrote {a.out}: {stats['tiles']} tiles ({stats['dsm_tiles']} with LiDAR surface), "
          f"{os.path.getsize(a.out) / 1e6:.1f} MB", file=sys.stderr)


if __name__ == "__main__":
    main()
