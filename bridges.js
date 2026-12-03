// True-3D bridges, road overbridges, Clifton Suspension Bridge, M5 Avonmouth Bridge,
// and stone tunnel portals rendered via deck.gl SimpleMeshLayer in absolute world metres.
//
// Why deck.gl instead of MapLibre fill-extrusion?
// MapLibre fill-extrusion anchors every polygon to the local terrain mesh at its
// tile-clipped centroid, which causes steps/jagged links on steep slopes (Clifton
// Suspension Bridge chains over the Avon Gorge cliffs, M5 embankments) and cracks at
// tile boundaries. Placing 3D meshes directly at [lon, lat, elevASL * exaggeration]
// keeps every deck, parapet, chain, and hanger dead-smooth regardless of terrain slope
// or whether LiDAR is on or off.

const KX = 111320 * Math.cos((51.46 * Math.PI) / 180);
const KY = 110540;

// Unit cube [-0.5..0.5]^3 with flat per-face outward normals (CCW winding).
function boxMesh() {
  const faces = [
    // +Z top
    { n: [0, 0, 1], v: [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]] },
    // -Z bottom
    { n: [0, 0, -1], v: [[-0.5, 0.5, -0.5], [0.5, 0.5, -0.5], [0.5, -0.5, -0.5], [-0.5, -0.5, -0.5]] },
    // +X east
    { n: [1, 0, 0], v: [[0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5], [0.5, -0.5, 0.5]] },
    // -X west
    { n: [-1, 0, 0], v: [[-0.5, 0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5]] },
    // +Y north
    { n: [0, 1, 0], v: [[0.5, 0.5, -0.5], [-0.5, 0.5, -0.5], [-0.5, 0.5, 0.5], [0.5, 0.5, 0.5]] },
    // -Y south
    { n: [0, -1, 0], v: [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5]] },
  ];
  const positions = [];
  const normals = [];
  const indices = [];
  let base = 0;
  for (const f of faces) {
    for (const p of f.v) {
      positions.push(p[0], p[1], p[2]);
      normals.push(f.n[0], f.n[1], f.n[2]);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    base += 4;
  }
  return {
    attributes: {
      positions: { value: new Float32Array(positions), size: 3 },
      normals: { value: new Float32Array(normals), size: 3 },
    },
    indices: { value: new Uint16Array(indices), size: 1 },
  };
}

let cachedBoxMesh = null;
function getBoxMesh() {
  if (!cachedBoxMesh) cachedBoxMesh = boxMesh();
  return cachedBoxMesh;
}

// Column-major 4x4 ENU transform matrix for a 3D beam from p0 -> p1 ([lon, lat, z])
// with horizontal width W and normal thickness H (z values already scaled by exaggeration).
function beamInstance(p0, p1, width, height, color, extraLen = 0) {
  const dx = (p1[0] - p0[0]) * KX;
  const dy = (p1[1] - p0[1]) * KY;
  const dz = p1[2] - p0[2];
  const L = Math.hypot(dx, dy, dz);
  if (L < 0.05) return null;
  const hLen = Math.hypot(dx, dy);
  const ux = dx / L;
  const uy = dy / L;
  const uz = dz / L;
  let vx, vy, vz, wx, wy, wz;
  if (hLen < 1e-4) {
    // Purely vertical column
    vx = 1; vy = 0; vz = 0;
    wx = 0; wy = 1; wz = 0;
  } else {
    vx = -dy / hLen;
    vy = dx / hLen;
    vz = 0;
    // Right-handed w = u x v (always points upward)
    wx = -uz * (dx / hLen);
    wy = -uz * (dy / hLen);
    wz = hLen / L;
  }
  const len = L + extraLen;
  return {
    pos: [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2],
    color,
    matrix: [
      ux * len, uy * len, uz * len, 0,
      vx * width, vy * width, vz * width, 0,
      wx * height, wy * height, wz * height, 0,
      0, 0, 0, 1,
    ],
  };
}

// Axis-aligned horizontal-plane box centered at [lon, lat, zMid] with horizontal basis (ux, uy)
function boxInstance(lon, lat, zBot, zTop, ux, uy, lenU, lenV, color) {
  const h = zTop - zBot;
  if (h < 0.05 || lenU < 0.05 || lenV < 0.05) return null;
  const vx = -uy;
  const vy = ux;
  return {
    pos: [lon, lat, (zBot + zTop) / 2],
    color,
    matrix: [
      ux * lenU, uy * lenU, 0, 0,
      vx * lenV, vy * lenV, 0, 0,
      0, 0, h, 0,
      0, 0, 0, 1,
    ],
  };
}

function offsetLngLat(lon, lat, ux, uy, u, v) {
  const vx = -uy;
  const vy = ux;
  return [lon + (ux * u + vx * v) / KX, lat + (uy * u + vy * v) / KY];
}

// ---------------------------------------------------------------------------
// Palette (RGB 0..255)
// ---------------------------------------------------------------------------
const C_STONE = [205, 185, 143];      // Bath stone (Clifton towers)
const C_SANDSTONE = [154, 91, 76];    // Leigh Woods sandstone abutment
const C_IRON = [48, 54, 61];          // Wrought-iron chains & hangers
const C_DECK_ROAD = [75, 85, 99];     // Road tarmac / bridge deck
const C_DECK_RAIL = [156, 150, 144];  // Railway viaduct deck
const C_DECK_FOOT = [15, 118, 110];   // Active-travel teal footbridge
const C_PARAPET = [203, 213, 225];    // Light concrete/steel parapet
const C_PIER = [139, 129, 119];       // Concrete/stone piers
const C_ABUTMENT = [120, 113, 108];   // Masonry abutments & tunnel wing walls
const C_COPING = [168, 162, 158];     // Portal stone coping
const C_BORE = [24, 20, 18];          // Dark tunnel mouth interior

// ---------------------------------------------------------------------------
// 1. Clifton Suspension Bridge (smooth 3D catenary chains, hangers, deck, towers)
// ---------------------------------------------------------------------------
function addCliftonSuspensionBridge(items, ex) {
  const A = [-2.6291215, 51.4544533]; // Leigh Woods tower
  const B = [-2.6264921, 51.4554849]; // Clifton tower
  const dx = (B[0] - A[0]) * KX;
  const dy = (B[1] - A[1]) * KY;
  const L = Math.hypot(dx, dy);
  const ux = dx / L;
  const uy = dy / L;
  const DECK_A = 80.2;
  const DECK_B = 80.8;
  const TOWER_H = 26.0;
  const SAG_LOW = 1.6;
  const CHAIN_V = 6.2;

  const deckZ = (u) => (DECK_A + (DECK_B - DECK_A) * Math.max(0, Math.min(1, u / L))) * ex;
  const ptUV = (u, v, z) => [...offsetLngLat(A[0], A[1], ux, uy, u, v), z];
  const chainZ = (u) => {
    const s = (2 * u) / L - 1;
    return deckZ(u) + SAG_LOW + (TOWER_H - 2.4 - SAG_LOW) * s * s;
  };
  const push = (inst) => { if (inst) items.push(inst); };

  // Continuous smooth main deck + approach spans + side parapets
  push(beamInstance(ptUV(-34, 0, deckZ(-34) - 1.0), ptUV(L + 16, 0, deckZ(L + 16) - 1.0), 10.2, 2.0, C_DECK_ROAD));
  for (const side of [-1, 1]) {
    const v = side * 4.9;
    push(beamInstance(ptUV(-34, v, deckZ(-34) + 0.65), ptUV(L + 16, v, deckZ(L + 16) + 0.65), 0.45, 1.3, C_IRON));
  }

  // Tall Leigh Woods sandstone abutment seated deep into the gorge cliff
  const [abLon, abLat] = offsetLngLat(A[0], A[1], ux, uy, -2, 0);
  push(boxInstance(abLon, abLat, 0, deckZ(0) - 2.0, ux, uy, 22, 17.6, C_SANDSTONE));

  // Two Bath-stone towers (legs, upper arch lintel, cornice cap)
  for (const uc of [0, L]) {
    const dz = deckZ(uc);
    const bot = uc === 0 ? dz - 2.0 : Math.max(0, dz - 16);
    for (const vCenter of [-6.75, 6.75]) {
      const [lon, lat] = offsetLngLat(A[0], A[1], ux, uy, uc, vCenter);
      push(boxInstance(lon, lat, bot, dz + TOWER_H, ux, uy, 8.4, 3.7, C_STONE));
    }
    const [tLon, tLat] = offsetLngLat(A[0], A[1], ux, uy, uc, 0);
    // Arch lintel over roadway
    push(boxInstance(tLon, tLat, dz + 18.2, dz + TOWER_H - 0.8, ux, uy, 6.8, 9.8, C_STONE));
    // Overhanging cornice cap
    push(boxInstance(tLon, tLat, dz + TOWER_H - 0.8, dz + TOWER_H + 0.8, ux, uy, 9.4, 18.2, C_STONE));
  }

  // Smoothly angled 3D suspension chains, vertical hangers, and anchor back-stays
  const segs = 44;
  for (const side of [-1, 1]) {
    const v = side * CHAIN_V;
    // Main catenary chains
    for (let k = 0; k < segs; k++) {
      const u0 = (L * k) / segs;
      const u1 = (L * (k + 1)) / segs;
      push(beamInstance(ptUV(u0, v, chainZ(u0)), ptUV(u1, v, chainZ(u1)), 0.75, 0.95, C_IRON, 0.25));
    }
    // Vertical hangers every ~8 m connecting exact deck level to exact chain level
    for (let u = 8; u < L - 4; u += 8) {
      const [lon, lat] = offsetLngLat(A[0], A[1], ux, uy, u, v);
      push(boxInstance(lon, lat, deckZ(u) - 0.4, chainZ(u), ux, uy, 0.32, 0.32, C_IRON));
    }
    // Back-stays descending cleanly from each tower saddle into the cliff anchorages
    for (const [start, dir] of [[0, -1], [L, 1]]) {
      const pTop = ptUV(start + dir * 4.2, v, deckZ(start) + TOWER_H - 2.4);
      const pBot = ptUV(start + dir * 42, v, deckZ(start) - 1.5);
      push(beamInstance(pTop, pBot, 0.75, 0.95, C_IRON));
    }
  }
}

// ---------------------------------------------------------------------------
// 2. M5 Avonmouth Bridge (1.4 km smooth arched motorway viaduct over the Avon)
// ---------------------------------------------------------------------------
function addAvonmouthBridge(items, ex) {
  const A = [-2.698083, 51.484404];
  const B = [-2.686647, 51.494698];
  const dx = (B[0] - A[0]) * KX;
  const dy = (B[1] - A[1]) * KY;
  const L = Math.hypot(dx, dy);
  const ux = dx / L;
  const uy = dy / L;
  const halfW = 15.5;
  const deckZ = (t) => (24.0 + (14.5 - 24.0) * t + 15.5 * (Math.sin(Math.PI * t) ** 1.15)) * ex;
  const ptUV = (u, v, z) => [...offsetLngLat(A[0], A[1], ux, uy, u, v), z];
  const push = (inst) => { if (inst) items.push(inst); };

  const segs = 36;
  for (let k = 0; k < segs; k++) {
    const t0 = k / segs;
    const t1 = (k + 1) / segs;
    const tMid = (t0 + t1) / 2;
    const u0 = t0 * L;
    const u1 = t1 * L;
    const z0 = deckZ(t0);
    const z1 = deckZ(t1);
    const girderH = (tMid > 0.34 && tMid < 0.56 ? 4.2 : 2.6) * ex;
    // Smoothly pitched box-girder road deck
    push(beamInstance(ptUV(u0, 0, z0 - girderH / 2), ptUV(u1, 0, z1 - girderH / 2), halfW * 2, girderH, C_DECK_ROAD, 0.6));
    // Twin side parapets + central motorway reservation barrier
    for (const [v, w, h] of [[-halfW + 0.35, 0.7, 1.25], [0, 0.9, 0.95], [halfW - 0.35, 0.7, 1.25]]) {
      push(beamInstance(ptUV(u0, v, z0 + h / 2), ptUV(u1, v, z1 + h / 2), w, h, C_PARAPET, 0.4));
    }
  }

  // Twin concrete viaduct piers (wide clear main navigation span over the River Avon at t=0.38..0.54)
  const pierTs = [0.06, 0.12, 0.18, 0.24, 0.30, 0.36, 0.54, 0.60, 0.66, 0.72, 0.78, 0.84, 0.90, 0.95];
  for (const t of pierTs) {
    const u = t * L;
    const girderH = (t > 0.34 && t < 0.56 ? 4.2 : 2.6) * ex;
    const pierTop = deckZ(t) - girderH + 0.5;
    for (const vCenter of [-8.8, 8.8]) {
      const [lon, lat] = offsetLngLat(A[0], A[1], ux, uy, u, vCenter);
      push(boxInstance(lon, lat, -5, pierTop, ux, uy, 3.6, 4.0, C_PIER));
    }
  }
}

// ---------------------------------------------------------------------------
// 3. Build all 3D bridge/overbridge/viaduct/portal meshes in absolute metres
// ---------------------------------------------------------------------------
export async function buildBridgeMeshes({
  structures,
  overbridges,
  trackAt,
  groundAt,
  pointAt,
  total,
  sampleElevations,
  exaggeration,
  raisedDeckMin = 2.5,
}) {
  const items = [];
  const ex = exaggeration;
  const push = (inst) => { if (inst) items.push(inst); };

  // Iconic landmarks: Clifton Suspension Bridge & M5 Avonmouth Bridge
  addCliftonSuspensionBridge(items, ex);
  addAvonmouthBridge(items, ex);

  // Railway underbridge decks & viaduct piers (e.g. Pill Viaduct)
  for (const s of structures) {
    if (s.tunnel) continue;
    let maxLift = 0;
    for (let d = s.from; d <= s.to; d += 5) maxLift = Math.max(maxLift, trackAt(d) - groundAt(d));
    if (maxLift < raisedDeckMin) continue;
    const seg = 10;
    for (let d = s.from; d < s.to; d += seg) {
      const d1 = Math.min(d + seg, s.to);
      const p0 = pointAt(d);
      const p1 = pointAt(d1);
      const z0 = trackAt(d) * ex;
      const z1 = trackAt(d1) * ex;
      push(beamInstance([p0[0], p0[1], z0 - 0.8], [p1[0], p1[1], z1 - 0.8], 7.0, 2.0, C_DECK_RAIL, 0.3));
    }
    if (s.to - s.from > 40) {
      const count = Math.max(1, Math.round((s.to - s.from) / 22) - 1);
      for (let k = 1; k <= count; k++) {
        const d = s.from + ((s.to - s.from) * k) / (count + 1);
        const [lon, lat] = pointAt(d);
        const a = pointAt(Math.max(0, d - 4));
        const b = pointAt(Math.min(total, d + 4));
        const tx = (b[0] - a[0]) * KX;
        const ty = (b[1] - a[1]) * KY;
        const tl = Math.hypot(tx, ty) || 1;
        push(boxInstance(lon, lat, groundAt(d) * ex - 4, trackAt(d) * ex - 1.6, tx / tl, ty / tl, 3.2, 6.4, C_PIER));
      }
    }
  }

  // Road & footbridge overbridges crossing ABOVE the railway (single continuous flat span each!)
  const endPts = [];
  for (const ob of overbridges) {
    const [cx, cy] = ob.mid;
    endPts.push(offsetLngLat(cx, cy, ob.ux, ob.uy, -ob.halfSpan, 0));
    endPts.push(offsetLngLat(cx, cy, ob.ux, ob.uy, ob.halfSpan, 0));
  }
  const endElevs = await sampleElevations(endPts).catch(() => endPts.map(() => NaN));

  overbridges.forEach((ob, idx) => {
    const [cx, cy] = ob.mid;
    const { ux, uy, halfSpan: L, width, clearance, thickness, kind } = ob;
    const halfW = width / 2;
    const trackZ = trackAt(ob.d);
    const minDeckZ = trackZ + clearance + thickness;
    const gA = Number.isFinite(endElevs[idx * 2]) ? endElevs[idx * 2] : minDeckZ;
    const gB = Number.isFinite(endElevs[idx * 2 + 1]) ? endElevs[idx * 2 + 1] : minDeckZ;
    // Tie cleanly into the real embankment ends while guaranteeing full clearance over the tracks
    const deckA = Math.max(gA + 0.5, minDeckZ) * ex;
    const deckB = Math.max(gB + 0.5, minDeckZ) * ex;
    const thickEx = thickness * ex;
    const deckColor = kind === 'footbridge' ? C_DECK_FOOT : C_DECK_ROAD;
    const parapetH = kind === 'footbridge' ? 1.3 : 1.15;

    const ptUV = (u, v, z) => [...offsetLngLat(cx, cy, ux, uy, u, v), z];
    const zAt = (u) => deckA + ((deckB - deckA) * (u + L)) / (2 * L || 1);

    // One continuous, glass-smooth 3D bridge deck from abutment A to abutment B
    push(beamInstance(ptUV(-L, 0, deckA - thickEx / 2), ptUV(L, 0, deckB - thickEx / 2), width, thickEx, deckColor));

    // Continuous side parapets (+ central barrier for M5 motorway)
    for (const side of [-1, 1]) {
      const v = side * (halfW - 0.3);
      push(beamInstance(ptUV(-L, v, deckA + parapetH / 2), ptUV(L, v, deckB + parapetH / 2), 0.6, parapetH, C_PARAPET));
    }
    if (kind === 'motorway') {
      push(beamInstance(ptUV(-L, 0, deckA + 0.48), ptUV(L, 0, deckB + 0.48), 0.85, 0.95, C_PARAPET));
    }

    // Flanking stone/concrete abutments leaving a generous 14 m open clearance over the railway
    const gap = 7.2;
    const abBot = Math.min(trackZ, groundAt(ob.d)) * ex - 4;
    const abColor = kind === 'motorway' ? C_PIER : C_ABUTMENT;
    for (const [u0, u1] of [[-L, -gap], [gap, L]]) {
      if (u1 - u0 < 1.5) continue;
      const uMid = (u0 + u1) / 2;
      const [lon, lat] = offsetLngLat(cx, cy, ux, uy, uMid, 0);
      const abTop = zAt(uMid) - thickEx + 0.3;
      push(boxInstance(lon, lat, abBot, abTop, ux, uy, u1 - u0, width + 0.4, abColor));
    }
  });

  // Stone masonry tunnel portals at both ends of every tunnel (exact track-level elevation)
  for (const s of structures) {
    if (!s.tunnel) continue;
    for (const [portalD, intoDir] of [[s.from, 1], [s.to, -1]]) {
      const [cx, cy] = pointAt(portalD);
      const a = pointAt(Math.max(0, portalD - 6));
      const b = pointAt(Math.min(total, portalD + 6));
      const tx = (b[0] - a[0]) * KX;
      const ty = (b[1] - a[1]) * KY;
      const len = Math.hypot(tx, ty) || 1;
      const ux = (tx / len) * intoDir;
      const uy = (ty / len) * intoDir;
      const baseZ = trackAt(portalD) * ex;

      // Wing-wall piers flanking the bore
      for (const vCenter of [-7.8, 7.8]) {
        const [lon, lat] = offsetLngLat(cx, cy, ux, uy, 0, vCenter);
        push(boxInstance(lon, lat, baseZ - 4, baseZ + 9.4, ux, uy, 3.6, 5.8, C_ABUTMENT));
      }
      // Headwall lintel spanning across the bore
      push(boxInstance(cx, cy, baseZ + 6.4, baseZ + 9.6, ux, uy, 3.0, 21.4, C_ABUTMENT));
      // Stone coping cornice across top of portal
      push(boxInstance(cx, cy, baseZ + 9.6, baseZ + 10.3, ux, uy, 3.7, 22.0, C_COPING));
      // Dark recessed tunnel mouth backing right inside the portal
      const [bLon, bLat] = offsetLngLat(cx, cy, ux, uy, 2.6, 0);
      push(boxInstance(bLon, bLat, baseZ - 2, baseZ + 6.5, ux, uy, 2.6, 9.8, C_BORE));
    }
  }

  return items;
}

export function createBridgesLayer(items, visible) {
  if (typeof deck === 'undefined' || !deck.SimpleMeshLayer) return null;
  return new deck.SimpleMeshLayer({
    id: 'ride-bridges-3d',
    data: items || [],
    visible: Boolean(visible && items && items.length),
    mesh: getBoxMesh(),
    // deck.gl can probe accessors before any data exists, so guard against undefined
    getPosition: (o) => o?.pos ?? [0, 0, 0],
    getTransformMatrix: (o) => o?.matrix ?? null,
    getColor: (o) => o?.color ?? [0, 0, 0, 0],
    material: { ambient: 0.52, diffuse: 0.65, shininess: 10, specularColor: [40, 40, 40] },
  });
}
