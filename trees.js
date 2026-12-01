// Trees as 3D objects (trunk + crown), drawn with deck.gl instanced meshes.
//
// The terrain is a height field, so it can't show a crown with air and a trunk
// underneath; trees draped into it look like fabric over a pole. Instead,
// tools/build_trees.py finds each tree in the Environment Agency LiDAR
// (position, ground height, height, crown radius, conifer or broadleaf) and the
// terrain is built without them (build_dsm_pmtiles.py --trees-as-objects).
//
// Needs deck.gl's standalone bundle loaded as a global (`deck`).

const TRUNK_COLOR = [92, 74, 58];
const DRAW_RADIUS = 2500; // metres around the view centre; fog hides what's beyond
const RECULL_DISTANCE = 300; // metres the view moves before the set is refreshed

// ------------------------------------------------------------ meshes ----
// Unit shapes; each tree scales them in metres.

function sphere(rings = 8, segments = 12) {
  const positions = [];
  const normals = [];
  const indices = [];
  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const phi = v * Math.PI;
    for (let s = 0; s <= segments; s++) {
      const theta = (s / segments) * Math.PI * 2;
      const x = Math.sin(phi) * Math.cos(theta);
      const y = Math.sin(phi) * Math.sin(theta);
      const z = Math.cos(phi);
      positions.push(x, y, z);
      normals.push(x, y, z);
    }
  }
  const row = segments + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segments; s++) {
      const a = r * row + s;
      const b = a + row;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return mesh(positions, normals, indices);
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

function prepare(raw, exaggeration) {
  const n = raw.count;
  const trunks = new Array(n);
  const crowns = new Array(n);
  const lobes = [];
  for (let i = 0; i < n; i++) {
    const h = Math.min(raw.height[i], 40);
    const r = Math.max(0.8, Math.min(raw.radius[i], 12));
    const conifer = raw.conifer[i] === 1;
    const ground = raw.ground[i] * exaggeration;
    const pos = [raw.lon[i], raw.lat[i], ground];
    const yaw = rand(i, 7) * 360;
    const ex = exaggeration;

    let crownBase;
    let crownHeight;
    if (conifer) {
      crownBase = h * 0.15;
      crownHeight = h - crownBase;
    } else {
      // Broadleaf: crown about 70% of the height, never taller than it is wide x1.6
      crownHeight = Math.min(h * 0.7, r * 1.6 * 2);
      crownBase = h - crownHeight;
    }
    const trunkR = Math.max(0.15, Math.min(0.8, h * 0.025));
    trunks[i] = {
      pos,
      scale: [trunkR, trunkR, (crownBase + crownHeight * 0.3) * ex],
      yaw,
    };

    // Colour: broadleaf mid greens, conifers darker and bluer, with variety
    const t = rand(i, 13);
    const shade = 0.85 + rand(i, 29) * 0.3;
    const base = conifer ? [46, 82, 52] : [70 + t * 30, 110 + t * 25, 50 + t * 15];
    const color = base.map((c) => Math.round(Math.min(255, c * shade)));

    // Slightly squashed, irregular crowns read better than perfect spheres
    const squash = 0.9 + rand(i, 41) * 0.2;
    if (!conifer) {
      // Two or three smaller lobes around the main crown, so it isn't a lollipop
      const count = r > 2 ? 2 + (rand(i, 53) > 0.5 ? 1 : 0) : 0;
      const mid = (crownBase + crownHeight / 2) * ex;
      for (let k = 0; k < count; k++) {
        const ang = (rand(i, 61 + k) + k / count) * Math.PI * 2;
        const off = r * (0.35 + rand(i, 71 + k) * 0.2);
        const size = 0.55 + rand(i, 81 + k) * 0.2;
        const dz = (rand(i, 91 + k) - 0.45) * crownHeight * 0.45 * ex;
        const tint = 0.9 + rand(i, 101 + k) * 0.2;
        lobes.push({
          pos,
          yaw,
          color: color.map((c) => Math.round(Math.min(255, c * tint))),
          translation: [Math.cos(ang) * off, Math.sin(ang) * off, mid + dz],
          scale: [r * size, r * size, (crownHeight / 2) * size * ex],
        });
      }
    }
    crowns[i] = conifer
      ? { pos, conifer, color, yaw, translation: [0, 0, crownBase * ex], scale: [r, r, crownHeight * ex] }
      : {
          pos,
          conifer,
          color,
          yaw,
          translation: [0, 0, (crownBase + crownHeight / 2) * ex],
          scale: [r * squash, r * (2 - squash), (crownHeight / 2) * ex],
        };
  }
  return {
    trunks,
    broadleaf: crowns.filter((c) => !c.conifer).concat(lobes),
    conifers: crowns.filter((c) => c.conifer),
  };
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

function buildLayers(d, visible) {
  const { SimpleMeshLayer } = deck;
  const common = {
    visible,
    getPosition: (o) => o.pos,
    getOrientation: (o) => [0, o.yaw, 0],
    getScale: (o) => o.scale,
    material: { ambient: 0.45, diffuse: 0.65, shininess: 8, specularColor: [30, 40, 30] },
  };
  return [
    new SimpleMeshLayer({
      ...common,
      id: 'trees-trunks',
      data: d.trunks,
      mesh: frustum(1, 0.7, 6, false),
      getColor: TRUNK_COLOR,
    }),
    new SimpleMeshLayer({
      ...common,
      id: 'trees-broadleaf',
      data: d.broadleaf,
      mesh: sphere(),
      getColor: (o) => o.color,
      getTranslation: (o) => o.translation,
    }),
    new SimpleMeshLayer({
      ...common,
      id: 'trees-conifers',
      data: d.conifers,
      mesh: frustum(1, 0, 10, true),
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
export function initTrees(map, { url = 'data/trees.json', exaggeration = 1, isVisible = () => true } = {}) {
  if (typeof deck === 'undefined' || !deck.MapLibreOverlay) {
    console.info('Trees unavailable: deck.gl not loaded');
    return;
  }
  const overlay = new deck.MapLibreOverlay({ interleaved: true, layers: [] });
  let data = null;
  let loading = false;
  let shown = false;
  let culledAt = null;

  function update() {
    const want = Boolean(isVisible());
    if (want && !data && !loading) {
      loading = true;
      fetch(url)
        .then((r) => {
          if (!r.ok) throw new Error(`${r.status} ${url}`);
          return r.json();
        })
        .then((raw) => {
          data = prepare(raw, exaggeration);
          shown = !want; // force a refresh below
          update();
        })
        .catch((err) => console.info('Trees unavailable:', err.message));
      return;
    }
    if (!data) return;
    const center = map.getCenter();
    const moved = !culledAt || metresBetween(center, culledAt) > RECULL_DISTANCE;
    if (want === shown && !(want && moved)) return;
    shown = want;
    if (want && moved) culledAt = center;
    const empty = { trunks: [], broadleaf: [], conifers: [] };
    overlay.setProps({ layers: buildLayers(want ? nearby(data, culledAt) : empty, want) });
  }

  map.addControl(overlay);
  map.on('render', update);
  update();
  return { overlay, refresh: update };
}
