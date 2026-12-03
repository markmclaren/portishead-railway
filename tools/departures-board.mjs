#!/usr/bin/env node
// Parody British Rail / National Rail dot-matrix departure board for Portishead,
// counting down to the return of passenger trains. Writes departures.svg in the
// repo root (shown at the top of the README). No dependencies: `node tools/departures-board.mjs`.
//
// A GitHub Action (.github/workflows/departures-board.yml) re-runs this once a day,
// because an SVG shown as an image on GitHub can't run JavaScript itself.

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
// No official opening date yet, only "2028". Until there is one, the board counts
// down to the start of 2028. When a date is announced, set FIRST_TRAIN to it
// (e.g. '2028-05-17') and the board switches to "first train in N days".
const FIRST_TRAIN = null;
const OPENING_YEAR = 2028;
const OUT_FILE = join(dirname(fileURLToPath(import.meta.url)), '..', 'departures.svg');

// ---------------------------------------------------------------------------

const DAY = 24 * 60 * 60 * 1000;
const today = new Date();
const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());

function daysUntil(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return Math.max(0, Math.round((Date.UTC(y, m - 1, d) - todayUtc) / DAY));
}

const target = FIRST_TRAIN || `${OPENING_YEAR}-01-01`;
const days = daysUntil(target);
const arrived = FIRST_TRAIN ? days === 0 : today.getUTCFullYear() >= OPENING_YEAR;

let countdown;
if (FIRST_TRAIN) {
  countdown = days === 0 ? 'FIRST TRAIN TODAY' : `FIRST TRAIN IN ${days} DAY${days === 1 ? '' : 'S'}`;
} else if (arrived) {
  countdown = `TRAINS DUE THIS YEAR`;
} else {
  countdown = `${days} DAY${days === 1 ? '' : 'S'} TO ${OPENING_YEAR}`;
}

const updated = today.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/London' });

// Rows: [order, time, destination, platform, status]
const rows = [
  // Scheduled time column: TBC until there's a date (then shown as e.g. "17 May")
  ['1st', FIRST_TRAIN ? new Date(`${FIRST_TRAIN}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'TBC',
    'Bristol Temple Meads', '1', FIRST_TRAIN ? 'On time' : `Exp ${OPENING_YEAR}`],
  // Earlier promised opening dates (2020, then December 2024)
  ['2nd', 'Dec 2024', 'Bristol Temple Meads', '1', 'Delayed'],
  ['3rd', '2020', 'Bristol Temple Meads', '1', 'Delayed'],
];

const calling = 'Calling at: Pill, Parson Street, Bedminster and Bristol Temple Meads.   '
  + 'This train is formed of 3 coaches.   '
  + 'Last passenger train: 1964.   Please mind the 64-year gap.';

// ---------------------------------------------------------------------------
// SVG
// ---------------------------------------------------------------------------
const W = 760;
const H = 300;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const COL = { order: 34, time: 92, dest: 222, plat: 556, status: 726 };
const rowY = [96, 176, 212];

function row([order, time, dest, plat, status], y, cls = 'led') {
  return `
    <text x="${COL.order}" y="${y}" class="${cls}">${esc(order)}</text>
    <text x="${COL.time}" y="${y}" class="${cls}">${esc(time)}</text>
    <text x="${COL.dest}" y="${y}" class="${cls}">${esc(dest)}</text>
    <text x="${COL.plat}" y="${y}" class="${cls}" text-anchor="middle">${esc(plat)}</text>
    <text x="${COL.status}" y="${y}" class="${cls}${status === 'Delayed' ? ' blink' : ''}" text-anchor="end">${esc(status)}</text>`;
}

// The ticker scrolls from the right edge until its end has passed the left edge
const tickerChars = calling.length;
const tickerWidth = Math.round(tickerChars * 10.2); // ~0.6em per monospace char at 17px
const TICKER_VIEW = COL.status - COL.time; // visible width of the ticker window
const tickerSecs = Math.round((tickerWidth + TICKER_VIEW) / 55);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="t d">
  <title id="t">Portishead departures (parody): ${esc(countdown.toLowerCase())}</title>
  <desc id="d">An unofficial, tongue-in-cheek dot-matrix departure board. First train to Bristol Temple Meads expected ${OPENING_YEAR}; earlier promised dates of 2020 and December 2024 shown as delayed. Updated ${esc(updated)}.</desc>
  <defs>
    <!-- Lit LEDs: text is filled with a grid of amber dots -->
    <pattern id="lit" width="2.6" height="2.6" patternUnits="userSpaceOnUse">
      <rect width="2.6" height="2.6" fill="#1a0e00"/>
      <circle cx="1.3" cy="1.3" r="1.05" fill="#ffb000"/>
    </pattern>
    <pattern id="litDim" width="2.6" height="2.6" patternUnits="userSpaceOnUse">
      <rect width="2.6" height="2.6" fill="#140a00"/>
      <circle cx="1.3" cy="1.3" r="1.0" fill="#c27a00"/>
    </pattern>
    <!-- Unlit LEDs across the whole display -->
    <pattern id="unlit" width="2.6" height="2.6" patternUnits="userSpaceOnUse">
      <circle cx="1.3" cy="1.3" r="0.8" fill="#1d1408"/>
    </pattern>
    <filter id="glow" x="-5%" y="-30%" width="110%" height="160%">
      <feGaussianBlur stdDeviation="1.6" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <clipPath id="tickerClip"><rect x="${COL.time - 4}" y="112" width="${COL.status - COL.time + 8}" height="30"/></clipPath>
    <linearGradient id="bezel" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3a3d42"/><stop offset="1" stop-color="#16181b"/>
    </linearGradient>
  </defs>
  <style>
    .led, .big, .small { font-family: 'DejaVu Sans Mono', Menlo, Consolas, 'Courier New', monospace; font-weight: 700; fill: url(#lit); filter: url(#glow); }
    .led { font-size: 21px; }
    .big { font-size: 24px; letter-spacing: 1px; }
    .small { font-size: 17px; fill: url(#litDim); }
    .label { font-family: Arial, Helvetica, sans-serif; font-size: 11px; fill: #9aa0a6; letter-spacing: 0.5px; }
    .blink { animation: blink 1.6s steps(1, end) infinite; }
    @keyframes blink { 50% { opacity: 0.15; } }
    .ticker { animation: scroll ${tickerSecs}s linear infinite; }
    @keyframes scroll { from { transform: translateX(${TICKER_VIEW}px); } to { transform: translateX(-${tickerWidth}px); } }
    @media (prefers-reduced-motion: reduce) { .blink, .ticker { animation: none; } }
  </style>

  <!-- Casing -->
  <rect x="0" y="0" width="${W}" height="${H}" rx="14" fill="url(#bezel)"/>
  <rect x="12" y="12" width="${W - 24}" height="${H - 48}" rx="6" fill="#0b0703"/>
  <rect x="12" y="12" width="${W - 24}" height="${H - 48}" rx="6" fill="url(#unlit)"/>

  <!-- Station header -->
  <text x="${COL.order}" y="48" class="small">PORTISHEAD</text>
  <text x="${COL.status}" y="48" class="small" text-anchor="end">DEPARTURES</text>
  <line x1="28" y1="60" x2="${W - 28}" y2="60" stroke="#3a2500" stroke-width="1.5"/>

  ${row(rows[0], rowY[0])}

  <!-- Calling points ticker -->
  <g clip-path="url(#tickerClip)">
    <text x="${COL.time}" y="134" class="small ticker">${esc(calling)}</text>
  </g>

  ${row(rows[1], rowY[1], 'led')}
  ${row(rows[2], rowY[2], 'led')}

  <!-- Countdown in the clock spot -->
  <text x="${W / 2}" y="252" class="big" text-anchor="middle">${esc(countdown)}</text>

  <!-- Plate -->
  <text x="22" y="${H - 14}" class="label">UNOFFICIAL · NOT A REAL TIMETABLE</text>
  <text x="${W - 22}" y="${H - 14}" class="label" text-anchor="end">UPDATED ${esc(updated.toUpperCase())}</text>
</svg>
`;

writeFileSync(OUT_FILE, svg);
console.log(`Wrote ${OUT_FILE}: ${countdown}`);
