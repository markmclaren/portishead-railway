// Portishead Station & Road Layout Interactive Map
// Vanilla ES Module using MapLibre GL JS + OpenFreeMap (zero React)

import { initTrees } from './trees.js';
import { buildBridgeMeshes, createBridgesLayer } from './bridges.js';

const HAS_DECK_3D = typeof deck !== 'undefined' && Boolean(deck.SimpleMeshLayer && deck.MapLibreOverlay);

// Browsers without <input type="checkbox" switch> support show an ordinary checkbox.

const LANDMARK_EXCLUSIONS = {
  templeMeads: {
    type: 'Polygon',
    coordinates: [[
      [-2.58396, 51.44742], [-2.57898, 51.44742],
      [-2.57898, 51.45068], [-2.58396, 51.45068],
      [-2.58396, 51.44742],
    ]],
  },
  ashtonGate: {
    type: 'Polygon',
    coordinates: [[
      [-2.62209, 51.43884], [-2.61873, 51.43884],
      [-2.61873, 51.44122], [-2.62209, 51.44122],
      [-2.62209, 51.43884],
    ]],
  },
};

const OPENFREEMAP_STYLES = {
  positron: 'https://tiles.openfreemap.org/styles/positron',
  satellite: {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      'esri-imagery': {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community',
      },
      openmaptiles: {
        type: 'vector',
        url: 'https://tiles.openfreemap.org/planet',
        attribution: '&copy; OpenFreeMap &copy; OpenStreetMap contributors',
      },
    },
    layers: [
      {
        id: 'esri-imagery-layer',
        type: 'raster',
        source: 'esri-imagery',
        minzoom: 0,
        maxzoom: 22,
        paint: {
          'raster-contrast': 0.06,
          'raster-saturation': 0.08,
        },
      },
      {
        id: 'satellite-buildings-3d',
        type: 'fill-extrusion',
        source: 'openmaptiles',
        'source-layer': 'building',
        minzoom: 13.5,
        layout: {
          visibility: 'none',
        },
        filter: [
          'all',
          ['!', ['has', 'hide_3d']],
          ['!', ['within', LANDMARK_EXCLUSIONS.templeMeads]],
          ['!', ['within', LANDMARK_EXCLUSIONS.ashtonGate]],
        ],
        paint: {
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6],
          'fill-extrusion-color': [
            'interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6],
            4, '#d8d1c5',
            9, '#cfc7b9',
            16, '#c4bdb1',
            28, '#b8bcc2',
          ],
          'fill-extrusion-opacity': 0.92,
          'fill-extrusion-vertical-gradient': true,
        },
      },
      {
        id: 'satellite-place-labels',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        minzoom: 11.5,
        filter: ['in', ['get', 'class'], ['literal', ['town', 'village', 'suburb', 'neighbourhood']]],
        layout: {
          'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
          'text-font': ['Noto Sans Bold'],
          'text-size': ['match', ['get', 'class'], 'town', 13, 'suburb', 12, 11],
          'text-max-width': 9,
        },
        paint: {
          'text-color': '#ffffff',
          'text-halo-color': 'rgba(15, 23, 42, 0.82)',
          'text-halo-width': 1.8,
        },
      },
    ],
  },
};

const TOUR_VIEWS = {
  overview: {
    center: [-2.7592, 51.4841],
    zoom: 15.55,
    pitch: 0,
    bearing: 0,
    status: 'Full corridor: Waitrose, Lidl & Sainsbury\'s through Portishead Station to Trinity Bridge',
  },
  roundabout: {
    center: [-2.7575, 51.48425],
    zoom: 17.6,
    pitch: 15,
    bearing: 0,
    featureName: 'New Harbour Road / Quays Avenue Roundabout',
    status: 'Relocated roundabout (~70m west) & straightened Phoenix Way alignment',
  },
  station: {
    center: [-2.7568, 51.4838],
    zoom: 17.7,
    pitch: 22,
    bearing: 0,
    featureName: 'Portishead Station',
    status: 'New Portishead station, platform, forecourt & Car Park A on old roundabout site',
  },
  quays: {
    center: [-2.75775, 51.4836],
    zoom: 17.8,
    pitch: 10,
    bearing: 0,
    featureName: 'Quays Avenue (New Alignment)',
    status: 'Realigned Quays Ave with parallel crossing and MetroBus-standard bus interchange',
  },
  boulevard: {
    center: [-2.7600, 51.48445],
    zoom: 17.1,
    pitch: 10,
    bearing: 0,
    featureName: 'New Pedestrian & Cycle Boulevard',
    status: 'Car Park B along historic trackbed + tree-lined pedestrian/cycle boulevard to Waitrose',
  },
  south: {
    center: [-2.7586, 51.48255],
    zoom: 17.2,
    pitch: 0,
    bearing: 0,
    featureName: 'Quays Avenue (Carriageway Narrowing & Footpath Widening)',
    status: 'Quays Ave south: 3.3m running lanes, 2m footpath, Galingale Way tie-in',
  },
  line: {
    bounds: [[-2.7600, 51.4280], [-2.5770, 51.4890]],
    status: 'The whole line: Portishead to Bristol Temple Meads (about 11 miles)',
  },
  pill: {
    center: [-2.6881, 51.4819],
    zoom: 16.9,
    pitch: 0,
    bearing: 0,
    featureName: 'Pill Station (new)',
    status: 'New Pill station: platform, ramp, forecourt and car park (approximate)',
  },
  trinity: {
    center: [-2.7544, 51.48305],
    zoom: 17.7,
    pitch: 15,
    bearing: 0,
    featureName: 'Trinity Primary School Footbridge',
    status: 'Accessible ramped footbridge over railway linking Peartree Field & Tansy Lane',
  },
};

const LAYER_GROUPS = {
  new_roads: [
    'new-road-casing',
    'new-road-fill',
    'new-road-centerline',
    'new-road-labels',
  ],
  old_roads: [
    'old-road-casing',
    'old-road-fill',
  ],
  station: [
    'railway-bed',
    'railway-ties',
    'station-forecourt-fill',
    'station-forecourt-outline',
    'station-platform-fill',
    'station-platform-outline',
    'station-building-fill',
    'station-building-outline',
    'poi-station',
  ],
  parking: [
    'parking-fill',
    'parking-outline',
    'parking-labels',
  ],
  active_travel: [
    'boulevard-casing',
    'boulevard-line',
    'footbridge-casing',
    'footbridge-line',
    'cycle-parking-fill',
    'crossings-bg',
    'crossings-stripes',
    'poi-active',
  ],
  landscaping: [
    'landscaping-fill',
    'landscaping-outline',
    'ecology-acoustic',
    'ecology-reptile',
  ],
  shops: [
    'poi-shops',
  ],
  construction: [
    'construction-utilities',
    'poi-construction',
  ],
  route: [
    'route-casing',
    'route-line',
    'route-tunnel',
    'route-bridge',
    'pill-car-park-fill',
    'pill-car-park-outline',
    'pill-forecourt-fill',
    'pill-forecourt-outline',
    'pill-platform-fill',
    'pill-ramp',
    'route-poi',
    'route-poi-minor',
  ],
  models: [
    'ride-landmarks',
    'ride-decks',
  ],
};

const CATEGORY_LABELS = {
  new_road: 'New Road Alignment',
  new_road_detail: 'Highway Detail',
  old_road: 'Removed Road Layout',
  station: 'Station Infrastructure',
  railway: 'Railway Line',
  parking: 'Station Car Park',
  active_travel: 'Walking & Cycling',
  landscaping: 'Landscaping & SUDS',
  ecology_infra: 'Ecology & Noise Mitigation',
  crossings: 'Pedestrian & Cycle Crossing',
  construction: 'Construction Works',
  shop: 'Local Shop / Landmark',
  route: 'The Line to Bristol',
  route_tunnel: 'Tunnel',
  route_bridge: 'Viaduct',
  route_poi: 'Along the Line',
  pill: 'Pill Station',
  poi: 'Key Feature',
};

const state = {
  styleKey: 'positron',
  styleGeneration: 0,
  mode: 'compare',
  tilted: false,
  terrain: false,
  lidar: true,
  geojson: null,
  layerVisibility: {
    new_roads: true,
    old_roads: true,
    station: true,
    parking: true,
    active_travel: true,
    landscaping: true,
    shops: true,
    construction: false,
    route: true,
    models: true,
  },
  route: null,
};

// ==========================================================================
// Crisp Canvas-Rendered SVG Map Icons (2x HiDPI)
// ==========================================================================
function loadSvgIcon(map, name, svgMarkup, size = 48) {
  return new Promise((resolve) => {
    if (map.hasImage(name)) {
      resolve();
      return;
    }
    const img = new Image(size, size);
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, size, size);
      URL.revokeObjectURL(url);
      if (!map.hasImage(name)) {
        map.addImage(name, ctx.getImageData(0, 0, size, size), { pixelRatio: 2 });
      }
      resolve();
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve();
    };
    img.src = url;
  });
}

async function registerMapIcons(map) {
  const icons = {
    'icon-station': `
      <svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 56 56">
        <circle cx="28" cy="28" r="24" fill="#c8102e" stroke="#ffffff" stroke-width="4"/>
        <path d="M12 22h32M12 34h32M21 15l12 7-12 12 12 7" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`,
    'icon-bus': `
      <svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44">
        <circle cx="22" cy="22" r="19" fill="#312e81" stroke="#ffffff" stroke-width="3.5"/>
        <rect x="13" y="12" width="18" height="17" rx="3.5" fill="none" stroke="#ffffff" stroke-width="2.4"/>
        <path d="M13 21h18M16 25.5h2M26 25.5h2M16 29v3M28 29v3" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/>
      </svg>`,
    'icon-bus-removed': `
      <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="16" fill="#64748b" stroke="#ffffff" stroke-width="3"/>
        <path d="M13 13l14 14M27 13L13 27" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
      </svg>`,
    'icon-crossing': `
      <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="16" fill="#0f766e" stroke="#ffffff" stroke-width="3"/>
        <rect x="11" y="13" width="18" height="3.2" rx="1" fill="#ffffff"/>
        <rect x="11" y="18.4" width="18" height="3.2" rx="1" fill="#ffffff"/>
        <rect x="11" y="23.8" width="18" height="3.2" rx="1" fill="#ffffff"/>
      </svg>`,
    'icon-taxi': `
      <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="16" fill="#b45309" stroke="#ffffff" stroke-width="3"/>
        <text x="20" y="25" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" font-weight="800" fill="#ffffff">T</text>
      </svg>`,
    'icon-bridge': `
      <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="16" fill="#0d9488" stroke="#ffffff" stroke-width="3"/>
        <path d="M10 24c3-6 17-6 20 0M10 18h20" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round"/>
      </svg>`,
    'icon-station-small': `
      <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="15" fill="#475569" stroke="#ffffff" stroke-width="3.5"/>
        <path d="M10 16h20M10 24h20M16 11l8 5-8 8 8 5" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`,
    'icon-junction': `
      <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
        <circle cx="16" cy="16" r="9" fill="#ffffff" stroke="#0f172a" stroke-width="4"/>
      </svg>`,
    'icon-works': `
      <svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44">
        <polygon points="22,6 39,35 5,35" fill="#f59e0b" stroke="#78350f" stroke-width="3" stroke-linejoin="round"/>
        <path d="M22 17v8M22 29.5v1" stroke="#78350f" stroke-width="3" stroke-linecap="round"/>
      </svg>`,
    'icon-supermarket': `
      <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="16" fill="#be185d" stroke="#ffffff" stroke-width="3"/>
        <path d="M11 14h3l2 10h10l2-7H15" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="17.5" cy="27.5" r="1.6" fill="#ffffff"/>
        <circle cx="24.5" cy="27.5" r="1.6" fill="#ffffff"/>
      </svg>`,
    'icon-shop': `
      <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="16" fill="#db2777" stroke="#ffffff" stroke-width="3"/>
        <path d="M13 17h14l-1.2 11H14.2L13 17zm3.5 0v-2a3.5 3.5 0 0 1 7 0v2" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`,
    'icon-food': `
      <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="16" fill="#c2410c" stroke="#ffffff" stroke-width="3"/>
        <path d="M15 12v7a2.5 2.5 0 0 0 2.5 2.5V28m-2.5-16v5m5-5v5m-2.5-5v5M25 12v16m0-16c2 2 2 6 0 8" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`,
    'icon-health': `
      <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="16" fill="#0284c7" stroke="#ffffff" stroke-width="3"/>
        <path d="M20 13v14M13 20h14" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round"/>
      </svg>`,
    'icon-school': `
      <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="16" fill="#4338ca" stroke="#ffffff" stroke-width="3"/>
        <path d="M10 18l10-5 10 5-10 5-10-5zm4 2.5v5.5c2 1.8 10 1.8 12 0v-5.5" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`,
  };

  await Promise.all(
    Object.entries(icons).map(([id, svg]) => loadSvgIcon(map, id, svg, id === 'icon-station' ? 56 : id === 'icon-junction' ? 32 : 44))
  );
}

// ==========================================================================
// Map Initialization
// ==========================================================================
const map = new maplibregl.Map({
  container: 'map',
  style: OPENFREEMAP_STYLES[state.styleKey],
  center: TOUR_VIEWS.overview.center,
  zoom: TOUR_VIEWS.overview.zoom,
  minZoom: 9,
  maxZoom: 21,
  maxPitch: 85,
  attributionControl: true,
});

map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
map.addControl(new maplibregl.ScaleControl({ maxWidth: 120, unit: 'metric' }), 'bottom-right');

const popup = new maplibregl.Popup({
  closeButton: true,
  closeOnClick: true,
  offset: 12,
});

// ==========================================================================
// Add All GeoJSON Layers to MapLibre
// ==========================================================================
async function addCustomLayers(generation = state.styleGeneration) {
  if (!state.geojson) return;
  await registerMapIcons(map);
  if (generation !== state.styleGeneration) return;

  if (!map.getSource('portishead')) {
    map.addSource('portishead', {
      type: 'geojson',
      data: state.geojson,
    });
  }

  if (state.route && !map.getSource('route')) {
    map.addSource('route', { type: 'geojson', data: state.route });
  }

  // Guard against duplicate layer insertion if already mounted on this style
  if (map.getLayer('landscaping-fill')) {
    syncLayerVisibility();
    syncModeOpacities();
    return;
  }

  // 0. The line to Bristol Temple Meads and Pill station (beneath the detailed Portishead layers)
  if (map.getSource('route')) addRouteLayers();

  // 1. Landscaping, SUDS & Newt Habitat (bottom-most custom layer)
  map.addLayer({
    id: 'landscaping-fill',
    type: 'fill',
    source: 'portishead',
    filter: ['==', ['get', 'category'], 'landscaping'],
    paint: {
      'fill-color': [
        'match', ['get', 'subtype'],
        'suds', '#22c55e',
        'roundabout_island', '#4ade80',
        '#86efac',
      ],
      'fill-opacity': [
        'match', ['get', 'subtype'],
        'roundabout_island', 0.9,
        0.38,
      ],
    },
  });

  map.addLayer({
    id: 'landscaping-outline',
    type: 'line',
    source: 'portishead',
    filter: ['==', ['get', 'category'], 'landscaping'],
    paint: {
      'line-color': '#15803d',
      'line-width': 1.5,
      'line-opacity': 0.75,
    },
  });

  // 2. Station Car Parks A & B
  map.addLayer({
    id: 'parking-fill',
    type: 'fill',
    source: 'portishead',
    filter: ['==', ['get', 'category'], 'parking'],
    paint: {
      'fill-color': [
        'match', ['get', 'subtype'],
        'car_park_a', '#8b7bb8',
        '#9f92c6',
      ],
      'fill-opacity': 0.65,
    },
  });

  map.addLayer({
    id: 'parking-outline',
    type: 'line',
    source: 'portishead',
    filter: ['==', ['get', 'category'], 'parking'],
    paint: {
      'line-color': '#5b4c88',
      'line-width': 1.8,
    },
  });

  // 3. Old / Removed Road Layout (Blue, matched to OpenFreeMap tertiary road width)
  map.addLayer({
    id: 'old-road-casing',
    type: 'line',
    source: 'portishead',
    filter: ['==', ['get', 'category'], 'old_road'],
    layout: {
      'line-cap': 'round',
      'line-join': 'round',
    },
    paint: {
      'line-color': '#1d4ed8',
      'line-width': ['interpolate', ['exponential', 1.2], ['zoom'], 8, 1.6, 20, 17],
      'line-opacity': 0.8,
    },
  });

  map.addLayer({
    id: 'old-road-fill',
    type: 'line',
    source: 'portishead',
    filter: ['==', ['get', 'category'], 'old_road'],
    layout: {
      'line-cap': 'round',
      'line-join': 'round',
    },
    paint: {
      'line-color': '#60a5fa',
      'line-width': ['interpolate', ['exponential', 1.2], ['zoom'], 6.5, 0, 8, 0.6, 20, 13],
      'line-dasharray': [2.5, 1.5],
      'line-opacity': 0.85,
    },
  });

  // 4. New Road Alignment (Orange, matched directly to OpenFreeMap tertiary & minor road widths)
  map.addLayer({
    id: 'new-road-casing',
    type: 'line',
    source: 'portishead',
    filter: ['==', ['get', 'category'], 'new_road'],
    layout: {
      'line-cap': 'round',
      'line-join': 'round',
    },
    paint: {
      'line-color': '#9a3412',
      'line-width': [
        'interpolate', ['exponential', 1.2], ['zoom'],
        13, ['case', ['==', ['get', 'road_class'], 'minor'], 1.5, 3.2],
        15, ['case', ['==', ['get', 'road_class'], 'minor'], 4.5, 5.8],
        17, ['case', ['==', ['get', 'road_class'], 'minor'], 7.5, 9.5],
        20, ['case', ['==', ['get', 'road_class'], 'minor'], 15, 17],
      ],
    },
  });

  map.addLayer({
    id: 'new-road-fill',
    type: 'line',
    source: 'portishead',
    filter: ['==', ['get', 'category'], 'new_road'],
    layout: {
      'line-cap': 'round',
      'line-join': 'round',
    },
    paint: {
      'line-color': [
        'match', ['get', 'subtype'],
        'quays_avenue_upgrade', '#f59e0b',
        '#ea6d1f',
      ],
      'line-width': [
        'interpolate', ['exponential', 1.2], ['zoom'],
        13, ['case', ['==', ['get', 'road_class'], 'minor'], 0.8, 2.0],
        15, ['case', ['==', ['get', 'road_class'], 'minor'], 3.0, 4.2],
        17, ['case', ['==', ['get', 'road_class'], 'minor'], 5.5, 7.2],
        20, ['case', ['==', ['get', 'road_class'], 'minor'], 11.5, 13],
      ],
    },
  });

  map.addLayer({
    id: 'new-road-centerline',
    type: 'line',
    source: 'portishead',
    filter: ['all',
      ['==', ['get', 'category'], 'new_road'],
      ['==', ['get', 'road_class'], 'tertiary'],
    ],
    minzoom: 16.2,
    paint: {
      'line-color': '#ffffff',
      'line-width': ['interpolate', ['linear'], ['zoom'], 16.2, 0.8, 19, 1.6],
      'line-dasharray': [3, 3],
      'line-opacity': 0.85,
    },
  });

  // 5. Station Forecourt, Railway Track, Platform & Canopy/Building
  map.addLayer({
    id: 'station-forecourt-fill',
    type: 'fill',
    source: 'portishead',
    filter: ['all', ['==', ['get', 'category'], 'station'], ['==', ['get', 'subtype'], 'forecourt']],
    paint: {
      'fill-color': '#f5d08a',
      'fill-opacity': 0.85,
    },
  });

  map.addLayer({
    id: 'station-forecourt-outline',
    type: 'line',
    source: 'portishead',
    filter: ['all', ['==', ['get', 'category'], 'station'], ['==', ['get', 'subtype'], 'forecourt']],
    paint: {
      'line-color': '#b45309',
      'line-width': 1.6,
    },
  });

  map.addLayer({
    id: 'railway-bed',
    type: 'line',
    source: 'portishead',
    filter: ['==', ['get', 'category'], 'railway'],
    paint: {
      'line-color': '#0f172a',
      'line-width': ['interpolate', ['linear'], ['zoom'], 14, 3, 18, 7],
    },
  });

  map.addLayer({
    id: 'railway-ties',
    type: 'line',
    source: 'portishead',
    filter: ['==', ['get', 'category'], 'railway'],
    paint: {
      'line-color': '#f8fafc',
      'line-width': ['interpolate', ['linear'], ['zoom'], 14, 1.4, 18, 3.6],
      'line-dasharray': [1, 2.2],
    },
  });

  map.addLayer({
    id: 'station-platform-fill',
    type: 'fill',
    source: 'portishead',
    filter: ['all', ['==', ['get', 'category'], 'station'], ['==', ['get', 'subtype'], 'platform']],
    paint: {
      'fill-color': '#334155',
      'fill-opacity': 0.95,
    },
  });

  map.addLayer({
    id: 'station-platform-outline',
    type: 'line',
    source: 'portishead',
    filter: ['all', ['==', ['get', 'category'], 'station'], ['==', ['get', 'subtype'], 'platform']],
    paint: {
      'line-color': '#f59e0b',
      'line-width': 2,
    },
  });

  map.addLayer({
    id: 'station-building-fill',
    type: 'fill',
    source: 'portishead',
    filter: ['all', ['==', ['get', 'category'], 'station'], ['==', ['get', 'subtype'], 'building']],
    paint: {
      'fill-color': '#0f172a',
      'fill-opacity': 0.95,
    },
  });

  map.addLayer({
    id: 'station-building-outline',
    type: 'line',
    source: 'portishead',
    filter: ['all', ['==', ['get', 'category'], 'station'], ['==', ['get', 'subtype'], 'building']],
    paint: {
      'line-color': '#fbbf24',
      'line-width': 2.4,
    },
  });

  // 6. Active Travel: Boulevard, Cycleways, Crossings & Trinity Footbridge
  map.addLayer({
    id: 'cycle-parking-fill',
    type: 'fill',
    source: 'portishead',
    filter: ['all', ['==', ['get', 'category'], 'active_travel'], ['==', ['get', 'subtype'], 'cycle_parking']],
    paint: {
      'fill-color': '#0d9488',
      'fill-opacity': 0.85,
      'fill-outline-color': '#ffffff',
    },
  });

  map.addLayer({
    id: 'boulevard-casing',
    type: 'line',
    source: 'portishead',
    filter: ['all',
      ['==', ['get', 'category'], 'active_travel'],
      ['in', ['get', 'subtype'], ['literal', ['boulevard', 'cycleway', 'footway']]],
    ],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': '#ffffff',
      'line-width': ['interpolate', ['linear'], ['zoom'], 15, 4.5, 18, 9],
      'line-opacity': 0.9,
    },
  });

  map.addLayer({
    id: 'boulevard-line',
    type: 'line',
    source: 'portishead',
    filter: ['all',
      ['==', ['get', 'category'], 'active_travel'],
      ['in', ['get', 'subtype'], ['literal', ['boulevard', 'cycleway', 'footway']]],
    ],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': [
        'match', ['get', 'subtype'],
        'boulevard', '#0d9488',
        'cycleway', '#14b8a6',
        '#0f766e',
      ],
      'line-width': ['interpolate', ['linear'], ['zoom'], 15, 2.5, 18, 5.5],
      'line-dasharray': [2.2, 1.4],
    },
  });

  map.addLayer({
    id: 'footbridge-casing',
    type: 'line',
    source: 'portishead',
    filter: ['all',
      ['==', ['get', 'category'], 'active_travel'],
      ['in', ['get', 'subtype'], ['literal', ['footbridge', 'footbridge_ramp']]],
    ],
    layout: { 'line-cap': 'square' },
    paint: {
      'line-color': '#0f172a',
      'line-width': ['interpolate', ['linear'], ['zoom'], 15, 5, 18, 10],
    },
  });

  map.addLayer({
    id: 'footbridge-line',
    type: 'line',
    source: 'portishead',
    filter: ['all',
      ['==', ['get', 'category'], 'active_travel'],
      ['in', ['get', 'subtype'], ['literal', ['footbridge', 'footbridge_ramp']]],
    ],
    layout: { 'line-cap': 'square' },
    paint: {
      'line-color': '#2dd4bf',
      'line-width': ['interpolate', ['linear'], ['zoom'], 15, 3, 18, 6.5],
    },
  });

  // Zebra / Controlled Parallel Crossings
  map.addLayer({
    id: 'crossings-bg',
    type: 'line',
    source: 'portishead',
    filter: ['==', ['get', 'category'], 'crossings'],
    paint: {
      'line-color': '#1e293b',
      'line-width': ['interpolate', ['linear'], ['zoom'], 15, 3.5, 18, 7],
    },
  });

  map.addLayer({
    id: 'crossings-stripes',
    type: 'line',
    source: 'portishead',
    filter: ['==', ['get', 'category'], 'crossings'],
    paint: {
      'line-color': '#ffffff',
      'line-width': ['interpolate', ['linear'], ['zoom'], 15, 2.5, 18, 5.2],
      'line-dasharray': [0.8, 0.8],
    },
  });

  // 7. Ecology & Noise Mitigation (Acoustic Barrier & Reptile Tunnel)
  map.addLayer({
    id: 'ecology-acoustic',
    type: 'line',
    source: 'portishead',
    filter: ['all', ['==', ['get', 'category'], 'ecology_infra'], ['==', ['get', 'subtype'], 'acoustic_barrier']],
    paint: {
      'line-color': '#dc2626',
      'line-width': ['interpolate', ['linear'], ['zoom'], 15, 2, 18, 3.5],
      'line-dasharray': [2, 1.5],
    },
  });

  map.addLayer({
    id: 'ecology-reptile',
    type: 'line',
    source: 'portishead',
    filter: ['all', ['==', ['get', 'category'], 'ecology_infra'], ['==', ['get', 'subtype'], 'reptile_tunnel']],
    paint: {
      'line-color': '#16a34a',
      'line-width': 4,
      'line-dasharray': [1, 1],
    },
  });

  // 8. Construction Phase Layer (Utilities Diversions)
  map.addLayer({
    id: 'construction-utilities',
    type: 'line',
    source: 'portishead',
    filter: ['==', ['get', 'category'], 'construction'],
    layout: { 'line-cap': 'round' },
    paint: {
      'line-color': '#d97706',
      'line-width': 4.5,
      'line-dasharray': [2, 2],
    },
  });

  // 9. Labels & Crisp Custom POI Icons
  map.addLayer({
    id: 'new-road-labels',
    type: 'symbol',
    source: 'portishead',
    filter: ['all',
      ['==', ['get', 'category'], 'new_road'],
      ['==', ['get', 'road_class'], 'tertiary'],
      ['!=', ['get', 'subtype'], 'roundabout'],
    ],
    layout: {
      'symbol-placement': 'line',
      'text-field': ['get', 'name'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 15, 10.5, 18, 12.5],
      'text-font': ['Noto Sans Bold'],
      'text-max-angle': 30,
      'symbol-spacing': 260,
    },
    paint: {
      'text-color': '#ffffff',
      'text-halo-color': '#7c2d12',
      'text-halo-width': 2,
    },
  });

  map.addLayer({
    id: 'parking-labels',
    type: 'symbol',
    source: 'portishead',
    filter: ['==', ['get', 'category'], 'parking'],
    layout: {
      'text-field': [
        'match', ['get', 'subtype'],
        'car_park_a', 'Station Car Park A\n(Forecourt & Drop-off)',
        'Station Car Park B\n(Trackbed Corridor)',
      ],
      'text-size': ['interpolate', ['linear'], ['zoom'], 15, 10, 17.5, 12.5],
      'text-font': ['Noto Sans Bold'],
      'text-justify': 'center',
    },
    paint: {
      'text-color': '#2e1065',
      'text-halo-color': '#ffffff',
      'text-halo-width': 2,
    },
  });

  map.addLayer({
    id: 'poi-station',
    type: 'symbol',
    source: 'portishead',
    filter: ['all', ['==', ['get', 'category'], 'poi'], ['==', ['get', 'subtype'], 'station_pin']],
    layout: {
      'icon-image': 'icon-station',
      'icon-size': 0.95,
      'icon-allow-overlap': true,
      'text-field': 'Portishead Station',
      'text-font': ['Noto Sans Bold'],
      'text-size': 13,
      'text-offset': [0, 1.75],
      'text-anchor': 'top',
      'text-allow-overlap': true,
    },
    paint: {
      'text-color': '#0f172a',
      'text-halo-color': '#ffffff',
      'text-halo-width': 2.2,
    },
  });

  map.addLayer({
    id: 'poi-active',
    type: 'symbol',
    source: 'portishead',
    filter: ['all',
      ['==', ['get', 'category'], 'poi'],
      ['in', ['get', 'subtype'], ['literal', ['bus_stop', 'bus_stop_removed', 'crossing', 'taxi', 'bridge']]],
    ],
    minzoom: 15.6,
    layout: {
      'icon-image': [
        'match', ['get', 'subtype'],
        'bus_stop', 'icon-bus',
        'bus_stop_removed', 'icon-bus-removed',
        'crossing', 'icon-crossing',
        'taxi', 'icon-taxi',
        'bridge', 'icon-bridge',
        'icon-crossing',
      ],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 15.6, 0.58, 18, 0.85],
      'icon-allow-overlap': true,
      'text-field': [
        'step', ['zoom'], '',
        17.1, ['get', 'name'],
      ],
      'text-font': ['Noto Sans Regular'],
      'text-size': 10.5,
      'text-offset': [0, 1.4],
      'text-anchor': 'top',
      'text-max-width': 12,
    },
    paint: {
      'text-color': '#0f172a',
      'text-halo-color': '#ffffff',
      'text-halo-width': 1.8,
    },
  });

  map.addLayer({
    id: 'poi-shops',
    type: 'symbol',
    source: 'portishead',
    filter: ['==', ['get', 'category'], 'shop'],
    minzoom: 14.3,
    layout: {
      'icon-image': [
        'match', ['get', 'subtype'],
        'supermarket', 'icon-supermarket',
        'food', 'icon-food',
        'health', 'icon-health',
        'school', 'icon-school',
        'icon-shop',
      ],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 14.5, 0.55, 17.5, 0.82],
      'icon-allow-overlap': true,
      'text-field': ['get', 'name'],
      'text-font': ['Noto Sans Bold'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 14.5, 10, 17.5, 12],
      'text-offset': [0, 1.35],
      'text-anchor': 'top',
      'text-max-width': 11,
      'text-optional': false,
    },
    paint: {
      'text-color': [
        'match', ['get', 'subtype'],
        'health', '#0369a1',
        'school', '#3730a3',
        'food', '#9a3412',
        '#831843',
      ],
      'text-halo-color': '#ffffff',
      'text-halo-width': 2.2,
    },
  });

  map.addLayer({
    id: 'poi-construction',
    type: 'symbol',
    source: 'portishead',
    filter: ['all', ['==', ['get', 'category'], 'poi'], ['==', ['get', 'subtype'], 'construction']],
    layout: {
      'icon-image': 'icon-works',
      'icon-size': 0.9,
      'icon-allow-overlap': true,
      'text-field': 'Temporary Traffic Lights &\nUtilities Diversions',
      'text-font': ['Noto Sans Bold'],
      'text-size': 11.5,
      'text-offset': [0, 1.5],
      'text-anchor': 'top',
    },
    paint: {
      'text-color': '#78350f',
      'text-halo-color': '#fef3c7',
      'text-halo-width': 2,
    },
  });

  syncLayerVisibility();
  syncModeOpacities();
  bindFeatureInteractions();
}

// ==========================================================================
// Route to Bristol Temple Meads & Pill Station
// ==========================================================================
const ROUTE_COLORS = ['match', ['get', 'subtype'],
  'new_track', '#c8102e',
  'upgraded', '#7c3aed',
  'main_line', '#64748b',
  '#64748b',
];

function addRouteLayers() {
  const isLine = ['==', ['get', 'category'], 'route'];

  map.addLayer({
    id: 'route-casing',
    type: 'line',
    source: 'route',
    filter: isLine,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': '#ffffff',
      'line-width': ['interpolate', ['linear'], ['zoom'], 10, 4, 14, 8, 18, 14],
      'line-opacity': 0.9,
    },
  });

  map.addLayer({
    id: 'route-line',
    type: 'line',
    source: 'route',
    filter: isLine,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': ROUTE_COLORS,
      'line-width': ['interpolate', ['linear'], ['zoom'], 10, 2.2, 14, 4.5, 18, 8],
    },
  });

  map.addLayer({
    id: 'route-tunnel',
    type: 'line',
    source: 'route',
    filter: ['==', ['get', 'category'], 'route_tunnel'],
    paint: {
      'line-color': '#ffffff',
      'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1.2, 14, 2.5, 18, 4.5],
      'line-dasharray': [1.2, 1.2],
    },
  });

  map.addLayer({
    id: 'route-bridge',
    type: 'line',
    source: 'route',
    filter: ['==', ['get', 'category'], 'route_bridge'],
    layout: { 'line-cap': 'butt' },
    paint: {
      'line-color': '#0f172a',
      'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1, 14, 2, 18, 3],
      'line-gap-width': ['interpolate', ['linear'], ['zoom'], 10, 2.2, 14, 4.5, 18, 8],
    },
  });

  // Pill car park: position is approximate, so a dashed outline
  map.addLayer({
    id: 'pill-car-park-fill',
    type: 'fill',
    source: 'route',
    minzoom: 14.5,
    filter: ['all', ['==', ['get', 'category'], 'pill'], ['==', ['get', 'subtype'], 'car_park']],
    paint: { 'fill-color': '#9f92c6', 'fill-opacity': 0.55 },
  });

  map.addLayer({
    id: 'pill-car-park-outline',
    type: 'line',
    source: 'route',
    minzoom: 14.5,
    filter: ['all', ['==', ['get', 'category'], 'pill'], ['==', ['get', 'subtype'], 'car_park']],
    paint: { 'line-color': '#5b4c88', 'line-width': 1.6, 'line-dasharray': [3, 2] },
  });

  map.addLayer({
    id: 'pill-forecourt-fill',
    type: 'fill',
    source: 'route',
    minzoom: 14.5,
    filter: ['all', ['==', ['get', 'category'], 'pill'], ['==', ['get', 'subtype'], 'forecourt']],
    paint: { 'fill-color': '#f5d08a', 'fill-opacity': 0.85 },
  });

  map.addLayer({
    id: 'pill-forecourt-outline',
    type: 'line',
    source: 'route',
    minzoom: 14.5,
    filter: ['all', ['==', ['get', 'category'], 'pill'], ['==', ['get', 'subtype'], 'forecourt']],
    paint: { 'line-color': '#b45309', 'line-width': 1.5 },
  });

  map.addLayer({
    id: 'pill-platform-fill',
    type: 'fill',
    source: 'route',
    minzoom: 14.5,
    filter: ['all', ['==', ['get', 'category'], 'pill'], ['==', ['get', 'subtype'], 'platform']],
    paint: { 'fill-color': '#334155', 'fill-outline-color': '#f59e0b' },
  });

  map.addLayer({
    id: 'pill-ramp',
    type: 'line',
    source: 'route',
    minzoom: 14.5,
    filter: ['all', ['==', ['get', 'category'], 'pill'], ['==', ['get', 'subtype'], 'ramp']],
    layout: { 'line-cap': 'round' },
    paint: {
      'line-color': '#0d9488',
      'line-width': ['interpolate', ['linear'], ['zoom'], 15, 2.5, 18, 5.5],
      'line-dasharray': [2.2, 1.4],
    },
  });

  // Stations along the line
  map.addLayer({
    id: 'route-poi',
    type: 'symbol',
    source: 'route',
    filter: ['all', ['==', ['get', 'category'], 'route_poi'],
      ['in', ['get', 'subtype'], ['literal', ['station_new', 'station_existing', 'station_terminus']]]],
    layout: {
      'icon-image': ['match', ['get', 'subtype'], 'station_existing', 'icon-station-small', 'icon-station'],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 10, ['match', ['get', 'subtype'], 'station_existing', 0.55, 0.6], 16, ['match', ['get', 'subtype'], 'station_existing', 0.75, 0.9]],
      'icon-allow-overlap': true,
      'text-field': ['get', 'name'],
      'text-font': ['Noto Sans Bold'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 10, 11, 16, 13],
      'text-offset': [0, 1.3],
      'text-anchor': 'top',
      'text-optional': true,
    },
    paint: {
      'text-color': '#0f172a',
      'text-halo-color': '#ffffff',
      'text-halo-width': 2,
    },
  });

  // Junctions & landmarks (only when zoomed in a little)
  map.addLayer({
    id: 'route-poi-minor',
    type: 'symbol',
    source: 'route',
    minzoom: 12.5,
    filter: ['all', ['==', ['get', 'category'], 'route_poi'],
      ['in', ['get', 'subtype'], ['literal', ['junction', 'landmark']]]],
    layout: {
      'icon-image': ['match', ['get', 'subtype'], 'landmark', 'icon-bridge', 'icon-junction'],
      'icon-size': ['match', ['get', 'subtype'], 'landmark', 0.6, 0.55],
      'icon-allow-overlap': true,
      'text-field': ['get', 'name'],
      'text-font': ['Noto Sans Regular'],
      'text-size': 11,
      'text-offset': [0, 1.2],
      'text-anchor': 'top',
      'text-max-width': 12,
      'text-optional': true,
    },
    paint: {
      'text-color': '#334155',
      'text-halo-color': '#ffffff',
      'text-halo-width': 1.8,
    },
  });
}

function syncModeOpacities() {
  if (state.mode === 'future') {
    if (map.getLayer('parking-fill')) map.setPaintProperty('parking-fill', 'fill-opacity', 0.92);
    if (map.getLayer('landscaping-fill')) {
      map.setPaintProperty('landscaping-fill', 'fill-opacity', [
        'match', ['get', 'subtype'], 'roundabout_island', 0.96, 0.78,
      ]);
    }
  } else {
    if (map.getLayer('parking-fill')) map.setPaintProperty('parking-fill', 'fill-opacity', 0.65);
    if (map.getLayer('landscaping-fill')) {
      map.setPaintProperty('landscaping-fill', 'fill-opacity', [
        'match', ['get', 'subtype'], 'roundabout_island', 0.92, 0.45,
      ]);
    }
  }
}

// ==========================================================================
// Layer Visibility & Mode Management
// ==========================================================================
function syncLayerVisibility() {
  for (const [groupKey, layerIds] of Object.entries(LAYER_GROUPS)) {
    const visible = state.layerVisibility[groupKey] ? 'visible' : 'none';
    for (const layerId of layerIds) {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', visible);
      }
    }
  }
  if (map.getLayer('satellite-buildings-3d')) {
    const show3dBuildings = Boolean((ride.active || state.terrain) && state.layerVisibility.models);
    map.setLayoutProperty('satellite-buildings-3d', 'visibility', show3dBuildings ? 'visible' : 'none');
  }
  if (typeof treesController !== 'undefined' && treesController) {
    treesController.refresh();
  }
}

function setToggleInputsFromState() {
  document.querySelectorAll('input[data-layer-group]').forEach((input) => {
    const group = input.dataset.layerGroup;
    input.checked = Boolean(state.layerVisibility[group]);
  });
}

function applyMode(mode) {
  state.mode = mode;
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    const active = btn.dataset.mode === mode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  if (mode === 'compare') {
    state.layerVisibility.new_roads = true;
    state.layerVisibility.old_roads = true;
    state.layerVisibility.station = true;
    state.layerVisibility.parking = true;
    state.layerVisibility.active_travel = true;
    state.layerVisibility.landscaping = true;
    state.layerVisibility.construction = false;
    state.layerVisibility.route = true;
    setStatus('Showing before & after comparison · Click any feature for details');
  } else if (mode === 'future') {
    state.layerVisibility.new_roads = true;
    state.layerVisibility.old_roads = false;
    state.layerVisibility.station = true;
    state.layerVisibility.parking = true;
    state.layerVisibility.active_travel = true;
    state.layerVisibility.landscaping = true;
    state.layerVisibility.construction = false;
    setStatus('Showing completed future station & road layout');
  } else if (mode === 'construction') {
    state.layerVisibility.new_roads = true;
    state.layerVisibility.old_roads = true;
    state.layerVisibility.station = true;
    state.layerVisibility.parking = true;
    state.layerVisibility.active_travel = false;
    state.layerVisibility.landscaping = false;
    state.layerVisibility.construction = true;
    setStatus('Showing construction works: utility diversions, site compounds & road realignment');
  }

  setToggleInputsFromState();
  syncLayerVisibility();
  syncModeOpacities();
}

// ==========================================================================
// Interactive Popups & Hover Feedback
// ==========================================================================
const INTERACTIVE_LAYERS = [
  'route-poi',
  'route-poi-minor',
  'pill-platform-fill',
  'pill-forecourt-fill',
  'pill-car-park-fill',
  'pill-ramp',
  'route-tunnel',
  'route-bridge',
  'route-line',
  'poi-station',
  'poi-shops',
  'poi-active',
  'poi-construction',
  'station-building-fill',
  'station-platform-fill',
  'station-forecourt-fill',
  'new-road-casing',
  'new-road-fill',
  'old-road-casing',
  'old-road-fill',
  'parking-fill',
  'boulevard-line',
  'footbridge-line',
  'crossings-bg',
  'railway-bed',
  'landscaping-fill',
  'ecology-acoustic',
  'ecology-reptile',
  'construction-utilities',
];

let interactionsBound = false;

function openFeaturePopup(feature, lngLat) {
  const props = feature.properties || {};
  const badge = CATEGORY_LABELS[props.category] || 'Layout Feature';
  const title = props.name || 'Portishead Layout Feature';
  const summary = props.summary || '';
  const details = props.details && props.details !== summary ? props.details : '';

  const container = document.createElement('div');

  const badgeEl = document.createElement('span');
  badgeEl.className = 'popup-badge';
  badgeEl.textContent = badge;
  container.appendChild(badgeEl);

  const titleEl = document.createElement('h3');
  titleEl.className = 'popup-title';
  titleEl.textContent = title;
  container.appendChild(titleEl);

  if (summary) {
    const sumEl = document.createElement('p');
    sumEl.className = 'popup-summary';
    sumEl.textContent = summary;
    container.appendChild(sumEl);
  }

  if (details) {
    const detEl = document.createElement('p');
    detEl.className = 'popup-details';
    detEl.textContent = details;
    container.appendChild(detEl);
  }

  popup.setLngLat(lngLat).setDOMContent(container).addTo(map);
}

function bindFeatureInteractions() {
  if (interactionsBound) return;
  interactionsBound = true;

  map.on('mousemove', (e) => {
    const activeIds = INTERACTIVE_LAYERS.filter((id) => map.getLayer(id));
    const hits = map.queryRenderedFeatures(e.point, { layers: activeIds });
    if (hits.length > 0) {
      map.getCanvas().style.cursor = 'pointer';
      const name = hits[0].properties?.name;
      if (name) setStatus(name);
    } else {
      map.getCanvas().style.cursor = '';
    }
  });

  map.on('click', (e) => {
    const activeIds = INTERACTIVE_LAYERS.filter((id) => map.getLayer(id));
    const hits = map.queryRenderedFeatures(e.point, { layers: activeIds });
    if (hits.length > 0) {
      openFeaturePopup(hits[0], e.lngLat);
    }
  });
}

const isTouchScreen = window.matchMedia('(pointer: coarse)');

function setStatus(text) {
  const el = document.getElementById('status-text');
  // "Tap" reads better than "Click" on phones and tablets
  if (el) el.textContent = isTouchScreen.matches ? text.replace(/\bClick\b/g, 'Tap') : text;
}

// ==========================================================================
// Panel, Tour Navigation & Shareable Links
// ==========================================================================
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const isSmallScreen = window.matchMedia('(max-width: 760px)');

function collapsePanel(moveFocus) {
  const panel = document.getElementById('control-panel');
  const collapseBtn = document.getElementById('btn-collapse-panel');
  const expandBtn = document.getElementById('btn-expand-panel');
  panel.classList.add('is-collapsed');
  panel.inert = true;
  collapseBtn.setAttribute('aria-expanded', 'false');
  expandBtn.hidden = false;
  if (moveFocus) expandBtn.focus();
}

function expandPanel(moveFocus) {
  const panel = document.getElementById('control-panel');
  const collapseBtn = document.getElementById('btn-collapse-panel');
  const expandBtn = document.getElementById('btn-expand-panel');
  panel.classList.remove('is-collapsed');
  panel.inert = false;
  collapseBtn.setAttribute('aria-expanded', 'true');
  expandBtn.hidden = true;
  if (moveFocus) collapseBtn.focus();
}

function goToTour(key, { animate = true, updateHash = false } = {}) {
  const view = TOUR_VIEWS[key];
  if (!view) return;
  if (ride.active) exitRide({ flyOut: false });

  document.querySelectorAll('.tour-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.tour === key));

  if (view.bounds) {
    const pad = isSmallScreen.matches ? 30 : { top: 40, bottom: 60, left: 380, right: 60 };
    const camera = map.cameraForBounds(view.bounds, { padding: pad }) || {};
    const opts = { ...camera, pitch: 0, bearing: 0 };
    if (!animate || reducedMotion.matches) map.jumpTo(opts);
    else map.flyTo({ ...opts, duration: 1200, essential: true });
  } else {
    const opts = {
      center: view.center,
      zoom: view.zoom,
      pitch: state.tilted ? Math.max(view.pitch, 45) : view.pitch,
      bearing: view.bearing,
    };
    if (!animate || reducedMotion.matches) {
      map.jumpTo(opts);
    } else {
      map.flyTo({ ...opts, duration: 950, essential: true });
    }
  }
  setStatus(view.status);

  if (updateHash) {
    const newHash = key === 'overview' ? '' : `#${key}`;
    history.replaceState(null, '', `${location.pathname}${location.search}${newHash}`);
  }

  if (view.featureName && state.geojson) {
    const all = state.geojson.features.concat(state.route ? state.route.features : []);
    const feat = all.find((f) => f.properties.name === view.featureName);
    if (feat) openFeaturePopup(feat, feat.geometry.type === 'Point' ? feat.geometry.coordinates : view.center);
  } else {
    popup.remove();
  }
}

function tourFromHash() {
  const key = decodeURIComponent(location.hash.replace(/^#/, ''));
  if (key === 'ride' || key === 'ride-from-bristol') return key;
  return Object.hasOwn(TOUR_VIEWS, key) ? key : null;
}

// ==========================================================================
// Ride the Line: 3D fly-along from Portishead to Bristol Temple Meads
// ==========================================================================
const TERRAIN_TILEJSON = 'https://tiles.mapterhorn.com/tilejson.json';
// Display terrain: Environment Agency LiDAR surface (trees, hedges, roofs) along
// the line, built by tools/build_dsm_pmtiles.py, with bare ground further out.
// Falls back to Mapterhorn if the file isn't there, and can be toggled off in
// 3D / Ride view to compare against bare ground. The track-level profile
// (sampleElevations) always uses Mapterhorn bare ground, because the surface
// model has tree canopies and bridge decks in it.
const SURFACE_TERRAIN_PMTILES = 'data/terrain-dsm.pmtiles';
let surfaceTerrainUrl = null;
let surfaceTerrainChecked = false;
const displayTerrainReady = (async () => {
  try {
    if (typeof pmtiles === 'undefined') throw new Error('pmtiles library not loaded');
    const url = new URL(SURFACE_TERRAIN_PMTILES, location.href).href;
    const archive = new pmtiles.PMTiles(url);
    await archive.getHeader();
    const protocol = new pmtiles.Protocol();
    protocol.add(archive);
    maplibregl.addProtocol('pmtiles', protocol.tile);
    surfaceTerrainUrl = `pmtiles://${url}`;
  } catch (err) {
    console.info('Surface terrain unavailable, using Mapterhorn:', err.message);
    surfaceTerrainUrl = null;
  } finally {
    surfaceTerrainChecked = true;
    sync3dControls();
  }
})();

function usingLidarBuildingMesh() {
  // When 3D architectural models (OpenFreeMap 3D buildings + Temple Meads + Ashton Gate)
  // are enabled, use clean Mapterhorn 1 m bare-ground terrain so buildings have crisp
  // shaded vertical walls instead of stretched satellite pixels on LiDAR lumps.
  // When Models are toggled OFF and LiDAR is ON, fall back to the LiDAR surface mesh.
  return Boolean(state.lidar && surfaceTerrainUrl && !state.layerVisibility.models);
}

function activeTerrainUrl() {
  return usingLidarBuildingMesh() ? surfaceTerrainUrl : TERRAIN_TILEJSON;
}
const RIDE_BASE_SECONDS = 90; // whole journey at "Normal" speed
// Line speeds from the 2017 MetroWest Phase 1 Stage 2 consultation (p.25):
// 75 mph on the rebuilt line from Portishead to Pill, 30 mph from Pill along the
// Avon Gorge to Ashton Vale (kept at 30 mph to Parson Street Junction). The
// main-line figure into Temple Meads is our own estimate, not from the plans.
// The ride keeps its overall length; only the pace along the line changes.
const MPH = 0.44704; // metres per second
const LINE_SPEEDS = { rebuilt: 75 * MPH, gorge: 30 * MPH, mainLine: 50 * MPH };
const RIDE_ACCEL = 0.5; // m/s², used for both accelerating and braking
const RIDE_CRAWL = 3; // m/s, slowest the ride goes (stations), so it never stalls
const SPEED_STEP = 10; // metres between speed samples
const RIDE_CAMERAS = {
  aerial: { zoom: 15.6, pitch: 72, lookBack: 60, lookTo: 400, ahead: 140, turnRate: 2.2 },
  cab: { eyeDist: 85, zoom: 19.2, pitch: 81, lookBack: 0, lookTo: 90, ahead: 84, turnRate: 6.5 },
};
const WORLD_CIRC_AT_LAT = 40075016 * Math.cos((51.46 * Math.PI) / 180);
const TERRAIN_EXAGGERATION = 1.3;
// Track-level profile: the terrain model is bare ground, so it dips under every
// bridge and bulges over every tunnel. We sample it along the line, bridge those
// structures, and smooth the result into something a train could actually run on.
const PROFILE_STEP = 10; // metres between samples
const PROFILE_ZOOM = 14; // DEM tile zoom used for sampling (~3 m per pixel)
const RAISED_DECK_MIN = 2.5; // metres above the ground before we draw a bridge deck
const TUNNEL_ENTRY_LEAD = 6; // metres before portal where cab darkens into the bore
const TUNNEL_FADE_SPAN = 10; // crisp portal transition distance (metres)
const TUNNEL_RING_SPACING = 18; // metres between arched tunnel ribs

const ride = {
  active: false,
  playing: false,
  styleSwitching: false,
  view: 'aerial',
  direction: 'outbound', // 'outbound' = Portishead → Bristol, 'inbound' = Bristol → Portishead
  pathGeneration: 0, // bumps when the direction flips so stale profile builds are ignored
  restoreStyle: null,
  path: null,
  cum: null,
  total: 0,
  d: 0,
  speed: 0.5,
  last: 0,
  bearing: null,
  camLift: 0,
  lookYaw: 0, // cab head-turn offset in degrees (-180..+180)
  lookPitch: 0, // cab head-tilt offset in degrees (-23..+4 -> pitch 58°..85°)
  recentering: false,
  hasLooked: false,
  lookHintTimer: 0,
  stops: [],
  speeds: null, // line speed (m/s) every SPEED_STEP metres along the ride path
  limits: null, // section speed limit (m/s) every SPEED_STEP metres
  speedoMph: 0, // speed the speedometer needle is showing
  timeScale: 1, // real seconds of travel per second of ride at "Normal"
  spans: [],
  structures: [],
  overbridges: [],
  profile: null, // smoothed track elevation (m) every PROFILE_STEP
  ground: null, // bare-ground elevation (m) every PROFILE_STEP
  decks: null, // GeoJSON fallback for bridges when deck.gl isn't available
  bridgeMeshes: null, // True-3D deck.gl meshes for bridges, Clifton Suspension Bridge, M5 & portals
  landmarks: null, // GeoJSON for the 3D landmarks
  landmarksPromise: null,
  profilePromise: null,
  raf: 0,
  restorePanel: false,
};

const KX = Math.cos((51.46 * Math.PI) / 180) * 111320;
const KY = 110540;
const segDist = (a, b) => Math.hypot((b[0] - a[0]) * KX, (b[1] - a[1]) * KY);

function alongDistance(pt) {
  // Distance along the ride path of the closest point to pt
  let best = Infinity;
  let bestD = 0;
  for (let i = 0; i < ride.path.length - 1; i++) {
    const a = ride.path[i];
    const b = ride.path[i + 1];
    const ax = (b[0] - a[0]) * KX;
    const ay = (b[1] - a[1]) * KY;
    const px = (pt[0] - a[0]) * KX;
    const py = (pt[1] - a[1]) * KY;
    const len2 = ax * ax + ay * ay || 1;
    const t = Math.max(0, Math.min(1, (px * ax + py * ay) / len2));
    const dx = px - ax * t;
    const dy = py - ay * t;
    const dist = Math.hypot(dx, dy);
    if (dist < best) {
      best = dist;
      bestD = ride.cum[i] + Math.sqrt(len2) * t;
    }
  }
  return bestD;
}

const RIDE_TERMINI = {
  outbound: { from: 'Portishead Station', fromShort: 'Portishead', to: 'Bristol Temple Meads' },
  inbound: { from: 'Bristol Temple Meads', fromShort: 'Temple Meads', to: 'Portishead Station' },
};
const rideTermini = () => RIDE_TERMINI[ride.direction] || RIDE_TERMINI.outbound;

function prepareRide() {
  if (ride.path) return true;
  const feat = state.route && state.route.features.find((f) => f.properties.category === 'ride_path');
  if (!feat) return false;
  // The stored path runs Portishead → Temple Meads; reverse it for the inbound ride
  ride.path = ride.direction === 'inbound'
    ? [...feat.geometry.coordinates].reverse()
    : feat.geometry.coordinates;
  ride.cum = [0];
  for (let i = 1; i < ride.path.length; i++) {
    ride.cum.push(ride.cum[i - 1] + segDist(ride.path[i - 1], ride.path[i]));
  }
  ride.total = ride.cum[ride.cum.length - 1];

  ride.stops = ride.direction === 'inbound' ? [] : [{ name: 'Portishead Station', d: 0 }];
  ride.spans = [];
  ride.structures = [];
  ride.overbridges = [];
  for (const f of state.route.features) {
    const { category, name } = f.properties;
    if (category === 'route_poi' || category === 'ride_landmark') {
      ride.stops.push({ name: name.replace(' (new)', ''), d: alongDistance(f.geometry.coordinates) });
    } else if (category === 'route_tunnel' || category === 'route_bridge') {
      const c = f.geometry.coordinates;
      const a = alongDistance(c[0]);
      const b = alongDistance(c[c.length - 1]);
      ride.stops.push({ name, d: Math.min(a, b) });
    } else if (category === 'ride_structure') {
      // Every bridge and tunnel on the line (from OpenStreetMap), used for the track level
      const c = f.geometry.coordinates;
      const a = alongDistance(c[0]);
      const b = alongDistance(c[c.length - 1]);
      const tunnel = f.properties.kind === 'tunnel';
      ride.structures.push({
        name: name || (tunnel ? 'a tunnel' : 'a railway bridge'),
        from: Math.min(a, b),
        to: Math.max(a, b),
        tunnel,
      });
    } else if (category === 'ride_overbridge') {
      const c = f.geometry.coordinates;
      const mid = [(c[0][0] + c[1][0]) / 2, (c[0][1] + c[1][1]) / 2];
      const d = alongDistance(mid);
      const p0 = pointAt(Math.max(0, d - 8));
      const p1 = pointAt(Math.min(ride.total, d + 8));
      const tx = (p1[0] - p0[0]) * KX;
      const ty = (p1[1] - p0[1]) * KY;
      const tLen = Math.hypot(tx, ty) || 1;
      const rx = (c[1][0] - c[0][0]) * KX;
      const ry = (c[1][1] - c[0][1]) * KY;
      const rLen = Math.hypot(rx, ry) || 1;
      const sinAngle = Math.max(0.45, Math.abs((tx / tLen) * (ry / rLen) - (ty / tLen) * (rx / rLen)));
      const width = Number(f.properties.width_m) || 8;
      ride.overbridges.push({
        name: name || 'a road bridge',
        kind: f.properties.kind || 'road',
        d,
        mid,
        coords: c,
        ux: rx / rLen,
        uy: ry / rLen,
        halfSpan: rLen / 2,
        width,
        halfW: (width / 2) / sinAngle,
        clearance: Number(f.properties.clearance_m) || 6,
        thickness: Number(f.properties.thickness_m) || 1.3,
      });
    }
  }
  ride.structures.sort((x, y) => x.from - y.from);
  ride.overbridges.sort((x, y) => x.d - y.d);
  ride.spans = ride.structures;
  if (ride.direction === 'inbound') {
    // Temple Meads is already a stop near d = 0; Portishead is the end of the line
    ride.stops = ride.stops.filter((st) => st.name !== 'Bristol Temple Meads');
    ride.stops.push({ name: 'Portishead Station', d: ride.total });
  }
  ride.stops.sort((x, y) => x.d - y.d);
  buildSpeedProfile();
  return true;
}

// Line speed at every point of the ride: the speed limit for each section, with
// braking into and accelerating out of Portishead, Pill and Temple Meads.
function buildSpeedProfile() {
  const n = Math.floor(ride.total / SPEED_STEP) + 1;
  const outbound = ride.direction !== 'inbound';
  const fromPortishead = (d) => (outbound ? d : ride.total - d);
  const poi = (test) => state.route.features.find((f) => f.properties.category === 'route_poi' && test(f.properties));
  const pillF = poi((p) => p.subtype === 'station_new' && /Pill/.test(p.name));
  const psjF = poi((p) => p.name === 'Parson Street Junction');
  const pillD = pillF ? alongDistance(pillF.geometry.coordinates) : null;
  const pill = pillD == null ? ride.total * 0.27 : fromPortishead(pillD);
  const psj = psjF ? fromPortishead(alongDistance(psjF.geometry.coordinates)) : ride.total * 0.85;

  const v = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const x = fromPortishead(Math.min(i * SPEED_STEP, ride.total));
    v[i] = x < pill ? LINE_SPEEDS.rebuilt : x < psj ? LINE_SPEEDS.gorge : LINE_SPEEDS.mainLine;
  }
  ride.limits = Float64Array.from(v); // section speed limits, before braking for stations
  // Stations the train stops at: both ends and Pill
  v[0] = 0;
  v[n - 1] = 0;
  if (pillD != null) v[Math.min(n - 1, Math.round(pillD / SPEED_STEP))] = 0;
  // Braking (backwards) and accelerating (forwards) limits
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * RIDE_ACCEL * SPEED_STEP));
  for (let i = 1; i < n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * RIDE_ACCEL * SPEED_STEP));
  let seconds = 0;
  for (let i = 0; i < n; i++) {
    v[i] = Math.max(v[i], RIDE_CRAWL);
    if (i > 0) seconds += (2 * SPEED_STEP) / (v[i] + v[i - 1]);
  }
  ride.speeds = v;
  ride.timeScale = seconds / RIDE_BASE_SECONDS;
}

// ---------------------------------------------------------------------------
// Cab speedometer, in the style of a British Rail DMU cab gauge: black face,
// white Rail-Alphabet-like numerals, 0–100 mph over a 270° sweep, set in a
// Rail Blue bezel. An amber marker on the rim shows the current line speed.
// ---------------------------------------------------------------------------
const SPEEDO_MAX = 100;
const SPEEDO_SWEEP = 270;
const speedoAngle = (mph) => -SPEEDO_SWEEP / 2 + (Math.max(0, Math.min(SPEEDO_MAX, mph)) / SPEEDO_MAX) * SPEEDO_SWEEP;

function buildSpeedo() {
  const svg = document.getElementById('ride-speedo-svg');
  if (!svg || svg.dataset.built) return;
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, parent = svg) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    parent.appendChild(e);
    return e;
  };
  const polar = (deg, r) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return [60 + r * Math.cos(a), 60 + r * Math.sin(a)];
  };
  const ticks = document.createElementNS(NS, 'g');
  ticks.setAttribute('class', 'speedo-ticks');
  svg.insertBefore(ticks, svg.querySelector('.speedo-unit')); // on the face, under the needle
  for (let mph = 0; mph <= SPEEDO_MAX; mph += 5) {
    const major = mph % 10 === 0;
    const a = speedoAngle(mph);
    const [x1, y1] = polar(a, 49.5);
    const [x2, y2] = polar(a, major ? 42.5 : 45.5);
    el('line', { x1, y1, x2, y2, 'stroke-width': major ? 2 : 1 }, ticks);
    if (major) {
      const [tx, ty] = polar(a, 34.5);
      const t = el('text', { x: tx, y: ty, class: 'speedo-num' }, ticks);
      t.textContent = String(mph);
    }
  }
  svg.dataset.built = '1';
}

function updateSpeedo(dt) {
  const box = document.getElementById('ride-speedo');
  if (!box || box.hidden) return;
  const moving = ride.playing && ride.speeds && ride.d < ride.total;
  const target = moving ? lineSpeedAt(ride.d) / MPH : 0;
  // A little needle lag, like a real gauge (instant with reduced motion)
  const k = reducedMotion.matches || !dt ? 1 : Math.min(1, dt * 3.5);
  ride.speedoMph += (target - ride.speedoMph) * k;
  if (Math.abs(target - ride.speedoMph) < 0.05) ride.speedoMph = target;
  const needle = document.getElementById('speedo-needle');
  needle.setAttribute('transform', `rotate(${speedoAngle(ride.speedoMph).toFixed(2)} 60 60)`);

  const limitMph = ride.limits ? Math.round(ride.limits[Math.max(0, Math.min(ride.limits.length - 1, Math.round(ride.d / SPEED_STEP)))] / MPH) : 0;
  const marker = document.getElementById('speedo-limit');
  marker.setAttribute('transform', `rotate(${speedoAngle(limitMph).toFixed(2)} 60 60)`);
  marker.style.display = limitMph ? '' : 'none';
  document.getElementById('speedo-limit-text').textContent = limitMph ? `LINE SPEED ${limitMph}` : '';

  const shown = Math.round(ride.speedoMph);
  if (box.dataset.mph !== String(shown) || box.dataset.limit !== String(limitMph)) {
    box.dataset.mph = String(shown);
    box.dataset.limit = String(limitMph);
    box.setAttribute('aria-label', `Speed ${shown} mph${limitMph ? `, line speed ${limitMph} mph` : ''}`);
  }
}

function lineSpeedAt(d) {
  const v = ride.speeds;
  if (!v) return ride.total / RIDE_BASE_SECONDS;
  const t = Math.max(0, Math.min(v.length - 1, d / SPEED_STEP));
  const i = Math.floor(t);
  const j = Math.min(v.length - 1, i + 1);
  return v[i] + (v[j] - v[i]) * (t - i);
}

// Flip the ride between Portishead → Bristol and Bristol → Portishead, keeping
// the train at the same spot on the line. Ground-elevation tiles are cached, so
// rebuilding the track profile for the reversed path is quick.
function setRideDirection(direction, { keepPosition = true } = {}) {
  if (!RIDE_TERMINI[direction] || direction === ride.direction) return false;
  const prevTotal = ride.total;
  const prevD = ride.d;
  ride.direction = direction;
  ride.pathGeneration += 1;
  ride.path = null;
  ride.cum = null;
  ride.profile = null;
  ride.ground = null;
  ride.profilePromise = null;
  ride.bridgeMeshes = null;
  ride.decks = null;
  ride.bearing = null;
  ride.camLift = 0;
  if (!prepareRide()) return false;
  ride.d = keepPosition && prevTotal ? Math.max(0, Math.min(ride.total, ride.total - prevD)) : 0;
  syncDirectionUi();
  if (ride.active) {
    map.setCenterClampedToGround(true);
    loadTrackProfile();
    history.replaceState(null, '', `${location.pathname}${location.search}#${rideHashKey()}`);
    placeCamera(null);
  }
  return true;
}

const rideHashKey = () => (ride.direction === 'inbound' ? 'ride-from-bristol' : 'ride');

function syncDirectionUi() {
  const btn = document.getElementById('ride-reverse');
  if (btn) {
    const other = ride.direction === 'inbound' ? 'Portishead to Bristol' : 'Bristol to Portishead';
    btn.setAttribute('aria-label', `Reverse direction: ride ${other}`);
    btn.title = `Ride ${other} instead`;
  }
}

// --- Track-level profile ---------------------------------------------------

function lngLatToTile(lng, lat, z) {
  const n = 2 ** z;
  const r = (lat * Math.PI) / 180;
  return [((lng + 180) / 360) * n, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n];
}

async function fetchDemTile(template, z, x, y) {
  const url = template.replace('{z}', z).replace('{x}', x).replace('{y}', y);
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`DEM tile ${z}/${x}/${y}: HTTP ${resp.status}`);
  const bmp = await createImageBitmap(await resp.blob());
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0);
  const { data } = ctx.getImageData(0, 0, bmp.width, bmp.height);
  // Terrarium encoding: (R * 256 + G + B / 256) - 32768
  const elev = new Float32Array(bmp.width * bmp.height);
  for (let i = 0; i < elev.length; i++) {
    elev[i] = data[i * 4] * 256 + data[i * 4 + 1] + data[i * 4 + 2] / 256 - 32768;
  }
  return { size: bmp.width, elev };
}

let demTemplatePromise = null;
function demTemplate() {
  if (!demTemplatePromise) {
    demTemplatePromise = fetch(TERRAIN_TILEJSON)
      .then((r) => r.json())
      .then((tj) => ({ template: tj.tiles[0], z: Math.min(PROFILE_ZOOM, tj.maxzoom ?? PROFILE_ZOOM) }))
      .catch((err) => { demTemplatePromise = null; throw err; });
  }
  return demTemplatePromise;
}

const demTiles = new Map(); // "z/x/y" -> Promise<tile | null>

// Ground elevation (m above sea level) at each [lng, lat], NaN where unknown
async function sampleElevations(lngLats) {
  const { template, z } = await demTemplate();
  const pts = lngLats.map(([lng, lat]) => {
    const [tx, ty] = lngLatToTile(lng, lat, z);
    const key = `${z}/${Math.floor(tx)}/${Math.floor(ty)}`;
    if (!demTiles.has(key)) demTiles.set(key, fetchDemTile(template, z, Math.floor(tx), Math.floor(ty)).catch(() => null));
    return { tx, ty, key };
  });
  const tiles = new Map();
  await Promise.all([...new Set(pts.map((p) => p.key))].map(async (key) => tiles.set(key, await demTiles.get(key))));
  return pts.map(({ tx, ty, key }) => {
    const t = tiles.get(key);
    if (!t) return NaN;
    // Bilinear sample
    const fx = (tx - Math.floor(tx)) * t.size - 0.5;
    const fy = (ty - Math.floor(ty)) * t.size - 0.5;
    const x0 = Math.max(0, Math.min(t.size - 1, Math.floor(fx)));
    const y0 = Math.max(0, Math.min(t.size - 1, Math.floor(fy)));
    const x1 = Math.min(t.size - 1, x0 + 1);
    const y1 = Math.min(t.size - 1, y0 + 1);
    const ax = Math.max(0, Math.min(1, fx - x0));
    const ay = Math.max(0, Math.min(1, fy - y0));
    const e = (x, y) => t.elev[y * t.size + x];
    return (e(x0, y0) * (1 - ax) + e(x1, y0) * ax) * (1 - ay) + (e(x0, y1) * (1 - ax) + e(x1, y1) * ax) * ay;
  });
}

function sampleGroundProfile() {
  const n = Math.floor(ride.total / PROFILE_STEP) + 1;
  return sampleElevations(Array.from({ length: n }, (_, i) => pointAt(i * PROFILE_STEP)));
}

// --- 3D landmarks (Clifton Suspension Bridge, Temple Meads) -----------------
// data/landmarks.geojson is built by tools/build_landmarks.py. Bridge pieces are
// given relative to the deck, which spans the gorge, so they need the ground
// height under each piece to sit at the right level on the terrain.
async function loadLandmarks() {
  const fc = await fetch('data/landmarks.geojson').then((r) => (r.ok ? r.json() : null));
  if (!fc) return EMPTY_FC;
  const centroid = (f) => {
    const ring = f.geometry.coordinates[0];
    const n = ring.length - 1 || 1;
    let x = 0;
    let y = 0;
    for (let i = 0; i < n; i++) { x += ring[i][0]; y += ring[i][1]; }
    return [x / n, y / n];
  };
  const onDeck = fc.features.filter((f) => f.properties.ref === 'deck');
  const ground = await sampleElevations(onDeck.map(centroid));
  onDeck.forEach((f, i) => {
    const p = f.properties;
    const g = Number.isFinite(ground[i]) ? ground[i] : p.deck;
    const deck = (p.deck - g) * TERRAIN_EXAGGERATION; // deck level above the rendered ground
    p.base = p.lo === null ? 0 : Math.max(0, deck + p.lo);
    p.height = Math.max(p.base, deck + p.hi);
  });
  return fc;
}

function median(values) {
  const s = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  return s.length ? s[s.length >> 1] : NaN;
}

function buildTrackProfile(ground) {
  const n = ground.length;
  // Fill any gaps (missing tiles) from the nearest good sample
  const h = Float64Array.from(ground);
  let lastGood = h.find((v) => Number.isFinite(v)) ?? 0;
  for (let i = 0; i < n; i++) {
    if (Number.isFinite(h[i])) lastGood = h[i]; else h[i] = lastGood;
  }

  // 1. Bridges and tunnels: run the track straight between the two ends
  //    (taken a little outside, so the ends sit on the embankment or portal).
  for (const s of ride.structures) {
    const i0 = Math.max(0, Math.floor((s.from - 15) / PROFILE_STEP));
    const i1 = Math.min(n - 1, Math.ceil((s.to + 15) / PROFILE_STEP));
    const a = median(Array.from(h.subarray(Math.max(0, i0 - 3), i0 + 1)));
    const b = median(Array.from(h.subarray(i1, Math.min(n, i1 + 4))));
    for (let i = i0; i <= i1; i++) h[i] = a + ((b - a) * (i - i0)) / (i1 - i0 || 1);
  }

  // 2. Rolling median knocks out short bumps and dips we don't have mapped
  //    (road bridges over the line, culverts, trees and hedges in the model).
  const W = 5;
  const med = new Float64Array(n);
  for (let i = 0; i < n; i++) med[i] = median(Array.from(h.subarray(Math.max(0, i - W), Math.min(n, i + W + 1))));

  // 3. Moving average, twice, so gradients change gently like a real railway
  let out = med;
  for (let pass = 0; pass < 2; pass++) {
    const R = 8;
    const sm = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let sum = 0;
      let cnt = 0;
      for (let j = Math.max(0, i - R); j <= Math.min(n - 1, i + R); j++) { sum += out[j]; cnt++; }
      sm[i] = sum / cnt;
    }
    out = sm;
  }
  // Keep the structures exactly straight after smoothing (smoothing can sag a long tunnel)
  for (const s of ride.structures) {
    const i0 = Math.max(0, Math.floor((s.from - 15) / PROFILE_STEP));
    const i1 = Math.min(n - 1, Math.ceil((s.to + 15) / PROFILE_STEP));
    const a = out[i0];
    const b = out[i1];
    for (let i = i0; i <= i1; i++) out[i] = a + ((b - a) * (i - i0)) / (i1 - i0 || 1);
  }
  return out;
}

function profileAt(arr, d) {
  if (!arr) return null;
  const f = Math.max(0, Math.min(arr.length - 1, d / PROFILE_STEP));
  const i = Math.floor(f);
  const j = Math.min(arr.length - 1, i + 1);
  return arr[i] + (arr[j] - arr[i]) * (f - i);
}

const trackAt = (d) => profileAt(ride.profile, d);
const groundAt = (d) => profileAt(ride.ground, d);
const structureAt = (d) => ride.structures.find((s) => d >= s.from && d <= s.to) || null;

// Small rectangle centred on distance d along the track, as a GeoJSON ring
function trackRect(dFrom, dTo, halfWidth) {
  const a = pointAt(dFrom);
  const b = pointAt(dTo);
  const dx = (b[0] - a[0]) * KX;
  const dy = (b[1] - a[1]) * KY;
  const len = Math.hypot(dx, dy) || 1;
  const ox = ((-dy / len) * halfWidth) / KX;
  const oy = ((dx / len) * halfWidth) / KY;
  return [[
    [a[0] + ox, a[1] + oy], [b[0] + ox, b[1] + oy],
    [b[0] - ox, b[1] - oy], [a[0] - ox, a[1] - oy], [a[0] + ox, a[1] + oy],
  ]];
}

// Oriented rectangle in local metres around [cx, cy] along unit axis (ux, uy)
function orientedRect(cx, cy, ux, uy, u0, u1, v0, v1) {
  const vx = -uy;
  const vy = ux;
  const pt = (u, v) => [cx + (ux * u + vx * v) / KX, cy + (uy * u + vy * v) / KY];
  const a = pt(u0, v0);
  return [[a, pt(u1, v0), pt(u1, v1), pt(u0, v1), a]];
}

async function buildDecks() {
  const features = [];
  // 1. Railway underbridge decks & viaduct piers
  for (const s of ride.structures) {
    if (s.tunnel) continue;
    let maxLift = 0;
    for (let d = s.from; d <= s.to; d += PROFILE_STEP / 2) maxLift = Math.max(maxLift, trackAt(d) - groundAt(d));
    if (maxLift < RAISED_DECK_MIN) continue;
    const seg = 8;
    for (let d = s.from; d < s.to; d += seg) {
      const mid = Math.min(d + seg / 2, s.to);
      const lift = Math.max(0, (trackAt(mid) - groundAt(mid)) * TERRAIN_EXAGGERATION);
      features.push({
        type: 'Feature',
        properties: { part: 'deck', base: Math.max(0, lift - 1.8), height: lift + 0.3 },
        geometry: { type: 'Polygon', coordinates: trackRect(d, Math.min(d + seg + 0.5, s.to), 3.5) },
      });
    }
    // Piers on longer spans (viaducts)
    if (s.to - s.from > 40) {
      const count = Math.max(1, Math.round((s.to - s.from) / 22) - 1);
      for (let k = 1; k <= count; k++) {
        const d = s.from + ((s.to - s.from) * k) / (count + 1);
        const lift = (trackAt(d) - groundAt(d)) * TERRAIN_EXAGGERATION;
        if (lift < 3) continue;
        features.push({
          type: 'Feature',
          properties: { part: 'pier', base: 0, height: lift - 1.8 },
          geometry: { type: 'Polygon', coordinates: trackRect(d - 1.6, d + 1.6, 3.2) },
        });
      }
    }
  }

  // 2. Road & footbridge overbridges + M5 Avonmouth Bridge (ground-anchored per segment)
  const samplePts = [];
  const addSample = (pt) => {
    samplePts.push(pt);
    return samplePts.length - 1;
  };
  const ptAlong = (cx, cy, ux, uy, u) => [cx + (ux * u) / KX, cy + (uy * u) / KY];

  // Plan overbridge segments & end samples
  const obPlans = ride.overbridges.map((ob) => {
    const [cx, cy] = ob.mid;
    const { ux, uy, halfSpan: L } = ob;
    const idxA = addSample(ptAlong(cx, cy, ux, uy, -L));
    const idxB = addSample(ptAlong(cx, cy, ux, uy, L));
    const segStep = 4;
    const segs = [];
    for (let u = -L; u < L; u += segStep) {
      const u1 = Math.min(u + segStep + 0.3, L);
      const uMid = (u + Math.min(u + segStep, L)) / 2;
      segs.push({ u0: u, u1, uMid, idx: addSample(ptAlong(cx, cy, ux, uy, uMid)) });
    }
    return { ob, idxA, idxB, segs };
  });

  // Plan M5 Avonmouth Bridge across the River Avon (exact OSM centreline)
  const avonA = [-2.698083, 51.484404];
  const avonB = [-2.686647, 51.494698];
  const avonDx = (avonB[0] - avonA[0]) * KX;
  const avonDy = (avonB[1] - avonA[1]) * KY;
  const avonLen = Math.hypot(avonDx, avonDy);
  const avonUx = avonDx / avonLen;
  const avonUy = avonDy / avonLen;
  const avonSegStep = 20;
  const avonSegs = [];
  for (let u = 0; u < avonLen; u += avonSegStep) {
    const u1 = Math.min(u + avonSegStep + 0.8, avonLen);
    const uMid = (u + Math.min(u + avonSegStep, avonLen)) / 2;
    avonSegs.push({ u0: u, u1, uMid, idx: addSample(ptAlong(avonA[0], avonA[1], avonUx, avonUy, uMid)) });
  }
  const avonPierTs = [0.06, 0.12, 0.18, 0.24, 0.30, 0.36, 0.54, 0.60, 0.66, 0.72, 0.78, 0.84, 0.90, 0.95];
  const avonPiers = avonPierTs.map((t) => {
    const u = t * avonLen;
    return { t, u, idx: addSample(ptAlong(avonA[0], avonA[1], avonUx, avonUy, u)) };
  });

  const sampled = await sampleElevations(samplePts).catch(() => samplePts.map(() => NaN));
  const elevOr = (idx, fallback) => (Number.isFinite(sampled[idx]) ? sampled[idx] : fallback);

  for (const { ob, idxA, idxB, segs } of obPlans) {
    const [cx, cy] = ob.mid;
    const { ux, uy, halfSpan: L, width, clearance, thickness, kind } = ob;
    const halfW = width / 2;
    const trackZ = trackAt(ob.d);
    const groundZ = groundAt(ob.d);
    const minDeckZ = trackZ + clearance + thickness;
    const gA = elevOr(idxA, minDeckZ);
    const gB = elevOr(idxB, minDeckZ);
    const deckA = Math.max(gA + 0.4, minDeckZ);
    const deckB = Math.max(gB + 0.4, minDeckZ);
    const deckPart = kind === 'footbridge' ? 'over-foot' : 'over-deck';
    const thickEx = thickness * TERRAIN_EXAGGERATION;
    const parapetH = kind === 'footbridge' ? 1.25 : 1.15;

    for (const s of segs) {
      const frac = (s.uMid + L) / (2 * L || 1);
      const deckZ = deckA + (deckB - deckA) * frac;
      const gSeg = elevOr(s.idx, groundZ);
      const top = (deckZ - gSeg) * TERRAIN_EXAGGERATION;
      if (top < 0.2) continue;
      const base = Math.max(0, top - thickEx);
      features.push({
        type: 'Feature',
        properties: { part: deckPart, base, height: top },
        geometry: { type: 'Polygon', coordinates: orientedRect(cx, cy, ux, uy, s.u0, s.u1, -halfW, halfW) },
      });
      for (const side of [-1, 1]) {
        const v0 = side < 0 ? -halfW : halfW - 0.55;
        const v1 = side < 0 ? -halfW + 0.55 : halfW;
        features.push({
          type: 'Feature',
          properties: { part: 'over-parapet', base: top, height: top + parapetH },
          geometry: { type: 'Polygon', coordinates: orientedRect(cx, cy, ux, uy, s.u0, s.u1, v0, v1) },
        });
      }
      if (kind === 'motorway') {
        features.push({
          type: 'Feature',
          properties: { part: 'over-parapet', base: top, height: top + 0.9 },
          geometry: { type: 'Polygon', coordinates: orientedRect(cx, cy, ux, uy, s.u0, s.u1, -0.5, 0.5) },
        });
      }
      // Support abutments outside the track clearance envelope (±7.5 m) where deck is raised above ground
      if (Math.abs(s.uMid) >= 7.5 && base > 1.2) {
        features.push({
          type: 'Feature',
          properties: { part: kind === 'motorway' ? 'pier' : 'over-abutment', base: 0, height: base },
          geometry: { type: 'Polygon', coordinates: orientedRect(cx, cy, ux, uy, s.u0, s.u1, -halfW + 0.4, halfW - 0.4) },
        });
      }
    }
  }

  // M5 Avonmouth Bridge deck & twin piers spanning the River Avon
  const avonDeckZ = (t) => 24.0 + (14.5 - 24.0) * t + 15.5 * (Math.sin(Math.PI * t) ** 1.15);
  const avonHalfW = 15.5;
  for (const s of avonSegs) {
    const t = s.uMid / avonLen;
    const deckZ = avonDeckZ(t);
    const gSeg = elevOr(s.idx, 5);
    const top = Math.max(0.5, (deckZ - gSeg) * TERRAIN_EXAGGERATION);
    const girderH = (t > 0.34 && t < 0.56 ? 4.0 : 2.5) * TERRAIN_EXAGGERATION;
    const base = Math.max(0, top - girderH);
    features.push({
      type: 'Feature',
      properties: { part: 'over-deck', base, height: top },
      geometry: { type: 'Polygon', coordinates: orientedRect(avonA[0], avonA[1], avonUx, avonUy, s.u0, s.u1, -avonHalfW, avonHalfW) },
    });
    for (const [v0, v1] of [[-avonHalfW, -avonHalfW + 0.65], [-0.5, 0.5], [avonHalfW - 0.65, avonHalfW]]) {
      features.push({
        type: 'Feature',
        properties: { part: 'over-parapet', base: top, height: top + 1.2 },
        geometry: { type: 'Polygon', coordinates: orientedRect(avonA[0], avonA[1], avonUx, avonUy, s.u0, s.u1, v0, v1) },
      });
    }
  }
  for (const p of avonPiers) {
    const deckZ = avonDeckZ(p.t);
    const gSeg = elevOr(p.idx, 5);
    const girderH = (p.t > 0.34 && p.t < 0.56 ? 4.0 : 2.5) * TERRAIN_EXAGGERATION;
    const pierTop = (deckZ - gSeg) * TERRAIN_EXAGGERATION - girderH;
    if (pierTop < 2) continue;
    for (const vCenter of [-8.5, 8.5]) {
      features.push({
        type: 'Feature',
        properties: { part: 'pier', base: 0, height: pierTop },
        geometry: { type: 'Polygon', coordinates: orientedRect(avonA[0], avonA[1], avonUx, avonUy, p.u - 1.8, p.u + 1.8, vCenter - 2.0, vCenter + 2.0) },
      });
    }
  }

  // 3. Stone masonry tunnel portals at both ends of every tunnel
  for (const s of ride.structures) {
    if (!s.tunnel) continue;
    for (const [portalD, intoDir] of [[s.from, 1], [s.to, -1]]) {
      const [cx, cy] = pointAt(portalD);
      const a = pointAt(Math.max(0, portalD - 6));
      const b = pointAt(Math.min(ride.total, portalD + 6));
      const tx = (b[0] - a[0]) * KX;
      const ty = (b[1] - a[1]) * KY;
      const len = Math.hypot(tx, ty) || 1;
      const ux = (tx / len) * intoDir;
      const uy = (ty / len) * intoDir;
      // Wing-wall piers flanking the bore
      for (const [v0, v1] of [[-10.5, -4.8], [4.8, 10.5]]) {
        features.push({
          type: 'Feature',
          properties: { part: 'portal-wall', base: 0, height: 9.4 },
          geometry: { type: 'Polygon', coordinates: orientedRect(cx, cy, ux, uy, -1.8, 1.8, v0, v1) },
        });
      }
      // Stone headwall lintel spanning over the tunnel mouth
      features.push({
        type: 'Feature',
        properties: { part: 'portal-wall', base: 6.2, height: 9.6 },
        geometry: { type: 'Polygon', coordinates: orientedRect(cx, cy, ux, uy, -1.5, 1.5, -10.5, 10.5) },
      });
      // Coping ledge across the top of the portal
      features.push({
        type: 'Feature',
        properties: { part: 'portal-coping', base: 9.6, height: 10.3 },
        geometry: { type: 'Polygon', coordinates: orientedRect(cx, cy, ux, uy, -1.85, 1.85, -10.8, 10.8) },
      });
      // Dark recessed bore right behind the portal arch
      features.push({
        type: 'Feature',
        properties: { part: 'portal-bore', base: 0, height: 6.3 },
        geometry: { type: 'Polygon', coordinates: orientedRect(cx, cy, ux, uy, 1.4, 4.2, -4.8, 4.8) },
      });
    }
  }

  return { type: 'FeatureCollection', features };
}

function loadTrackProfile() {
  if (!ride.profilePromise) {
    const gen = ride.pathGeneration;
    const stale = () => gen !== ride.pathGeneration;
    ride.profilePromise = sampleGroundProfile()
      .then(async (ground) => {
        if (stale()) return;
        ride.ground = Float64Array.from(ground, (v) => (Number.isFinite(v) ? v : 0));
        ride.profile = buildTrackProfile(ground);
        if (HAS_DECK_3D) {
          ride.bridgeMeshes = await buildBridgeMeshes({
            structures: ride.structures,
            overbridges: ride.overbridges,
            trackAt,
            groundAt,
            pointAt,
            total: ride.total,
            sampleElevations,
            exaggeration: TERRAIN_EXAGGERATION,
            raisedDeckMin: RAISED_DECK_MIN,
          });
          if (stale()) return;
          ride.decks = EMPTY_FC;
          treesController?.refresh();
        } else {
          ride.decks = await buildDecks();
          if (stale()) return;
        }
        if (ride.active) {
          map.setCenterClampedToGround(false);
          // If the layers aren't there (basemap mid-switch), style.load adds them with the decks
          const deckSrc = map.getSource('ride-decks');
          if (deckSrc) deckSrc.setData(ride.decks);
          try { placeCamera(null); } catch (err) { /* style mid-reload; next frame catches up */ }
        }
      })
      .catch((err) => {
        // Fall back to following the ground, as before
        console.warn('Track profile unavailable:', err);
        if (!stale()) ride.profilePromise = null;
      });
  }
  return ride.profilePromise;
}

function pointAt(d) {
  const { path, cum } = ride;
  if (d <= 0) return path[0];
  if (d >= ride.total) return path[path.length - 1];
  let lo = 0;
  let hi = cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= d) lo = mid; else hi = mid;
  }
  const t = (d - cum[lo]) / (cum[hi] - cum[lo] || 1);
  return [path[lo][0] + (path[hi][0] - path[lo][0]) * t, path[lo][1] + (path[hi][1] - path[lo][1]) * t];
}

function bearingOf(a, b) {
  return (Math.atan2((b[0] - a[0]) * KX, (b[1] - a[1]) * KY) * 180) / Math.PI;
}

function angleDelta(target, current) {
  return ((target - current + 540) % 360) - 180;
}

async function enableTerrain() {
  if (!surfaceTerrainChecked) {
    await displayTerrainReady;
    if (!state.terrain && !ride.active) return; // switched off while we waited
  }
  if (ride.styleSwitching || !map.style) return;
  const terrainUrl = activeTerrainUrl();
  try {
    // If toggling between LiDAR PMTiles and Mapterhorn bare ground, replace DEM sources cleanly
    if (map.getSource('terrain-dem') && map._terrainUrl !== terrainUrl) {
      if (map.getLayer('ride-hillshade')) map.removeLayer('ride-hillshade');
      map.setTerrain(null);
      if (map.getSource('terrain-dem')) map.removeSource('terrain-dem');
      if (map.getSource('terrain-hillshade')) map.removeSource('terrain-hillshade');
    }

    if (!map.getSource('terrain-dem')) {
      map.addSource('terrain-dem', {
        type: 'raster-dem',
        url: terrainUrl,
        tileSize: 512,
        encoding: 'terrarium',
      });
    }
    map._terrainUrl = terrainUrl;
    map.setTerrain({ source: 'terrain-dem', exaggeration: TERRAIN_EXAGGERATION });
    if (ride.active && ride.profile) map.setCenterClampedToGround(false);

    // Separate DEM source for hillshade avoids tile-cache contention with 3D terrain
    if (!map.getSource('terrain-hillshade')) {
      map.addSource('terrain-hillshade', {
        type: 'raster-dem',
        url: terrainUrl,
        tileSize: 512,
        encoding: 'terrarium',
      });
    }
    if (!map.getLayer('ride-hillshade')) {
      const beforeId = map.getLayer('satellite-buildings-3d')
        ? 'satellite-buildings-3d'
        : map.getLayer('route-casing')
          ? 'route-casing'
          : map.getLayer('landscaping-fill')
            ? 'landscaping-fill'
            : undefined;
      map.addLayer(
        {
          id: 'ride-hillshade',
          type: 'hillshade',
          source: 'terrain-hillshade',
          paint: {
            'hillshade-illumination-direction': 315,
            'hillshade-exaggeration': state.styleKey === 'satellite' ? 0.28 : 0.45,
            'hillshade-shadow-color': '#334155',
            'hillshade-highlight-color': '#ffffff',
          },
        },
        beforeId,
      );
    }

    if (typeof map.setSky === 'function') {
      map.setSky({
        'sky-color': '#7ec0f5',
        'horizon-color': '#cfe4f8',
        'fog-color': '#cfe4f8',
        'sky-horizon-blend': 0.5,
        'horizon-fog-blend': 0.8,
        'fog-ground-blend': 1.0,
      });
    }
  } catch (err) {
    console.warn('3D terrain unavailable:', err);
  }
}

function disableTerrain() {
  try {
    if (map.getLayer('ride-hillshade')) map.removeLayer('ride-hillshade');
    map.setTerrain(null);
    if (typeof map.setSky === 'function') map.setSky(undefined);
  } catch (err) {
    /* style may be mid-reload */
  }
}

const EMPTY_FC = { type: 'FeatureCollection', features: [] };

function syncLandmarksFilter() {
  if (!map.getLayer('ride-landmarks')) return;
  // When deck.gl is active, Clifton Suspension Bridge (lm === 'csb') is drawn as a
  // smooth true-3D mesh in bridges.js instead of terrain-anchored fill-extrusion.
  // Temple Meads and Ashton Gate sit cleanly on bare-ground terrain unless raw
  // LiDAR building mounds are active.
  const lidarBuildingsActive = usingLidarBuildingMesh();
  if (HAS_DECK_3D) {
    map.setFilter(
      'ride-landmarks',
      lidarBuildingsActive ? ['==', ['get', 'lm'], '__none__'] : ['!=', ['get', 'lm'], 'csb'],
    );
  } else {
    map.setFilter('ride-landmarks', lidarBuildingsActive ? ['==', ['get', 'ref'], 'deck'] : null);
  }
}

function ensureLandmarksLayer() {
  if (!map.getSource('ride-landmarks')) {
    map.addSource('ride-landmarks', { type: 'geojson', data: ride.landmarks || EMPTY_FC });
  } else if (ride.landmarks) {
    map.getSource('ride-landmarks').setData(ride.landmarks);
  }
  if (!map.getLayer('ride-landmarks')) {
    map.addLayer({
      id: 'ride-landmarks',
      type: 'fill-extrusion',
      source: 'ride-landmarks',
      paint: {
        'fill-extrusion-color': ['get', 'color'],
        'fill-extrusion-base': ['get', 'base'],
        'fill-extrusion-height': ['get', 'height'],
        'fill-extrusion-vertical-gradient': true,
      },
    });
  }
  syncLandmarksFilter();
  syncLayerVisibility();
}

function loadLandmarksIfNeeded() {
  if (!ride.landmarksPromise) {
    ride.landmarksPromise = loadLandmarks()
      .then((fc) => {
        ride.landmarks = fc;
        const src = map.getSource('ride-landmarks');
        if (src) src.setData(fc);
      })
      .catch((err) => {
        console.warn('3D landmarks unavailable:', err);
        ride.landmarksPromise = null;
      });
  }
  return ride.landmarksPromise;
}

function sync3dControls() {
  const in3d = Boolean(ride.active || state.tilted || state.terrain);
  const tiltBtn = document.getElementById('btn-tilt');
  if (tiltBtn) {
    tiltBtn.setAttribute('aria-pressed', String(in3d));
    tiltBtn.textContent = in3d ? 'Back to 2D' : '3D View';
  }
  const hasLidar = Boolean(HAS_DECK_3D || !surfaceTerrainChecked || surfaceTerrainUrl);
  // The LiDAR and models switches only matter when there's something 3D to show
  const lidarRow = document.getElementById('lidar-row');
  if (lidarRow) lidarRow.hidden = !(in3d && hasLidar);
  const lidarInput = document.getElementById('toggle-lidar');
  if (lidarInput) lidarInput.checked = Boolean(state.lidar && hasLidar);
  const lidarBtn = document.getElementById('ride-lidar');
  if (lidarBtn) {
    lidarBtn.hidden = !hasLidar;
    lidarBtn.setAttribute('aria-pressed', String(Boolean(state.lidar && hasLidar)));
  }
  const modelsRow = document.getElementById('models-row');
  if (modelsRow) modelsRow.hidden = !(ride.active || state.terrain);
  syncLandmarksFilter();
  syncLayerVisibility();
}

function setLidarEnabled(enabled) {
  state.lidar = Boolean(enabled);
  sync3dControls();
  if ((state.terrain || ride.active) && !ride.styleSwitching) {
    enableTerrain();
  }
  treesController?.refresh();
}

function setTerrainEnabled(enabled, { deferMount = false } = {}) {
  state.terrain = Boolean(enabled);
  if (state.terrain) {
    if (!deferMount) {
      enableTerrain();
      if (state.layerVisibility.models) {
        ensureLandmarksLayer();
        loadLandmarksIfNeeded();
      }
    }
    if (HAS_DECK_3D && !ride.profilePromise && prepareRide()) {
      loadTrackProfile();
    }
  } else {
    disableTerrain();
    if (!ride.active) {
      if (map.getLayer('ride-landmarks')) map.removeLayer('ride-landmarks');
      if (map.getSource('ride-landmarks')) map.removeSource('ride-landmarks');
    }
  }
  sync3dControls();
  if (typeof treesController !== 'undefined' && treesController) {
    treesController.refresh();
  }
}

function ensureRideLayers() {
  const data = { type: 'Feature', geometry: { type: 'Point', coordinates: pointAt(ride.d) }, properties: {} };
  if (!map.getSource('ride-train')) {
    map.addSource('ride-train', { type: 'geojson', data });
  }
  if (!map.getSource('ride-train-3d')) {
    map.addSource('ride-train-3d', { type: 'geojson', data: EMPTY_FC });
  }
  if (!map.getSource('ride-decks')) {
    map.addSource('ride-decks', { type: 'geojson', data: ride.decks || EMPTY_FC });
  } else if (ride.decks) {
    map.getSource('ride-decks').setData(ride.decks);
  }
  // Railway bridges, road/footbridge overbridges, and stone tunnel portals
  if (!map.getLayer('ride-decks')) {
    map.addLayer({
      id: 'ride-decks',
      type: 'fill-extrusion',
      source: 'ride-decks',
      paint: {
        'fill-extrusion-color': [
          'match', ['get', 'part'],
          'pier', '#8b8177',
          'over-deck', '#475569',
          'over-foot', '#0f766e',
          'over-parapet', '#cbd5e1',
          'over-abutment', '#78716c',
          'portal-wall', '#78716c',
          'portal-coping', '#a8a29e',
          'portal-bore', '#181412',
          '#a8a29e',
        ],
        'fill-extrusion-base': ['get', 'base'],
        'fill-extrusion-height': ['get', 'height'],
        'fill-extrusion-opacity': 0.96,
        'fill-extrusion-vertical-gradient': true,
      },
    });
  }
  ensureLandmarksLayer();
  // The train itself when it is up on a bridge (a flat circle would sink into the valley)
  if (!map.getLayer('ride-train-3d')) {
    map.addLayer({
      id: 'ride-train-3d',
      type: 'fill-extrusion',
      source: 'ride-train-3d',
      paint: {
        'fill-extrusion-color': '#c8102e',
        'fill-extrusion-base': ['get', 'base'],
        'fill-extrusion-height': ['get', 'height'],
      },
    });
  }
  if (!map.getLayer('ride-train')) {
    map._rideTrainLook = null;
    map.addLayer({
      id: 'ride-train',
      type: 'circle',
      source: 'ride-train',
      paint: {
        'circle-radius': 7,
        'circle-color': '#c8102e',
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 3,
        'circle-pitch-alignment': 'map',
      },
    });
  }
  syncLayerVisibility();
}

function removeRideLayers() {
  for (const id of ['ride-train', 'ride-train-3d', 'ride-decks', 'ride-landmarks']) {
    if (map.getLayer(id)) map.removeLayer(id);
    if (map.getSource(id)) map.removeSource(id);
  }
}

// Where the train is: on the ground, up on a bridge deck, or in a tunnel
function updateTrain(here) {
  const span = structureAt(ride.d);
  const lift = ride.profile ? (trackAt(ride.d) - groundAt(ride.d)) * TERRAIN_EXAGGERATION : 0;
  const onDeck = !!(span && !span.tunnel && ride.profile && lift > 1.5);
  const inTunnel = !!(span && span.tunnel);
  const cab = ride.view === 'cab';

  const src = map.getSource('ride-train');
  if (src) src.setData({ type: 'Feature', geometry: { type: 'Point', coordinates: here }, properties: {} });
  const look = `${cab || onDeck ? 'none' : 'visible'}|${inTunnel}`;
  if (map.getLayer('ride-train') && map._rideTrainLook !== look) {
    map._rideTrainLook = look;
    map.setLayoutProperty('ride-train', 'visibility', cab || onDeck ? 'none' : 'visible');
    // In a tunnel the marker shows through the hill, faded
    map.setPaintProperty('ride-train', 'circle-opacity', inTunnel ? 0.55 : 1);
    map.setPaintProperty('ride-train', 'circle-stroke-opacity', inTunnel ? 0.7 : 1);
  }
  const src3d = map.getSource('ride-train-3d');
  if (src3d && (onDeck || ride.trainWasUp)) {
    ride.trainWasUp = onDeck && !cab;
    src3d.setData(onDeck && !cab ? {
      type: 'Feature',
      properties: { base: lift + 0.4, height: lift + 4.2 },
      geometry: { type: 'Polygon', coordinates: trackRect(Math.max(0, ride.d - 12), Math.min(ride.total, ride.d + 12), 2.2) },
    } : EMPTY_FC);
  }
  updateTunnelView(cab);
  updateUnderpassView(cab);
}

// --- Cab view tunnel & road-underpass overlays -----------------------------
const SVG_NS = 'http://www.w3.org/2000/svg';
let tunnelSvgReady = false;
const tunnelRingEls = [];
const tunnelSleeperEls = [];

function initTunnelSvg() {
  if (tunnelSvgReady) return;
  const ringsGroup = document.getElementById('tunnel-rings');
  const sleepersGroup = document.getElementById('tunnel-sleepers');
  if (!ringsGroup || !sleepersGroup) return;
  tunnelSvgReady = true;

  for (let i = 0; i < 6; i++) {
    const path = document.createElementNS(SVG_NS, 'path');
    // Horseshoe tunnel arch centred around vanishing point (500, 338)
    path.setAttribute('d', 'M -135,120 L -135,-36 A 135,128 0 0 1 135,-36 L 135,120');
    ringsGroup.appendChild(path);
    tunnelRingEls.push(path);
  }
  for (let i = 0; i < 8; i++) {
    const line = document.createElementNS(SVG_NS, 'line');
    sleepersGroup.appendChild(line);
    tunnelSleeperEls.push(line);
  }
}

function activeTunnelWindow(d) {
  return ride.structures.find(
    (s) => s.tunnel && d >= s.from - TUNNEL_ENTRY_LEAD && d <= s.to + TUNNEL_ENTRY_LEAD + 2,
  ) || null;
}

// Cab view: arched tunnel interior with moving perspective ribs & growing daylight portal
function updateTunnelView(cab) {
  const el = document.getElementById('ride-tunnel');
  if (!el) return;
  const tun = cab ? activeTunnelWindow(ride.d) : null;
  if (!tun) {
    el.hidden = true;
    el.style.opacity = '0';
    return;
  }

  initTunnelSvg();
  const enterT = (ride.d - (tun.from - TUNNEL_ENTRY_LEAD)) / TUNNEL_FADE_SPAN;
  const exitT = ((tun.to + TUNNEL_ENTRY_LEAD + 2) - ride.d) / TUNNEL_FADE_SPAN;
  const opacity = Math.max(0, Math.min(1, enterT, exitT));

  el.hidden = opacity <= 0.005;
  el.style.opacity = opacity.toFixed(3);
  if (el.hidden) return;

  const len = Math.max(1, tun.to - tun.from);
  const remaining = Math.max(0, tun.to - ride.d);
  const nameEl = el.querySelector('.ride-tunnel-name');
  const metaEl = el.querySelector('.ride-tunnel-meta');
  if (nameEl) nameEl.textContent = tun.name;
  if (metaEl) {
    metaEl.textContent = remaining > 15 ? `${Math.round(remaining / 10) * 10} m to exit` : 'Exiting tunnel';
  }

  // Far daylight portal grows smoothly as the train nears the exit
  const portal = document.getElementById('tunnel-portal');
  if (portal) {
    const approachRange = Math.min(len, 220);
    const nearExit = Math.max(0, Math.min(1, 1 - remaining / approachRange));
    const scale = 0.14 + 2.6 * Math.pow(nearExit, 2.3);
    portal.setAttribute('transform', `translate(500 338) scale(${scale.toFixed(3)})`);
    portal.style.opacity = (0.35 + 0.65 * Math.pow(nearExit, 0.8)).toFixed(3);
  }

  // Arched masonry ribs & track sleepers scroll in lockstep with ride.d (frozen if reduced motion)
  const phase = reducedMotion.matches
    ? 0.5
    : (((ride.d % TUNNEL_RING_SPACING) + TUNNEL_RING_SPACING) % TUNNEL_RING_SPACING) / TUNNEL_RING_SPACING;

  for (let i = 0; i < tunnelRingEls.length; i++) {
    const z = i + (1 - phase);
    const s = 1 / (0.2 + z * 0.44);
    const ring = tunnelRingEls[i];
    ring.setAttribute('transform', `translate(500 338) scale(${s.toFixed(3)})`);
    ring.setAttribute('stroke', i % 2 === 0 ? '#5c4b3c' : '#4a3c30');
    ring.setAttribute('stroke-width', (16 / Math.max(0.5, s * 0.6)).toFixed(1));
    ring.setAttribute('opacity', Math.max(0.06, Math.min(0.62, 0.68 - z * 0.11)).toFixed(3));
  }

  const sleeperSpacing = 8;
  const sPhase = reducedMotion.matches
    ? 0.5
    : (((ride.d % sleeperSpacing) + sleeperSpacing) % sleeperSpacing) / sleeperSpacing;
  for (let i = 0; i < tunnelSleeperEls.length; i++) {
    const z = i + (1 - sPhase);
    const t = 1 / (0.32 + z * 0.46); // perspective depth factor 0..~3
    const y = 338 + Math.min(282, 282 * Math.min(1, t * 0.42));
    const frac = (y - 338) / 282;
    const halfSpan = 20 + frac * 170;
    const line = tunnelSleeperEls[i];
    line.setAttribute('x1', (500 - halfSpan).toFixed(1));
    line.setAttribute('x2', (500 + halfSpan).toFixed(1));
    line.setAttribute('y1', y.toFixed(1));
    line.setAttribute('y2', y.toFixed(1));
    line.setAttribute('stroke-width', (1.5 + frac * 7).toFixed(1));
    line.setAttribute('opacity', (0.15 + frac * 0.5).toFixed(3));
  }
}

function nearbyOverbridge(d) {
  let best = null;
  let bestDist = Infinity;
  for (const ob of ride.overbridges) {
    const delta = Math.abs(d - ob.d);
    if (delta < bestDist) {
      bestDist = delta;
      best = ob;
    }
  }
  return best && bestDist <= Math.max(24, best.halfW + 16) ? best : null;
}

// Cab view: overhead soffit shadow under low road/footbridge overbridges,
// and stone-arch framing if a masonry bridge embankment bulges into the DEM
function updateUnderpassView(cab) {
  const el = document.getElementById('ride-underpass');
  if (!el) return;
  if (!cab || activeTunnelWindow(ride.d)) {
    el.hidden = true;
    el.style.setProperty('--underpass-depth', '0');
    return;
  }

  const cover = ride.profile && ride.ground ? groundAt(ride.d) - trackAt(ride.d) : 0;
  let depth = 0;
  let masonryArch = false;

  // 1. Mapped low road & footbridge overbridges (skip high viaducts like M5 at 14.5 m)
  const ob = nearbyOverbridge(ride.d);
  if (ob && ob.clearance < 10) {
    const delta = Math.abs(ride.d - ob.d);
    const inner = ob.halfW + 2;
    const outer = inner + 14;
    if (delta <= outer) {
      const t = delta <= inner ? 1 : 1 - (delta - inner) / (outer - inner);
      depth = Math.max(depth, t * t * (3 - 2 * t));
      if (cover > 2.0) masonryArch = true;
    }
  }

  // 2. Unmapped masonry bridge / rock arch baked into DEM (e.g. Avon Gorge trail bridge)
  if (cover > 2.2) {
    const moundDepth = Math.min(1, (cover - 2.2) / 2.2);
    if (moundDepth > depth) {
      depth = moundDepth;
      masonryArch = true;
    }
  }

  el.hidden = depth <= 0.01;
  el.classList.toggle('is-masonry-arch', masonryArch);
  el.style.setProperty('--underpass-depth', depth.toFixed(3));
  el.style.setProperty('--underpass-center', masonryArch ? '0.62' : '0.16');
}

function formatKm(m) {
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;
}

function updateRideUi() {
  const nowEl = document.getElementById('ride-now');
  const nextEl = document.getElementById('ride-next');
  const progress = document.getElementById('ride-progress');
  const playBtn = document.getElementById('ride-play');

  const inSpan = ride.spans.find((s) => ride.d >= s.from && ride.d <= s.to);
  const underOb = !inSpan ? nearbyOverbridge(ride.d) : null;
  let now;
  const termini = rideTermini();
  if (ride.d >= ride.total - 1) now = `Arrived at ${termini.to}`;
  else if (inSpan) now = `${inSpan.tunnel ? 'In' : 'Crossing'} ${inSpan.name}`;
  else if (underOb) now = `Passing under ${underOb.name}`;
  else {
    const near = ride.stops.find((s) => Math.abs(s.d - ride.d) < 250);
    const passed = [...ride.stops].reverse().find((s) => s.d <= ride.d);
    now = near ? `Passing ${near.name}` : `After ${passed ? passed.name : termini.fromShort}`;
  }
  if (ride.d < 30) now = `Leaving ${termini.from}`;
  nowEl.textContent = now;

  const next = ride.stops.find((s) => s.d > ride.d + 250);
  nextEl.textContent = next ? `Next: ${next.name} · ${formatKm(next.d - ride.d)}` : `${formatKm(ride.total)} from ${termini.fromShort}`;
  progress.value = String(Math.round((ride.d / ride.total) * 1000));
  progress.setAttribute('aria-valuetext', `${formatKm(ride.d)} of ${formatKm(ride.total)}`);

  playBtn.setAttribute('aria-label', ride.playing ? 'Pause' : 'Play');
  playBtn.dataset.state = ride.playing ? 'playing' : 'paused';
  updateGoogleMapsLink();
}

function googleMaps3dUrl() {
  const c = map.getCenter();
  const lat = c.lat.toFixed(6);
  const lng = c.lng.toFixed(6);
  const dist = Math.round(Math.max(150, Math.min(2500, distanceForZoom(map.getZoom()) * 1.6)));
  const heading = (((map.getBearing() % 360) + 360) % 360).toFixed(1);
  const tilt = Math.min(70, Math.max(45, map.getPitch() || 55)).toFixed(1);
  return `https://www.google.com/maps/@${lat},${lng},${dist}a,35y,${heading}h,${tilt}t/data=!3m1!1e3`;
}

function updateGoogleMapsLink() {
  const el = document.getElementById('ride-gmaps');
  if (!el) return;
  const show = Boolean(
    (ride.active && !ride.playing) || (!ride.active && state.styleKey === 'satellite'),
  );
  el.parentElement?.classList.toggle('is-outside-ride', !ride.active);
  el.hidden = !show;
  if (show) {
    el.href = googleMaps3dUrl();
  }
}

function cameraToCenterPx() {
  const t = map.transform;
  if (t && Number.isFinite(t.cameraToCenterDistance) && t.cameraToCenterDistance > 0) {
    return t.cameraToCenterDistance;
  }
  const h = map.getCanvas()?.clientHeight || window.innerHeight || 800;
  return h * 1.5;
}

function zoomForDistance(distMetres) {
  const z = Math.log2((WORLD_CIRC_AT_LAT * cameraToCenterPx()) / (512 * distMetres));
  return Math.max(12, Math.min(20.9, z));
}

function distanceForZoom(zoom) {
  return (WORLD_CIRC_AT_LAT * cameraToCenterPx()) / (512 * (2 ** zoom));
}

function queryTerrain(lngLat) {
  if (typeof map.queryTerrainElevation !== 'function') return null;
  const e = map.queryTerrainElevation(lngLat);
  return Number.isFinite(e) ? e : null;
}

function wrapAngle180(deg) {
  return ((((deg + 180) % 360) + 360) % 360) - 180;
}

const CAB_EYE_HEIGHT = 13.3; // eye height above rails (m, = 85 * cos(81°))
const CAB_PITCH_MIN = 55;
const CAB_PITCH_MAX = 85;
const CAB_LOOK_PITCH_MIN = CAB_PITCH_MIN - RIDE_CAMERAS.cab.pitch; // -26°
const CAB_LOOK_PITCH_MAX = CAB_PITCH_MAX - RIDE_CAMERAS.cab.pitch; // +4°

function isLookingOffCenter() {
  return Math.abs(ride.lookYaw) > 3 || Math.abs(ride.lookPitch) > 1.5;
}

function updateLookUi() {
  const btn = document.getElementById('ride-recenter');
  const label = document.getElementById('ride-recenter-label');
  const hint = document.getElementById('ride-look-hint');
  const inCab = Boolean(ride.active && ride.view === 'cab');
  const offCenter = inCab && isLookingOffCenter();

  if (btn) {
    btn.hidden = !offCenter;
    if (offCenter && label) {
      const yaw = Math.round(ride.lookYaw);
      const absYaw = Math.abs(yaw);
      let dir;
      if (absYaw >= 145) dir = 'Looking back';
      else if (absYaw >= 8) dir = `Looking ${yaw < 0 ? 'left' : 'right'} ${absYaw}°`;
      else dir = ride.lookPitch > 0 ? 'Looking up' : 'Looking down';
      label.textContent = `${dir} · Recenter`;
    }
  }
  if (hint && (!inCab || ride.hasLooked || offCenter)) {
    hint.hidden = true;
  }
}

function showCabLookHint() {
  const hint = document.getElementById('ride-look-hint');
  if (!hint) return;
  clearTimeout(ride.lookHintTimer);
  if (ride.active && ride.view === 'cab' && !ride.hasLooked && !isLookingOffCenter()) {
    hint.hidden = false;
    ride.lookHintTimer = setTimeout(() => { hint.hidden = true; }, 6500);
  } else {
    hint.hidden = true;
  }
}

function syncCabLookMode() {
  const cabLook = Boolean(ride.active && ride.view === 'cab');
  const mapEl = document.getElementById('map');
  if (mapEl) {
    mapEl.classList.toggle('is-cab-look', cabLook);
    if (!cabLook) mapEl.classList.remove('is-cab-dragging');
  }
  if (cabLook) {
    map.dragPan.disable();
    map.dragRotate.disable();
    map.doubleClickZoom.disable();
  } else {
    map.dragPan.enable();
    map.dragRotate.enable();
    map.doubleClickZoom.enable();
  }
  updateLookUi();
}

function recenterCabView({ instant = false } = {}) {
  if (!isLookingOffCenter() && ride.lookYaw === 0 && ride.lookPitch === 0) return;
  if (instant || reducedMotion.matches) {
    ride.lookYaw = 0;
    ride.lookPitch = 0;
    ride.recentering = false;
    if (ride.active) placeCamera(0);
    else updateLookUi();
  } else {
    ride.recentering = true;
    ensureRideLoop();
  }
}

// Compute the vertical lift (m) needed so neither the camera eye (including its
// lateral near-plane frustum) nor the open-air sightline clips into gorge cliffs.
function terrainLiftNeeded(center, baseCenterZ, bearingDeg, pitchDeg, distM, cab, lookingSideways = false) {
  if (cab && activeTunnelWindow(ride.d)) return 0;
  const brgRad = (bearingDeg * Math.PI) / 180;
  const pitchRad = (pitchDeg * Math.PI) / 180;
  const horiz = distM * Math.sin(pitchRad);
  const vert = distM * Math.cos(pitchRad);
  const sinB = Math.sin(brgRad);
  const cosB = Math.cos(brgRad);
  const eyeLng = center[0] - (sinB * horiz) / KX;
  const eyeLat = center[1] - (cosB * horiz) / KY;
  const rx = cosB;
  const ry = -sinB;

  // Don't let the hillside above an upcoming tunnel kick the camera up over the hill
  const nextTun = ride.structures.find((s) => s.tunnel && s.from > ride.d - 2);
  const openRayLimit = nextTun ? Math.max(0, nextTun.from - 6 - ride.d) : Infinity;

  const samples = [
    [0, 0, cab ? 6.5 : 10.0],
    [0, -6, cab ? 5.0 : 8.0],
    [0, 6, cab ? 5.0 : 8.0],
    [0, -12, cab ? 3.5 : 6.0],
    [0, 12, cab ? 3.5 : 6.0],
  ];
  // Only check far sightline when facing down the track; looking sideways at a gorge
  // cliff should keep the cab on the rails rather than lifting onto the cliff top.
  if (cab && !lookingSideways) {
    for (const [t, margin] of [[0.2, 5.0], [0.4, 4.0], [0.6, 3.0], [0.8, 2.0]]) {
      if (t * horiz < openRayLimit) {
        samples.push([t, 0, margin]);
        samples.push([t, -4, margin - 1]);
        samples.push([t, 4, margin - 1]);
      }
    }
  }

  let needed = 0;
  for (const [t, latOff, margin] of samples) {
    const lng = eyeLng + (center[0] - eyeLng) * t + (rx * latOff) / KX;
    const lat = eyeLat + (center[1] - eyeLat) * t + (ry * latOff) / KY;
    const tz = queryTerrain([lng, lat]);
    if (tz === null) continue;
    const rayZ = baseCenterZ + vert * (1 - t);
    const deficit = (tz + margin) - rayZ;
    if (deficit > needed) needed = deficit;
  }
  return needed;
}

function placeCamera(dt) {
  if (ride.styleSwitching || !map.style) {
    updateRideUi();
    return;
  }
  const cam = RIDE_CAMERAS[ride.view] || RIDE_CAMERAS.cab;
  const cab = ride.view === 'cab';
  const here = pointAt(ride.d);

  // Compute track heading along the railway
  const lookFrom = cab ? here : pointAt(Math.max(ride.d - cam.lookBack, 0));
  const lookTo = pointAt(Math.min(ride.d + cam.lookTo, ride.total));
  const target = bearingOf(lookFrom, lookTo);
  if (ride.bearing === null || dt === null) ride.bearing = target;
  else ride.bearing += angleDelta(target, ride.bearing) * Math.min(1, dt * cam.turnRate);

  let center, zoom, pitch, viewBearing, baseElev, actualD;

  if (cab) {
    // Keep camera eye locked on the train cab (`here`) at CAB_EYE_HEIGHT above the rails
    // while pivoting viewBearing & viewPitch freely around the cab.
    viewBearing = ride.bearing + ride.lookYaw;
    const desiredPitch = Math.max(CAB_PITCH_MIN, Math.min(CAB_PITCH_MAX, cam.pitch + ride.lookPitch));
    const desiredPitchRad = (desiredPitch * Math.PI) / 180;
    const targetD = Math.max(24, Math.min(115, CAB_EYE_HEIGHT / Math.cos(desiredPitchRad)));
    zoom = zoomForDistance(targetD);
    actualD = distanceForZoom(zoom);
    const horiz = actualD * Math.sin(desiredPitchRad);
    const vert = actualD * Math.cos(desiredPitchRad);
    const brgRad = (viewBearing * Math.PI) / 180;

    // Project center `horiz` ahead from `here` along `viewBearing` so the eye sits right at `here`
    const lookingForward = Math.abs(ride.lookYaw) < 2 && Math.abs(ride.lookPitch) < 0.5;
    if (lookingForward) {
      const centreD = ride.d >= ride.total - horiz ? ride.d : Math.min(ride.d + horiz, ride.total);
      center = centreD === ride.d ? here : pointAt(centreD);
    } else {
      center = [
        here[0] + (Math.sin(brgRad) * horiz) / KX,
        here[1] + (Math.cos(brgRad) * horiz) / KY,
      ];
    }

    const trackZ = ride.profile ? trackAt(ride.d) * TERRAIN_EXAGGERATION : null;
    // Keep eye height constant at trackZ + CAB_EYE_HEIGHT even when tilting up toward 85°
    baseElev = trackZ !== null ? trackZ + (CAB_EYE_HEIGHT - vert) : null;
    const lookingSideways = Math.abs(ride.lookYaw) > 25;
    const rawLift = baseElev !== null
      ? terrainLiftNeeded(center, baseElev, viewBearing, desiredPitch, actualD, true, lookingSideways)
      : 0;

    if (dt === null) ride.camLift = rawLift;
    else if (rawLift >= ride.camLift) ride.camLift = rawLift;
    else ride.camLift += (rawLift - ride.camLift) * Math.min(1, dt * 2.5);

    pitch = ride.camLift > 1 && Math.abs(ride.lookPitch) < 0.5
      ? Math.max(73, desiredPitch - ride.camLift * 0.25)
      : desiredPitch;
  } else {
    zoom = cam.zoom;
    actualD = distanceForZoom(zoom);
    pitch = cam.pitch;
    viewBearing = ride.bearing;
    const centreD = ride.d >= ride.total - cam.ahead ? ride.d : Math.min(ride.d + cam.ahead, ride.total);
    center = centreD === ride.d ? here : pointAt(centreD);
    baseElev = ride.profile ? trackAt(centreD) * TERRAIN_EXAGGERATION : null;
    const rawLift = baseElev !== null
      ? terrainLiftNeeded(center, baseElev, viewBearing, pitch, actualD, false, false)
      : 0;
    if (dt === null) ride.camLift = rawLift;
    else if (rawLift >= ride.camLift) ride.camLift = rawLift;
    else ride.camLift += (rawLift - ride.camLift) * Math.min(1, dt * 2.5);
  }

  const camera = {
    center,
    zoom,
    pitch,
    bearing: viewBearing,
  };
  // Aim at track level (+ any terrain clearance lift) rather than raw ground
  try {
    if (baseElev !== null && !map.getCenterClampedToGround()) {
      camera.elevation = baseElev + ride.camLift;
    }
    map.jumpTo(camera);
    updateTrain(here);
  } catch (err) {
    /* style may still be mid-reload; next frame or style.load catches up */
  }
  updateLookUi();
  updateRideUi();
}

function ensureRideLoop() {
  if (!ride.active) return;
  if (!ride.raf) {
    ride.last = 0;
    ride.raf = requestAnimationFrame(rideFrame);
  }
}

function rideFrame(ts) {
  ride.raf = 0;
  if (!ride.active) return;
  // Schedule next frame first so any transient MapLibre style error can never kill the loop
  ride.raf = requestAnimationFrame(rideFrame);
  if (ride.styleSwitching) {
    ride.last = ts;
    return;
  }
  const dt = ride.last ? Math.min((ts - ride.last) / 1000, 0.1) : 0;
  ride.last = ts;
  let moved = false;
  if (ride.recentering) {
    const k = Math.min(1, dt * 7);
    ride.lookYaw += (0 - ride.lookYaw) * k;
    ride.lookPitch += (0 - ride.lookPitch) * k;
    if (Math.abs(ride.lookYaw) < 0.25 && Math.abs(ride.lookPitch) < 0.15) {
      ride.lookYaw = 0;
      ride.lookPitch = 0;
      ride.recentering = false;
    }
    moved = true;
  }
  if (ride.playing) {
    const pace = ride.speeds ? lineSpeedAt(ride.d) * ride.timeScale : ride.total / RIDE_BASE_SECONDS;
    ride.d += pace * ride.speed * dt;
    if (ride.d >= ride.total) {
      ride.d = ride.total;
      ride.playing = false;
    }
    moved = true;
  }
  if (moved) placeCamera(dt);
  updateSpeedo(dt);
}

function playRide() {
  if (!ride.active) return;
  if (ride.d >= ride.total) ride.d = 0;
  ride.playing = true;
  ride.last = 0;
  ensureRideLoop();
  updateRideUi();
}

function pauseRide() {
  ride.playing = false;
  updateRideUi();
}

function setBasemapStyle(styleKey, { userInitiated = false } = {}) {
  if (!OPENFREEMAP_STYLES[styleKey] || styleKey === state.styleKey) return false;
  if (userInitiated && ride.active) {
    // Respect explicit mid-ride basemap choice instead of reverting on exit
    ride.restoreStyle = null;
  }
  state.styleKey = styleKey;
  state.styleGeneration += 1;
  document.querySelectorAll('.chip-btn[data-style]').forEach((b) => {
    const active = b.dataset.style === styleKey;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', String(active));
  });
  // Drop terrain *before* swapping styles. Once setStyle starts, setTerrain(null) is
  // refused ("style not done loading"), leaving terrain attached to a style whose
  // shaders are gone; the next camera move then throws inside MapLibre's render
  // queue and the map stops drawing for good. style.load re-adds terrain when needed.
  if (map.getTerrain()) disableTerrain();
  // Disable style diffing so MapLibre cleanly resets and reliably fires `style.load`
  ride.styleSwitching = true;
  map.setStyle(OPENFREEMAP_STYLES[styleKey], { diff: false });
  updateGoogleMapsLink();
  return true;
}

function startRide({ autoplay = true, direction = null } = {}) {
  hideMobileIntro({ remember: false });
  if (direction && direction !== ride.direction) setRideDirection(direction, { keepPosition: false });
  if (!prepareRide()) return;
  syncDirectionUi();
  popup.remove();
  ride.active = true;
  ride.bearing = null;
  ride.camLift = 0;
  ride.lookYaw = 0;
  ride.lookPitch = 0;
  ride.recentering = false;
  if (ride.d >= ride.total) ride.d = 0;

  const viewSelect = document.getElementById('ride-view');
  if (viewSelect && RIDE_CAMERAS[viewSelect.value]) ride.view = viewSelect.value;
  const speedSelect = document.getElementById('ride-speed');
  if (speedSelect) ride.speed = Number(speedSelect.value) || 0.5;
  syncCabLookMode();
  showCabLookHint();

  const panel = document.getElementById('control-panel');
  ride.restorePanel = !panel.classList.contains('is-collapsed');
  if (ride.restorePanel) collapsePanel(false);
  document.getElementById('status-pill').hidden = true;
  document.getElementById('ride-bar').hidden = false;
  buildSpeedo();
  ride.speedoMph = 0;
  document.getElementById('ride-speedo').hidden = false;
  updateSpeedo(0);
  document.querySelectorAll('.tour-btn').forEach((b) => b.classList.remove('is-active'));

  // Default Ride to Satellite basemap, remembering the previous style to restore on exit
  ride.restoreStyle = state.styleKey !== 'satellite' ? state.styleKey : null;
  const switchedStyle = setBasemapStyle('satellite');

  setTerrainEnabled(true, { deferMount: switchedStyle });
  if (!switchedStyle) {
    ensureRideLayers();
    if (ride.profile) map.setCenterClampedToGround(false);
  }
  if (!ride.profile) loadTrackProfile();
  loadLandmarksIfNeeded();
  if (!switchedStyle) placeCamera(null);
  else updateRideUi();
  history.replaceState(null, '', `${location.pathname}${location.search}#${rideHashKey()}`);

  cancelAnimationFrame(ride.raf);
  ride.raf = 0;
  ride.last = 0;
  ensureRideLoop();
  if (autoplay) playRide(); else pauseRide();
  document.getElementById('ride-play').focus();
}

function exitRide({ flyOut = true } = {}) {
  if (!ride.active) return;
  ride.active = false;
  ride.playing = false;
  ride.lookYaw = 0;
  ride.lookPitch = 0;
  ride.recentering = false;
  clearTimeout(ride.lookHintTimer);
  state.tilted = false;
  cancelAnimationFrame(ride.raf);
  ride.raf = 0;
  ride.styleSwitching = false;
  syncCabLookMode();
  map.setCenterClampedToGround(true);
  removeRideLayers();
  setTerrainEnabled(false);
  updateTunnelView(false);
  updateUnderpassView(false);
  updateGoogleMapsLink();
  document.getElementById('ride-bar').hidden = true;
  document.getElementById('ride-speedo').hidden = true;
  document.getElementById('status-pill').hidden = false;

  const prevStyle = ride.restoreStyle;
  ride.restoreStyle = null;
  if (prevStyle && prevStyle !== state.styleKey) {
    setBasemapStyle(prevStyle);
  }

  if (ride.restorePanel && !isSmallScreen.matches) expandPanel(false);
  if (flyOut) goToTour('line', { animate: true, updateHash: true });
}

function syncModelsButton() {
  const btn = document.getElementById('ride-models');
  if (btn) btn.setAttribute('aria-pressed', String(Boolean(state.layerVisibility.models)));
}

function wireRideControls() {
  document.getElementById('btn-ride').addEventListener('click', () => startRide({ autoplay: true, direction: 'outbound' }));
  document.getElementById('btn-ride-inbound')?.addEventListener('click', () => startRide({ autoplay: true, direction: 'inbound' }));
  document.getElementById('ride-reverse')?.addEventListener('click', () => {
    setRideDirection(ride.direction === 'inbound' ? 'outbound' : 'inbound');
    updateRideUi();
  });
  document.getElementById('ride-play').addEventListener('click', () => (ride.playing ? pauseRide() : playRide()));
  document.getElementById('ride-exit').addEventListener('click', () => exitRide());
  document.getElementById('ride-lidar').addEventListener('click', () => {
    setLidarEnabled(!state.lidar);
  });
  document.getElementById('ride-models').addEventListener('click', () => {
    state.layerVisibility.models = !state.layerVisibility.models;
    setToggleInputsFromState();
    syncModelsButton();
    sync3dControls();
    if ((state.terrain || ride.active) && !ride.styleSwitching) enableTerrain();
  });
  document.getElementById('ride-view').addEventListener('change', (e) => {
    ride.view = RIDE_CAMERAS[e.target.value] ? e.target.value : 'aerial';
    ride.camLift = 0;
    ride.lookYaw = 0;
    ride.lookPitch = 0;
    ride.recentering = false;
    syncCabLookMode();
    showCabLookHint();
    if (ride.active) placeCamera(null);
  });
  document.getElementById('ride-recenter').addEventListener('click', () => {
    recenterCabView();
  });
  document.getElementById('ride-speed').addEventListener('change', (e) => {
    ride.speed = Number(e.target.value) || 0.5;
  });
  const progress = document.getElementById('ride-progress');
  progress.addEventListener('input', () => {
    if (!ride.active) return;
    ride.d = (Number(progress.value) / 1000) * ride.total;
    placeCamera(null);
  });
  // Direct drag-to-look-around in Cab view (left/right 360°, up/down) without pausing the train
  const canvas = map.getCanvas();
  const activePointers = new Set();
  let lookDrag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (!ride.active || ride.view !== 'cab') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    activePointers.add(e.pointerId);
    if (activePointers.size > 1) {
      // Multi-touch (e.g. pinch zoom): yield to MapLibre
      lookDrag = null;
      document.getElementById('map')?.classList.remove('is-cab-dragging');
      return;
    }
    lookDrag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    ride.recentering = false;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    document.getElementById('map')?.classList.add('is-cab-dragging');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!lookDrag || e.pointerId !== lookDrag.id || !ride.active || ride.view !== 'cab') return;
    const dx = e.clientX - lookDrag.x;
    const dy = e.clientY - lookDrag.y;
    lookDrag.x = e.clientX;
    lookDrag.y = e.clientY;
    if (Math.abs(dx) < 0.1 && Math.abs(dy) < 0.1) return;
    ride.hasLooked = true;
    ride.lookYaw = wrapAngle180(ride.lookYaw - dx * 0.28);
    ride.lookPitch = Math.max(CAB_LOOK_PITCH_MIN, Math.min(CAB_LOOK_PITCH_MAX, ride.lookPitch + dy * 0.14));
    placeCamera(0);
  });
  const endLookDrag = (e) => {
    activePointers.delete(e.pointerId);
    if (lookDrag && e.pointerId === lookDrag.id) {
      lookDrag = null;
      document.getElementById('map')?.classList.remove('is-cab-dragging');
    }
  };
  canvas.addEventListener('pointerup', endLookDrag);
  canvas.addEventListener('pointercancel', endLookDrag);
  canvas.addEventListener('dblclick', (e) => {
    if (!ride.active || ride.view !== 'cab') return;
    e.preventDefault();
    recenterCabView();
  });

  // In Aerial view, grabbing the map pauses so we don't fight the user
  map.on('dragstart', (e) => {
    if (ride.active && ride.view !== 'cab' && e.originalEvent) pauseRide();
  });
  // Keep the Google Maps 3D link synced when paused in Ride or exploring Satellite view
  map.on('moveend', () => {
    if ((ride.active && !ride.playing) || (!ride.active && state.styleKey === 'satellite')) {
      updateGoogleMapsLink();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (!ride.active) return;
    if (e.key === 'Escape') {
      exitRide();
      return;
    }
    if (ride.view !== 'cab') return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

    const k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
      e.preventDefault();
      ride.recentering = false;
      ride.hasLooked = true;
      ride.lookYaw = wrapAngle180(ride.lookYaw - 12);
      placeCamera(0);
    } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
      e.preventDefault();
      ride.recentering = false;
      ride.hasLooked = true;
      ride.lookYaw = wrapAngle180(ride.lookYaw + 12);
      placeCamera(0);
    } else if (k === 'ArrowUp' || k === 'w' || k === 'W') {
      e.preventDefault();
      ride.recentering = false;
      ride.hasLooked = true;
      ride.lookPitch = Math.min(CAB_LOOK_PITCH_MAX, ride.lookPitch + 2.5);
      placeCamera(0);
    } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
      e.preventDefault();
      ride.recentering = false;
      ride.hasLooked = true;
      ride.lookPitch = Math.max(CAB_LOOK_PITCH_MIN, ride.lookPitch - 4);
      placeCamera(0);
    } else if (k === 'r' || k === 'R' || k === '0') {
      e.preventDefault();
      recenterCabView();
    }
  });
}

// ==========================================================================
// UI Controls Wiring
// ==========================================================================
function wireControls() {
  // Collapse / expand panel
  document.getElementById('btn-collapse-panel').addEventListener('click', () => collapsePanel(true));
  document.getElementById('btn-expand-panel').addEventListener('click', () => expandPanel(true));

  // View mode buttons
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => applyMode(btn.dataset.mode));
  });

  // Layer switch toggles
  document.querySelectorAll('input[data-layer-group]').forEach((input) => {
    input.addEventListener('change', () => {
      state.layerVisibility[input.dataset.layerGroup] = input.checked;
      if (input.dataset.layerGroup === 'models') {
        syncModelsButton();
        if (input.checked && state.terrain) {
          ensureLandmarksLayer();
          loadLandmarksIfNeeded();
        }
        sync3dControls();
        if ((state.terrain || ride.active) && !ride.styleSwitching) enableTerrain();
      }
      syncLayerVisibility();
    });
  });

  // LiDAR surface terrain switch in side panel
  const lidarToggle = document.getElementById('toggle-lidar');
  if (lidarToggle) {
    lidarToggle.addEventListener('change', () => setLidarEnabled(lidarToggle.checked));
  }

  // Guided location tour buttons
  document.querySelectorAll('.tour-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      goToTour(btn.dataset.tour, { animate: true, updateHash: true });
      if (isSmallScreen.matches) collapsePanel(false);
    });
  });

  // Basemap style switcher (Satellite defaults to 3D; Map defaults to 2D)
  document.querySelectorAll('.chip-btn[data-style]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const styleKey = btn.dataset.style;
      const switched = setBasemapStyle(styleKey, { userInitiated: true });
      if (!switched || ride.active) return;
      if (styleKey === 'satellite') {
        state.tilted = true;
        setTerrainEnabled(true, { deferMount: true });
        if (map.getPitch() < 20) {
          const opts = { pitch: 52, bearing: map.getBearing() || -18 };
          if (reducedMotion.matches) map.jumpTo(opts);
          else map.easeTo({ ...opts, duration: 650 });
        }
      } else if (state.terrain || state.tilted) {
        state.tilted = false;
        setTerrainEnabled(false);
        const opts = { pitch: 0, bearing: 0 };
        if (reducedMotion.matches) map.jumpTo(opts);
        else map.easeTo({ ...opts, duration: 600 });
      }
    });
  });

  // 3D View / Back to 2D toggle button
  const tiltBtn = document.getElementById('btn-tilt');
  tiltBtn.addEventListener('click', () => {
    const in3d = Boolean(ride.active || state.tilted || state.terrain);
    if (in3d) {
      if (ride.active) exitRide({ flyOut: false });
      state.tilted = false;
      setTerrainEnabled(false);
      const opts = { pitch: 0, bearing: 0 };
      if (reducedMotion.matches) map.jumpTo(opts);
      else map.easeTo({ ...opts, duration: 600 });
    } else {
      state.tilted = true;
      setTerrainEnabled(true);
      const opts = { pitch: 52, bearing: -18 };
      if (reducedMotion.matches) map.jumpTo(opts);
      else map.easeTo({ ...opts, duration: 650 });
    }
  });

  // Sources & Notes native <dialog>
  const sourcesBtn = document.getElementById('btn-sources');
  const sourcesDialog = document.getElementById('sources-dialog');
  sourcesBtn.addEventListener('click', () => {
    sourcesDialog.showModal();
  });
}

// ==========================================================================
// Bootstrap
// ==========================================================================
wireControls();

// On phones the panel would cover the map, so start with it closed
if (isSmallScreen.matches) collapsePanel(false);

setStatus(document.getElementById('status-text')?.textContent || '');

// "Spotted something wrong?" line in Sources & Notes: shown once a link is filled in
(() => {
  const line = document.getElementById('feedback-line');
  const url = line?.dataset.url?.trim();
  if (!line || !url) return;
  document.getElementById('feedback-link').href = url;
  line.hidden = false;
})();

// Phones open on a bare map, so show a short intro card (title + "unofficial") first
const INTRO_KEY = 'portishead-intro-dismissed';
function hideMobileIntro({ remember = true } = {}) {
  const intro = document.getElementById('mobile-intro');
  if (!intro || intro.hidden) return;
  intro.hidden = true;
  document.getElementById('status-pill').classList.remove('is-behind-intro');
  if (remember) { try { localStorage.setItem(INTRO_KEY, '1'); } catch (err) { /* storage blocked */ } }
}
(() => {
  const intro = document.getElementById('mobile-intro');
  if (!intro || !isSmallScreen.matches) return;
  let dismissed = false;
  try { dismissed = localStorage.getItem(INTRO_KEY) === '1'; } catch (err) { /* storage blocked */ }
  const hash = location.hash.replace(/^#/, '');
  if (dismissed || hash.startsWith('ride')) return;
  intro.hidden = false;
  document.getElementById('status-pill').classList.add('is-behind-intro');
  document.getElementById('mobile-intro-close').addEventListener('click', () => hideMobileIntro());
  document.getElementById('mobile-intro-key').addEventListener('click', () => { hideMobileIntro(); expandPanel(true); });
  document.getElementById('mobile-intro-ride').addEventListener('click', () => {
    hideMobileIntro();
    startRide({ autoplay: true, direction: 'outbound' });
  });
  document.getElementById('btn-expand-panel').addEventListener('click', () => hideMobileIntro());
})();

wireRideControls();

window.addEventListener('hashchange', () => {
  const key = tourFromHash();
  if (key === 'ride' || key === 'ride-from-bristol') {
    const direction = key === 'ride' ? 'outbound' : 'inbound';
    if (!ride.active) startRide({ autoplay: false, direction });
    else if (direction !== ride.direction) { setRideDirection(direction, { keepPosition: false }); updateRideUi(); }
  }
  else if (key) goToTour(key, { animate: true });
});

let initialHashApplied = false;

const routePromise = fetch('data/route.geojson')
  .then((resp) => (resp.ok ? resp.json() : null))
  .then((data) => { state.route = data; return data; })
  .catch((err) => { console.error('Failed to load route GeoJSON:', err); return null; });

const geojsonPromise = fetch('data/portishead-layout.geojson')
  .then((resp) => {
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return resp.json();
  })
  .then((data) => {
    state.geojson = data;
    return data;
  })
  .catch((err) => {
    console.error('Failed to load Portishead layout GeoJSON:', err);
    setStatus('Error loading layout data — serve via local HTTP server (e.g. ./run.sh)');
    return null;
  });

map.on('style.load', async () => {
  const gen = state.styleGeneration;
  if (!state.geojson) {
    await geojsonPromise;
  }
  await routePromise;
  if (gen !== state.styleGeneration) return;
  if (state.geojson) {
    await addCustomLayers(gen);
  }
  if (gen !== state.styleGeneration) return;
  ride.styleSwitching = false;
  // Basemap switched while 3D is active: restore terrain, track-level elevation, and 3D layers
  if (ride.active) {
    enableTerrain();
    ensureRideLayers();
    if (ride.profile) map.setCenterClampedToGround(false);
    ride.last = 0;
    ensureRideLoop();
    placeCamera(null);
  } else if (state.terrain) {
    enableTerrain();
    if (state.layerVisibility.models) {
      ensureLandmarksLayer();
      loadLandmarksIfNeeded();
    }
  }
  if (!initialHashApplied && state.geojson) {
    initialHashApplied = true;
    const key = tourFromHash();
    if (key === 'ride' || key === 'ride-from-bristol') {
      startRide({ autoplay: false, direction: key === 'ride' ? 'outbound' : 'inbound' });
    }
    else if (key) goToTour(key, { animate: false });
  }
});

// Open-air railway segments (skipping tunnels so hilltops above tunnels keep their trees)
async function openTrackSegments() {
  await routePromise;
  if (!prepareRide()) return null;
  const tunnels = ride.structures.filter((s) => s.tunnel);
  const segs = [];
  for (let i = 0; i < ride.path.length - 1; i++) {
    const midD = (ride.cum[i] + ride.cum[i + 1]) / 2;
    if (tunnels.some((t) => midD > t.from + 8 && midD < t.to - 8)) continue;
    segs.push([ride.path[i], ride.path[i + 1]]);
  }
  return segs;
}

// LiDAR trees + true-3D bridges/overbridges/portals on one shared deck.gl overlay
const treesController = initTrees(map, {
  url: 'data/trees.json',
  exaggeration: TERRAIN_EXAGGERATION,
  isVisible: () => Boolean((ride.active || state.terrain) && state.layerVisibility.models && state.lidar),
  getClearanceSegments: openTrackSegments,
  getExtraLayers: () => {
    const showBridges = Boolean((ride.active || state.terrain) && state.layerVisibility.models && ride.bridgeMeshes);
    return [createBridgesLayer(ride.bridgeMeshes, showBridges)];
  },
});
