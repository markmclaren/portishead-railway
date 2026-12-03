// Trees as 3D objects (trunk + crown), drawn with deck.gl instanced meshes.
//
// The terrain is a height field, so it can't show a crown with air and a trunk
// underneath; trees draped into it look like fabric over a pole. Instead,
// tools/build_trees.py finds each tree in the Environment Agency LiDAR
// (position, ground height, height, crown radius, conifer or broadleaf) and the
// terrain is built without them (build_dsm_pmtiles.py --trees-as-objects).
//
// The look follows the illustrated trees in the 2017 MetroWest consultation
// drawings: bright lime, cauliflower-shaped crowns that are sunlit on top and
// a deeper green underneath, on a slim grey-brown trunk. The shading is baked
// into each crown mesh as vertex colours, so it reads well whatever the light.
//
// Needs deck.gl's standalone bundle loaded as a global (`deck`).

const TRUNK_COLOR = [112, 96, 80];
const WOODLAND_RADIUS = 15; // metres searched for neighbouring trees
const WOODLAND_MIN = 2; // up to this many neighbours: a lone or street tree
const WOODLAND_FULL = 7; // this many or more: full woodland
const WOODLAND_GROWTH = 0.2; // extra crown width in full woodland
const CROWN_VARIANTS = 3; // differently lumped crown meshes, so neighbours don't match
const DRAW_RADIUS = 2500; // metres around the view centre; fog hides what's beyond
const RECULL_DISTANCE = 300; // metres the view moves before the set is refreshed
const TRUNK_CLEARANCE = 11.5; // metres from open-air track centreline kept free of trunks
const CROWN_CLEARANCE = 10.0; // metres from open-air track centreline kept free of overhanging crowns
const KX = 111320 * Math.cos((51.46 * Math.PI) / 180);
const KY = 110540;

// ------------------------------------------------------------ meshes ----
// Unit shapes; each tree scales them in metres.

// Deterministic 0..1 random for building meshes
function seeded(seed) {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

// A cauliflower crown: a sphere pushed out into a cluster of rounded lumps,
// fitting inside the unit sphere, with sunlit tops and shaded undersides and
// crevices baked in as vertex colours (multiplied by each tree's colour).
function lumpyCrown(seed, rings = 16, segments = 24) {
  const rnd = seeded(seed * 7919 + 17);
  // Many small leafy puffs all over, fewer underneath, like the drawings
  const lumps = [];
  for (let k = 0; k < 24; k++) {
    const z = Math.min(1, -0.55 + Math.sqrt(rnd()) * 1.6);
    const t = rnd() * Math.PI * 2;
    const rr = Math.sqrt(Math.max(0, 1 - z * z));
    const size = 0.28 + rnd() * 0.12; // angular radius, radians
    lumps.push({ v: [rr * Math.cos(t), rr * Math.sin(t), z], cos: Math.cos(size), w: 0.12 + rnd() * 0.08 });
  }
  const positions = [];
  const bulge = [];
  for (let r = 0; r <= rings; r++) {
    const phi = (r / rings) * Math.PI;
    for (let s = 0; s <= segments; s++) {
      const theta = (s / segments) * Math.PI * 2;
      const d = [Math.sin(phi) * Math.cos(theta), Math.sin(phi) * Math.sin(theta), Math.cos(phi)];
      let b = 0;
      for (const l of lumps) {
        const dot = d[0] * l.v[0] + d[1] * l.v[1] + d[2] * l.v[2];
        const near = Math.max(0, (dot - l.cos) / (1 - l.cos)); // 0 at the puff's edge, 1 at its centre
        b = Math.max(b, l.w * Math.sqrt(near));
      }
      // Flatter underneath, as the drawings show
      const rad = 0.84 + b;
      const flat = d[2] < 0 ? 1 + d[2] * 0.2 : 1;
      positions.push(d[0] * rad, d[1] * rad, d[2] * rad * flat);
      bulge.push(b);
    }
  }
  // Fit inside the unit sphere so each tree's radius stays true to the LiDAR
  let max = 0;
  for (let i = 0; i < positions.length; i += 3) {
    max = Math.max(max, Math.hypot(positions[i], positions[i + 1], positions[i + 2]));
  }
  for (let i = 0; i < positions.length; i++) positions[i] /= max;

  const row = segments + 1;
  const indices = [];
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segments; s++) {
      const a = r * row + s;
      const b = a + row;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  // Smooth normals from the faces, so the lumps catch the light
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i] * 3, indices[i + 1] * 3, indices[i + 2] * 3];
    const ux = positions[b] - positions[a];
    const uy = positions[b + 1] - positions[a + 1];
    const uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a];
    const vy = positions[c + 1] - positions[a + 1];
    const vz = positions[c + 2] - positions[a + 2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const v of [a, b, c]) {
      normals[v] += n[0];
      normals[v + 1] += n[1];
      normals[v + 2] += n[2];
    }
  }
  const colors = [];
  for (let i = 0; i < positions.length; i += 3) {
    const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    // Face the poles' degenerate normals outwards
    const nz = len > 1e-6 ? normals[i + 2] / len : Math.sign(positions[i + 2]);
    if (len > 1e-6) {
      normals[i] /= len;
      normals[i + 1] /= len;
      normals[i + 2] /= len;
    } else {
      normals[i + 2] = Math.sign(positions[i + 2]) || 1;
    }
    // Sunlit (warmer, yellower) on top, deeper green underneath, darker where puffs meet
    const up = (nz + 1) / 2;
    const height = (positions[i + 2] + 1) / 2;
    const crevice = 0.64 + 0.36 * Math.min(1, bulge[i / 3] / 0.1);
    const k = (0.52 + 0.24 * height + 0.24 * up) * crevice;
    colors.push(k * (0.68 + 0.36 * up * up), k * (0.94 + 0.08 * up), k * (1.0 - 0.22 * up));
  }
  return {
    attributes: {
      positions: { value: new Float32Array(positions), size: 3 },
      normals: { value: normals, size: 3 },
      colors: { value: new Float32Array(colors), size: 3 },
    },
    indices: { value: new Uint16Array(indices), size: 1 },
  };
}

// Cone/cylinder from z=0 (radius r0) to z=1 (radius r1)
function frustum(r0, r1, segments = 10, cap = true) {
  const positions = [];
  const normals = [];
  const indices = [];
  const slope = r0 - r1; // normal tilt for a cone
  for (let s = 0; s <= segments; s++) {
    const t = (s / segments) * Math.PI * 2;
    const c = Math.cos(t);
    const n = Math.sin(t);
    const len = Math.hypot(1, slope);
    positions.push(c * r0, n * r0, 0, c * r1, n * r1, 1);
    normals.push(c / len, n / len, slope / len, c / len, n / len, slope / len);
  }
  for (let s = 0; s < segments; s++) {
    const a = s * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  if (cap && r0 > 0) {
    const base = positions.length / 3;
    positions.push(0, 0, 0);
    normals.push(0, 0, -1);
    for (let s = 0; s <= segments; s++) {
      const t = (s / segments) * Math.PI * 2;
      positions.push(Math.cos(t) * r0, Math.sin(t) * r0, 0);
      normals.push(0, 0, -1);
    }
    for (let s = 0; s < segments; s++) indices.push(base, base + s + 2, base + s + 1);
  }
  return mesh(positions, normals, indices);
}

function mesh(positions, normals, indices) {
  return {
    attributes: {
      positions: { value: new Float32Array(positions), size: 3 },
      normals: { value: new Float32Array(normals), size: 3 },
    },
    indices: { value: new Uint16Array(indices), size: 1 },
  };
}

// ------------------------------------------------------------- data ----

// Small deterministic hash so each tree keeps its own tint and rotation
function rand(i, salt) {
  let x = Math.imul(i ^ salt, 0x9e3779b1);
  x ^= x >>> 15;
  x = Math.imul(x, 0x85ebca77);
  x ^= x >>> 13;
  return ((x >>> 0) % 10000) / 10000;
}

function buildTrackMatcher(segments) {
  if (!segments || !segments.length) return null;
  const segs = [];
  for (const [a, b] of segments) {
    const ax = a[0] * KX;
    const ay = a[1] * KY;
    const bx = b[0] * KX;
    const by = b[1] * KY;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1e-6) continue;
    segs.push({
      ax,
      ay,
      dx,
      dy,
      len2,
      minX: Math.min(ax, bx),
      maxX: Math.max(ax, bx),
      minY: Math.min(ay, by),
      maxY: Math.max(ay, by),
    });
  }
  if (!segs.length) return null;
  const pad = 35;
  return function distToTrack(px, py) {
    let best2 = pad * pad;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (px < s.minX - pad || px > s.maxX + pad || py < s.minY - pad || py > s.maxY + pad) continue;
      const t = Math.max(0, Math.min(1, ((px - s.ax) * s.dx + (py - s.ay) * s.dy) / s.len2));
      const ex = px - (s.ax + s.dx * t);
      const ey = py - (s.ay + s.dy * t);
      const d2 = ex * ex + ey * ey;
      if (d2 < best2) best2 = d2;
    }
    return best2 < pad * pad ? Math.sqrt(best2) : Infinity;
  };
}

// How wooded each tree's surroundings are, 0 (on its own) to 1 (in woodland),
// from how many other trees stand within WOODLAND_RADIUS metres
function woodlandFactors(raw) {
  const n = raw.count;
  const cell = WOODLAND_RADIUS;
  const grid = new Map();
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    xs[i] = raw.lon[i] * KX;
    ys[i] = raw.lat[i] * KY;
    const key = Math.floor(xs[i] / cell) * 1e6 + Math.floor(ys[i] / cell);
    let list = grid.get(key);
    if (!list) grid.set(key, (list = []));
    list.push(i);
  }
  const out = new Float32Array(n);
  const r2 = WOODLAND_RADIUS * WOODLAND_RADIUS;
  for (let i = 0; i < n; i++) {
    const cx = Math.floor(xs[i] / cell);
    const cy = Math.floor(ys[i] / cell);
    let count = 0;
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const list = grid.get(gx * 1e6 + gy);
        if (!list) continue;
        for (const j of list) {
          if (j === i) continue;
          const dx = xs[j] - xs[i];
          const dy = ys[j] - ys[i];
          if (dx * dx + dy * dy < r2) count++;
        }
      }
    }
    out[i] = Math.max(0, Math.min(1, (count - WOODLAND_MIN) / (WOODLAND_FULL - WOODLAND_MIN)));
  }
  return out;
}

function prepare(raw, exaggeration, trackPath) {
  const n = raw.count;
  const trunks = [];
  const broadleaf = [];
  const conifers = [];
  const distToTrack = buildTrackMatcher(trackPath);
  const woodland = woodlandFactors(raw);

  for (let i = 0; i < n; i++) {
    const lon = raw.lon[i];
    const lat = raw.lat[i];
    const px = lon * KX;
    const py = lat * KY;
    const dTrack = distToTrack ? distToTrack(px, py) : Infinity;

    // Keep the railway clearance envelope free of overgrown trackside trunks
    if (dTrack < TRUNK_CLEARANCE) continue;

    const h = Math.min(raw.height[i], 40);
    // In woodland, fuller crowns so the canopy closes up instead of showing
    // a forest of separate lollipops; lone and street trees keep the drawn look
    const wood = woodland[i];
    let r = Math.max(0.8, Math.min(raw.radius[i] * (1 + WOODLAND_GROWTH * wood), 13));
    // Prune lineside crowns so branches don't overhang into the Cab camera windscreen
    if (dTrack < 30) {
      const maxR = Math.max(1.0, (dTrack - CROWN_CLEARANCE) / 1.12);
      if (r > maxR) r = maxR;
    }
    const conifer = raw.conifer[i] === 1;
    const ground = raw.ground[i] * exaggeration;
    const pos = [lon, lat, ground];
    const yaw = rand(i, 7) * 360;
    const ex = exaggeration;

    let crownBase;
    let crownHeight;
    if (conifer) {
      crownBase = h * 0.15;
      crownHeight = h - crownBase;
    } else {
      // Broadleaf: a rounded crown on a clear stem, as in the drawings — at most
      // 65% of the height and never much taller than it is wide. Woodland trees
      // get deeper crowns (up to 80%), so less bare trunk shows under the canopy
      crownHeight = Math.min(h * (0.65 + 0.15 * wood), r * (2.3 + 0.7 * wood));
      crownBase = h - crownHeight;
    }
    const trunkR = Math.max(0.14, Math.min(0.6, h * 0.02));
    trunks.push({
      pos,
      scale: [trunkR, trunkR, (crownBase + crownHeight * 0.35) * ex],
      yaw,
    });

    // Colour: a softened version of the drawings' lime greens, with a little variety; conifers
    // a deeper green so they still stand apart
    const t = rand(i, 13);
    const shade = 0.92 + rand(i, 29) * 0.16;
    const base = conifer ? [52, 104, 52] : [84 + t * 24, 146 + t * 18, 56 + t * 14];
    const color = base.map((c) => Math.round(Math.min(255, c * shade)));

    if (conifer) {
      conifers.push({ pos, conifer, color, yaw, translation: [0, 0, crownBase * ex], scale: [r, r, crownHeight * ex] });
    } else {
      const squash = 0.92 + rand(i, 41) * 0.16;
      broadleaf.push({
        pos,
        conifer,
        color,
        yaw,
        variant: Math.floor(rand(i, 53) * CROWN_VARIANTS),
        translation: [0, 0, (crownBase + crownHeight / 2) * ex],
        scale: [r * squash, r * (2 - squash), (crownHeight / 2) * ex],
      });
    }
  }
  return { trunks, broadleaf, conifers };
}

// ------------------------------------------------------------ layers ----

// Only the trees near the view: keeps phones happy along a line with ~100k trees
function nearby(d, center) {
  const kx = 111320 * Math.cos((center.lat * Math.PI) / 180);
  const ky = 110540;
  const r2 = DRAW_RADIUS * DRAW_RADIUS;
  const near = (o) => {
    const dx = (o.pos[0] - center.lng) * kx;
    const dy = (o.pos[1] - center.lat) * ky;
    return dx * dx + dy * dy < r2;
  };
  return {
    trunks: d.trunks.filter(near),
    broadleaf: d.broadleaf.filter(near),
    conifers: d.conifers.filter(near),
  };
}

function metresBetween(a, b) {
  const kx = 111320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot((a.lng - b.lng) * kx, (a.lat - b.lat) * 110540);
}

const crownMeshes = Array.from({ length: CROWN_VARIANTS }, (_, k) => lumpyCrown(k + 1));
const trunkMesh = frustum(1, 0.6, 6, false);
const coniferMesh = frustum(1, 0, 10, true);

function buildLayers(d, visible) {
  const { SimpleMeshLayer } = deck;
  const common = {
    visible,
    getPosition: (o) => o.pos,
    getOrientation: (o) => [0, o.yaw, 0],
    getScale: (o) => o.scale,
    // Generous ambient light keeps the colours clean like the drawings; the
    // crown meshes carry their own top-to-bottom shading
    material: { ambient: 0.56, diffuse: 0.5, shininess: 6, specularColor: [20, 26, 16] },
  };
  const crowns = crownMeshes.map((mesh, k) => new SimpleMeshLayer({
    ...common,
    id: `trees-broadleaf-${k}`,
    data: d.broadleaf.filter((o) => o.variant === k),
    mesh,
    getColor: (o) => o.color,
    getTranslation: (o) => o.translation,
  }));
  return [
    new SimpleMeshLayer({
      ...common,
      id: 'trees-trunks',
      data: d.trunks,
      mesh: trunkMesh,
      getColor: TRUNK_COLOR,
    }),
    ...crowns,
    new SimpleMeshLayer({
      ...common,
      id: 'trees-conifers',
      data: d.conifers,
      mesh: coniferMesh,
      getColor: (o) => o.color,
      getTranslation: (o) => o.translation,
    }),
  ];
}

/**
 * Draw LiDAR trees on a MapLibre map.
 * @param {maplibregl.Map} map
 * @param {object} opts
 * @param {string} opts.url            trees JSON from tools/build_trees.py
 * @param {number} opts.exaggeration   the terrain exaggeration, so trees stand on the ground
 * @param {() => boolean} opts.isVisible  checked each frame; trees are only fetched once first needed
 */
export function initTrees(
  map,
  {
    url = 'data/trees.json',
    exaggeration = 1,
    isVisible = () => true,
    getClearanceSegments = null,
    getExtraLayers = null,
  } = {},
) {
  if (typeof deck === 'undefined' || !deck.MapLibreOverlay) {
    console.info('Trees unavailable: deck.gl not loaded');
    return null;
  }
  const overlay = new deck.MapLibreOverlay({ interleaved: true, layers: [] });
  let data = null;
  let loading = false;
  let shown = false;
  let culledAt = null;
  let cachedTreeLayers = [];
  let lastExtraSig = '';

  function update(force = false) {
    const want = Boolean(isVisible());
    if (want && !data && !loading) {
      loading = true;
      const segsPromise = typeof getClearanceSegments === 'function'
        ? Promise.resolve(getClearanceSegments()).catch(() => null)
        : Promise.resolve(null);
      Promise.all([
        fetch(url).then((r) => {
          if (!r.ok) throw new Error(`${r.status} ${url}`);
          return r.json();
        }),
        segsPromise,
      ])
        .then(([raw, segs]) => {
          data = prepare(raw, exaggeration, segs);
          shown = !want; // force a refresh below
          update(true);
        })
        .catch((err) => console.info('Trees unavailable:', err.message));
    }

    let treesDirty = false;
    if (data) {
      const center = map.getCenter();
      const moved = !culledAt || metresBetween(center, culledAt) > RECULL_DISTANCE;
      if (want !== shown || (want && moved)) {
        shown = want;
        if (want && moved) culledAt = center;
        const empty = { trunks: [], broadleaf: [], conifers: [] };
        cachedTreeLayers = buildLayers(want ? nearby(data, culledAt) : empty, want);
        treesDirty = true;
      }
    }

    const extra = typeof getExtraLayers === 'function' ? getExtraLayers().filter(Boolean) : [];
    const extraSig = extra.map((l) => `${l.id}:${l.props.visible}:${l.props.data?.length || 0}`).join('|');
    if (!force && !treesDirty && extraSig === lastExtraSig) return;
    lastExtraSig = extraSig;
    overlay.setProps({ layers: cachedTreeLayers.concat(extra) });
  }

  map.addControl(overlay);
  map.on('render', () => update(false));
  update(true);
  return { overlay, refresh: () => update(true) };
}
