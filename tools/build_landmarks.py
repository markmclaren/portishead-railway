"""Build data/landmarks.geojson: simple 3D models of the Clifton Suspension Bridge,
Ashton Gate Stadium and Bristol Temple Meads for the 3D ride, as fill-extrusion pieces.

Footprints and the bridge axis are from OpenStreetMap (ODbL, retrieved 30 Nov 2026):
  way 3578235   Clifton Suspension Bridge (tower to tower)
  way 224700657 Temple Meads train shed and platforms
  way 130409499, 130409500  platform canopies (platforms 13-15)
  way 130408967 Temple Meads station frontage
  way 359235052 The Passenger Shed (Brunel's original station)
  way 15711473  Engine Shed
  ways 128620806-128620809  Ashton Gate stands (Atyeo, Dolman, Lansdown, South), with their mapped heights
  way 128617880 Ashton Gate pitch
Heights are approximate. Deck level comes from the Mapterhorn terrain at the bridge ends.

Each feature has either
  ref "ground": base/height in metres above the ground, or
  ref "deck":   lo/hi in metres relative to the bridge deck, whose elevation (m above
                sea level) is in "deck"; "lo": null means "from the ground up".
The page turns these into fill-extrusion base/height once it knows the terrain.

Run:  python3 tools/build_landmarks.py   (needs shapely)
"""
import json
import math
from pathlib import Path

from shapely.geometry import LineString, Point, Polygon, box, mapping
from shapely.ops import unary_union
from shapely import affinity

LAT0 = 51.45
KX = math.cos(math.radians(51.46)) * 111320
KY = 110540
LON0 = -2.60


def to_xy(lon, lat):
    return ((lon - LON0) * KX, (lat - LAT0) * KY)


def to_lonlat(x, y):
    return (round(LON0 + x / KX, 7), round(LAT0 + y / KY, 7))


def poly_lonlat(poly):
    def ring(coords):
        return [list(to_lonlat(x, y)) for x, y in coords]
    return {'type': 'Polygon', 'coordinates': [ring(poly.exterior.coords)] + [ring(r.coords) for r in poly.interiors]}


def decode(s):
    # Compact OSM ring: "lon*1e5+258000,lat*1e5-5144000" pairs
    pts = []
    for p in s.split():
        a, b = p.split(',')
        pts.append(to_xy((int(a) - 258000) / 1e5, (int(b) + 5144000) / 1e5))
    return Polygon(pts).buffer(0)


OSM = {
    'shed': '-133,979 -126,973 -118,968 -111,964 -111,964 -100,958 -113,923 -122,880 -119,875 -118,873 -128,844 -116,829 -101,833 -97,834 -115,861 -110,862 -113,866 -110,866 -82,821 -69,799 -62,789 -52,792 -57,799 -63,812 -68,823 -70,831 -73,839 -76,850 -77,863 -78,882 -76,893 -55,893 -56,887 -55,860 -50,836 -43,817 -32,796 -17,798 -21,808 -26,832 -27,859 -27,875 -25,893 -18,920 -8,945 8,972 36,1007 12,1018 4,1012 -14,1019 3,1033 -9,1043 -36,1032 -30,1026 -81,1003 -107,991 -111,989 -119,985 -120,985 -133,979',
    'canopy1': '55,996 50,988 38,969 30,955 17,926 9,890 5,868 5,836 11,795 15,768 2,767 -1,776 -6,794 -12,809 -16,829 -19,856 -19,873 -16,892 -10,918 1,944 14,967 23,982 41,1001 55,996',
    'canopy2': '64,984 77,981 60,950 51,927 40,886 33,857 21,857 22,872 24,888 31,918 44,951 57,973 64,984',
    'frontage': '-126,973 -160,958 -174,952 -176,954 -232,931 -237,935 -168,965 -133,979 -126,973',
    'passenger_shed': '-292,909 -287,905 -237,929 -234,930 -232,931 -237,935 -257,952 -251,955 -254,958 -330,925 -326,921 -330,919 -335,917 -313,899 -309,901 -292,909',
    'engine_shed': '-335,917 -371,901 -351,883 -344,886 -338,889 -313,899 -335,917',
}

STONE = '#cdb98f'  # Bath stone
ROOF = '#7d8b97'
GLASS = '#a9bccb'
CANOPY = '#8f9aa3'

features = []


def add(poly, props):
    if poly.is_empty:
        return
    polys = [poly] if poly.geom_type == 'Polygon' else [g for g in poly.geoms if g.geom_type == 'Polygon']
    for p in polys:
        if p.area < 0.5:
            continue
        features.append({'type': 'Feature', 'properties': props, 'geometry': poly_lonlat(p.simplify(0.15))})


# ---------------------------------------------------------------------------
# Clifton Suspension Bridge
# ---------------------------------------------------------------------------
A = to_xy(-2.6291215, 51.4544533)  # Leigh Woods tower
B = to_xy(-2.6264921, 51.4554849)  # Clifton tower
L = math.dist(A, B)
ex, ey = (B[0] - A[0]) / L, (B[1] - A[1]) / L
nx, ny = -ey, ex
DECK_A, DECK_B = 80.2, 80.8  # deck level, m above sea level, from the terrain at each end


def deck_at(u):
    t = max(0.0, min(1.0, u / L))
    return round(DECK_A + (DECK_B - DECK_A) * t, 2)


def rect(u0, u1, v0, v1):
    pts = []
    for u, v in ((u0, v0), (u1, v0), (u1, v1), (u0, v1)):
        pts.append((A[0] + ex * u + nx * v, A[1] + ey * u + ny * v))
    return Polygon(pts)


def bridge(poly, part, color, u, lo, hi):
    add(poly, {'lm': 'csb', 'part': part, 'color': color, 'ref': 'deck', 'deck': deck_at(u), 'lo': lo, 'hi': hi})


TOWER_H = 26.0  # top of the towers above the deck
SAG_LOW = 1.5  # chains at mid-span, above the deck
CHAIN_V = 6.2  # chains either side of the centreline

def chain_off(u):
    s = 2 * u / L - 1
    return SAG_LOW + (TOWER_H - 2.5 - SAG_LOW) * s * s

# Deck (with the approach on the Leigh Woods abutment)
u = -32.0
while u < L + 10:
    bridge(rect(u, u + 5.2, -5.0, 5.0), 'deck', '#4b5563', u + 2.6, -2.2, 0.0)
    u += 5.0
# Leigh Woods abutment: the tall sandstone pier the tower stands on
bridge(rect(-12, 9, -8.8, 8.8), 'abutment', '#9a5b4c', 0, None, -2.2)
# Towers: two legs, a lintel over the roadway, and a capping
for uc in (0.0, L):
    for v0, v1 in ((-8.6, -4.9), (4.9, 8.6)):
        bridge(rect(uc - 4.2, uc + 4.2, v0, v1), 'tower', STONE, uc, None if uc == 0 else -2.2, TOWER_H)
    bridge(rect(uc - 3.4, uc + 3.4, -4.9, 4.9), 'tower', STONE, uc, 18.5, TOWER_H - 0.8)
    bridge(rect(uc - 4.6, uc + 4.6, -9.0, 9.0), 'tower', STONE, uc, TOWER_H - 0.8, TOWER_H + 0.6)
# Chains (one bundle each side), hangers, and back-stays into the anchorages
for side in (-1, 1):
    v = side * CHAIN_V
    u = 0.0
    while u < L:
        # Each link spans the chain's height at both ends, so the curve has no gaps
        a_, b_ = chain_off(u), chain_off(min(u + 2.0, L))
        bridge(rect(u, u + 2.2, v - 0.45, v + 0.45), 'chain', '#30363d', u + 1.0, min(a_, b_) - 0.45, max(a_, b_) + 0.45)
        u += 2.0
    for k in range(1, int(L // 8)):
        uh = k * 8.0
        bridge(rect(uh - 0.2, uh + 0.2, v - 0.2, v + 0.2), 'hanger', '#30363d', uh, 0.0, chain_off(uh))
    for start, direction in ((0.0, -1), (L, 1)):
        for k in range(18):
            u0 = start + direction * (4.6 + k * 2)
            hi_ = (TOWER_H - 2.5) * (1 - k / 18)
            lo_ = (TOWER_H - 2.5) * (1 - (k + 1) / 18)
            uu = (u0, u0 + direction * 2.2)
            bridge(rect(min(uu), max(uu), v - 0.45, v + 0.45), 'chain', '#30363d', u0, lo_ - 0.45, hi_ + 0.45)

# ---------------------------------------------------------------------------
# Bristol Temple Meads
# ---------------------------------------------------------------------------
P = {k: decode(v) for k, v in OSM.items()}


def ground(poly, part, color, base, height):
    add(poly, {'lm': 'tm', 'part': part, 'color': color, 'ref': 'ground', 'base': round(base, 2), 'height': round(height, 2)})


def long_axis(poly):
    """Centre line along the long side of the footprint's bounding rectangle, and half its width."""
    c = list(poly.minimum_rotated_rectangle.exterior.coords)
    e1 = math.dist(c[0], c[1])
    e2 = math.dist(c[1], c[2])
    if e1 >= e2:
        mid = LineString([((c[0][0] + c[3][0]) / 2, (c[0][1] + c[3][1]) / 2), ((c[1][0] + c[2][0]) / 2, (c[1][1] + c[2][1]) / 2)])
        return mid, e2 / 2
    mid = LineString([((c[0][0] + c[1][0]) / 2, (c[0][1] + c[1][1]) / 2), ((c[3][0] + c[2][0]) / 2, (c[3][1] + c[2][1]) / 2)])
    return mid, e1 / 2


def ridged(poly, part, wall, ridge, color_wall, color_roof, steps=6):
    """Walls to `wall`, then a pitched roof rising to `ridge` along the long axis."""
    mid, half = long_axis(poly)
    mid = affinity.scale(mid, 1.5, 1.5)
    ground(poly, part, color_wall, 0, wall)
    for k in range(steps):
        d0 = half * k / steps
        d1 = half * (k + 1) / steps
        band = poly.intersection(mid.buffer(d1, cap_style=2)).difference(mid.buffer(d0, cap_style=2) if d0 > 0 else Polygon())
        h = wall + (ridge - wall) * (1 - (k + 0.5) / steps)
        ground(band, part, color_roof, wall, h)


# Train shed: the curved 1870s roof over the northern end, as a segmental arch
shed = P['shed']
north = shed.intersection(box(-1e5, (51.4485 - LAT0) * KY, 1e5, 1e5))
south = shed.difference(north)
# Centreline of the arch: middle of the shed at each level, smoothed
pts = []
miny, maxy = north.bounds[1], north.bounds[3]
for i in range(1, 30):
    y = miny + (maxy - miny) * i / 30
    cut = north.intersection(LineString([(-1e5, y), (1e5, y)]))
    segs = [cut] if cut.geom_type == 'LineString' else list(getattr(cut, 'geoms', []))
    segs = [s for s in segs if s.length > 0]
    if not segs:
        continue
    s = max(segs, key=lambda g: g.length)
    if s.length > 25:
        pts.append(s.interpolate(0.5, normalized=True).coords[0])
# Fit a gentle curve through the midpoints so the arch bands run smoothly
ys = [q[1] for q in pts]
n_ = len(pts)
my = sum(ys) / n_
# Least-squares quadratic x = a + b*(y-my) + c*(y-my)^2
S = [[sum((y - my) ** (i + j) for y in ys) for j in range(3)] for i in range(3)]
T = [sum(q[0] * (q[1] - my) ** i for q in pts) for i in range(3)]
def solve3(M, v):
    M = [row[:] + [v[i]] for i, row in enumerate(M)]
    for i in range(3):
        piv = M[i][i]
        M[i] = [x / piv for x in M[i]]
        for r in range(3):
            if r != i:
                f = M[r][i]
                M[r] = [a - f * b for a, b in zip(M[r], M[i])]
    return [M[i][3] for i in range(3)]
ca, cb, cc = solve3(S, T)
y_lo, y_hi = miny - 40, maxy + 40
centre = LineString([(ca + cb * (y - my) + cc * (y - my) ** 2, y) for y in (y_lo + (y_hi - y_lo) * k / 40 for k in range(41))])
SPAN = max(north.hausdorff_distance(centre), 20.0)
SPAN = min(SPAN, 30.0)
WALL, RISE = 9.0, 10.0
steps = 10
for k in range(steps):
    d0 = SPAN * k / steps
    d1 = SPAN * (k + 1) / steps
    band = north.intersection(centre.buffer(d1)).difference(centre.buffer(d0) if d0 > 0 else Polygon())
    arch = lambda d: WALL + RISE * math.sqrt(max(0.0, 1 - (d / SPAN) ** 2))
    colour = GLASS if k in (1, 2) else ROOF  # glazed strips either side of the crown
    # From the outer (lower) edge of the band up to its inner (higher) edge: no gaps
    ground(band, 'shed-roof', colour, arch(d1) - 0.6, arch(d0))
# Outer walls of the shed (left open at the south end where the trains come in)
outer = north.difference(centre.buffer(SPAN - 1.6))
ground(outer.difference(box(-1e5, -1e5, 1e5, (51.4486 - LAT0) * KY)), 'shed-wall', STONE, 0, WALL)
# Platform canopies
for poly in (south, P['canopy1'], P['canopy2']):
    ground(poly, 'canopy', CANOPY, 4.6, 5.4)
# Station frontage and its clock tower
ridged(P['frontage'], 'frontage', 13.0, 17.0, STONE, '#6b7280')
front = P['frontage']
ax, _ = long_axis(front)
if ax.coords[0][0] > ax.coords[1][0]:
    ax = LineString(ax.coords[::-1])  # run south-west to north-east
tc = ax.interpolate(0.72, normalized=True)
tower = box(tc.x - 3.6, tc.y - 3.6, tc.x + 3.6, tc.y + 3.6)
ang = math.degrees(math.atan2(ax.coords[1][1] - ax.coords[0][1], ax.coords[1][0] - ax.coords[0][0]))
tower = affinity.rotate(tower, ang, origin=tc)
ground(tower, 'clock-tower', STONE, 0, 30.0)
ground(affinity.scale(tower, 1.12, 1.12), 'clock-tower', STONE, 27.5, 28.5)
ground(affinity.scale(tower, 0.62, 0.62), 'clock-tower', STONE, 30.0, 35.0)
# Brunel's original station and the Engine Shed
ridged(P['passenger_shed'], 'passenger-shed', 12.0, 18.0, STONE, '#5f6b75')
ridged(P['engine_shed'], 'engine-shed', 10.0, 14.0, STONE, '#5f6b75')

# ---------------------------------------------------------------------------
# Ashton Gate Stadium (Bristol City and Bristol Bears)
# ---------------------------------------------------------------------------
def decode_ag(s):
    # Compact OSM ring: "(lon+2.62)*1e5,(lat-51.44)*1e5" pairs
    pts = []
    for p_ in s.split():
        a, b = p_.split(',')
        pts.append(to_xy(int(a) / 1e5 - 2.62, int(b) / 1e5 + 51.44))
    return Polygon(pts).buffer(0)


AG_PITCH = decode_ag('-17,72 49,-22 -53,-50 -119,45 -17,72')
AG_STANDS = {
    # name: (OSM outline, roof height from OSM "height")
    'Atyeo Stand': ('-12,97 1,78 -125,44 -135,59 -122,63 -123,64 -111,67 -111,68 -93,73 -94,75 -57,84 -54,85 -51,86 -49,87 -46,87 -43,88 -40,89 -37,90 -35,90 -32,91 -29,92 -12,97', 15),
    'Dolman Stand': ('19,76 31,79 88,-4 48,-15 -10,68 8,73 19,76', 20),
    'Lansdown Stand': ('-184,25 -120,-67 -114,-65 -55,-49 -119,43 -129,40 -178,27 -184,25', 35),
    'South Stand': ('97,-9 98,-10 99,-12 100,-14 100,-15 101,-16 101,-17 101,-19 102,-20 102,-22 102,-23 102,-24 102,-26 101,-27 101,-28 101,-30 100,-31 99,-33 99,-34 98,-35 97,-36 95,-38 94,-40 93,-41 91,-42 89,-44 87,-45 85,-46 82,-48 79,-49 76,-50 73,-51 21,-65 11,-68 -20,-76 -66,-89 -69,-90 -71,-90 -73,-90 -75,-91 -77,-91 -80,-91 -83,-90 -86,-90 -88,-90 -90,-89 -93,-88 -95,-87 -96,-86 -98,-85 -99,-84 -100,-83 -102,-81 -103,-80 -103,-80 -111,-70 -114,-65 -55,-49 52,-23 53,-21 48,-15 88,-4 92,-2 97,-9', 20),
}
SEATS = '#b4232c'
STAND_ROOF = '#d9dde1'


def ag(poly, part, color, base, height):
    add(poly, {'lm': 'ag', 'part': part, 'color': color, 'ref': 'ground', 'base': round(base, 2), 'height': round(height, 2)})


ag(AG_PITCH, 'pitch', '#3f8f46', 0, 0.25)
for name, (ring, H) in AG_STANDS.items():
    stand = decode_ag(ring).difference(AG_PITCH)
    d_min = stand.distance(AG_PITCH)
    d_max = max(AG_PITCH.distance(Point(c)) for c in stand.exterior.coords) if stand.geom_type == 'Polygon' else max(AG_PITCH.distance(Point(c)) for g in stand.geoms for c in g.exterior.coords)
    d_max = min(d_max, 60.0)
    depth = d_max - d_min
    seat_top = H - 5.0
    # Raked seating: rows rise away from the pitch
    steps = 8
    for k in range(steps):
        d0 = d_min + depth * k / steps
        d1 = d_min + depth * (k + 1) / steps
        band = stand.intersection(AG_PITCH.buffer(d1)).difference(AG_PITCH.buffer(d0))
        h = 1.5 + (seat_top - 1.5) * (k + 1) / steps
        ag(band, 'seats', SEATS, 0, h)
    # Back wall and anything beyond the rake
    ag(stand.difference(AG_PITCH.buffer(d_max - 1.5)), 'stand-wall', '#9ca3af', 0, H - 1.0)
    # Roof over the stand, cantilevered out over most of the rows
    ag(stand.difference(AG_PITCH.buffer(d_min + depth * 0.12)), 'stand-roof', STAND_ROOF, H - 1.2, H)

out = {
    'type': 'FeatureCollection',
    'metadata': {
        'title': '3D landmarks for the ride: Clifton Suspension Bridge, Ashton Gate Stadium and Bristol Temple Meads',
        'sources': [
            'Footprints and bridge position: OpenStreetMap contributors (ODbL), retrieved 30 November 2026',
            'Heights approximate; bridge deck level from Mapterhorn terrain',
        ],
        'generator': 'tools/build_landmarks.py',
    },
    'features': features,
}
path = Path(__file__).resolve().parent.parent / 'data' / 'landmarks.geojson'
path.write_text(json.dumps(out, separators=(',', ':')) + '\n')
print(f'{len(features)} features, {path.stat().st_size // 1024} KB -> {path}')
