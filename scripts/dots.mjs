// Renders the dot-matrix banner for the profile README.
// Usage: node scripts/dots.mjs   ->  assets/dots-light.svg, assets/dots-dark.svg
//
// A dot grid cycles through figures, each with a word beside it. Like a dot-matrix sign:
// dots dissolve into a soft cloud, then resolve into the next figure in shuffled groups.
// No dependencies. GitHub runs no JS in READMEs, so all motion is CSS/SMIL inside the SVG.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PITCH = 10; // distance between dot centres
const FIG = 18; // figures are FIG x FIG dots
const PAD = 5; // empty dot columns left/right
const PAD_Y = 3;
const GAP_X = 5; // between figure and word
const LETTER_GAP = 2;
const SLOT = 2.8; // seconds each figure stays
const GROUPS = 6; // dots arrive in this many shuffled groups
const CLOUD = 150; // dots in the transition cloud
const SIZE = { ink: 0.78, cloud: [0.36, 0.5, 0.64], grid: 0.22 };

const THEMES = {
  light: {
    grid: "#e7e5f7",
    cloud: "#a5a1ef",
    ink: ["#0e7490", "#4f46e5", "#7c3aed", "#c026d3", "#7c3aed", "#4f46e5"],
    glow: 0.25,
  },
  dark: {
    grid: "#1c1a32",
    cloud: "#5b4fc0",
    ink: ["#22d3ee", "#818cf8", "#a78bfa", "#e879f9", "#a78bfa", "#818cf8"],
    glow: 0.55,
  },
};

// Rounded geometric font: 8 rows, 2-dot strokes, corners left open so they read as curves.
const FONT = {
  A: [".11111.", "1111111", "11...11", "11...11", "1111111", "1111111", "11...11", "11...11"],
  C: [".11111.", "1111111", "11.....", "11.....", "11.....", "11.....", "1111111", ".11111."],
  D: ["111111.", "1111111", "11...11", "11...11", "11...11", "11...11", "1111111", "111111."],
  E: [".111111", "1111111", "11.....", "111111.", "111111.", "11.....", "1111111", ".111111"],
  H: ["11...11", "11...11", "11...11", "1111111", "1111111", "11...11", "11...11", "11...11"],
  I: ["111111", "111111", "..11..", "..11..", "..11..", "..11..", "111111", "111111"],
  L: ["11.....", "11.....", "11.....", "11.....", "11.....", "11.....", "1111111", ".111111"],
  N: ["11...11", "111..11", "1111.11", "11.1111", "11..111", "11...11", "11...11", "11...11"],
  O: [".11111.", "1111111", "11...11", "11...11", "11...11", "11...11", "1111111", ".11111."],
  P: ["111111.", "1111111", "11...11", "1111111", "111111.", "11.....", "11.....", "11....."],
  S: [".111111", "1111111", "11.....", "111111.", ".111111", ".....11", "1111111", "111111."],
  T: ["1111111", "1111111", "..111..", "..111..", "..111..", "..111..", "..111..", "..111.."],
  V: ["11...11", "11...11", "11...11", "11...11", ".11.11.", ".11.11.", "..111..", "...1..."],
};

// ---- figures, drawn as shapes on an 18x18 grid ----------------------------------------------
const segDist = (px, py, [ax, ay], [bx, by]) => {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};
const nearLines = (x, y, lines, w) => lines.some(([a, b]) => segDist(x, y, a, b) <= w);

const fromArt = (art) => (x, y) => art[y]?.[x] === "#";

const SHAPES = {
  code: fromArt([
    "..................", "..................", "..................", ".........##.......",
    "....##...##.##....", "...##....##..##...", "..##.....##...##..", ".##.....##.....##.",
    "##......##......##", "##......##......##", ".##.....##.....##.", "..##...##.....##..",
    "...##..##....##...", "....##.##...##....", ".......##.........", "..................",
    "..................", "..................",
  ]),
  spark: fromArt([
    "..................", "........##.....#..", "........##....###.", "........##.....#..",
    ".......####.......", ".......####.......", "......######......", "....##########....",
    "##################", "##################", "....##########....", "......######......",
    ".......####.......", ".......####.......", "........##........", "........##........",
    "........##........", "..................",
  ]),
  terminal: (x, y) => {
    const inBox = x >= 0 && x <= 17 && y >= 2 && y <= 15;
    const edge = inBox && (x <= 1 || x >= 16 || y <= 4 || y >= 14);
    const corner = (x === 0 || x === 17) && (y === 2 || y === 15);
    const lights = y === 3 && (x === 3 || x === 5 || x === 7);
    const prompt = nearLines(x, y, [[[4, 7], [6.5, 9]], [[6.5, 9], [4, 11]], [[8.5, 11.2], [12.5, 11.2]]], 0.7);
    return (edge && !corner && !lights) || prompt;
  },
  rocket: fromArt([
    "........##........", ".......####.......", "......######......", "......######......",
    "......##..##......", "......##..##......", "......######......", "......######......",
    "......######......", ".....########.....", "....##########....", "...####.##.####...",
    "...###..##..###...", "...##...##...##...", ".......####.......", "........##........",
    ".......#..#.......", "........##........",
  ]),
  smile: (x, y) => {
    const d = Math.hypot(x - 8.5, y - 8.5);
    const ring = Math.abs(d - 7.8) <= 0.85;
    const eyes = y >= 5 && y <= 7 && (x === 5 || x === 6 || x === 11 || x === 12);
    const md = Math.hypot(x - 8.5, y - 8);
    const mouth = y >= 10.5 && md >= 3.6 && md <= 5.1;
    return ring || eyes || mouth;
  },
};

const SCENES = [
  { shape: "code", word: "CODE" },
  { shape: "spark", word: "AI" },
  { shape: "terminal", word: "TOOLS" },
  { shape: "rocket", word: "SHIP" },
  { shape: "smile", word: "SHIVANSH" },
];

// ---- layout -----------------------------------------------------------------------------------
const wordWidth = (w) => [...w].reduce((n, c) => n + FONT[c][0].length + LETTER_GAP, -LETTER_GAP);
const maxWord = Math.max(...SCENES.map((s) => wordWidth(s.word)));
const cols = PAD + FIG + GAP_X + maxWord + PAD;
const rows = FIG + PAD_Y * 2;
const W = cols * PITCH;
const H = rows * PITCH;
const PERIOD = SLOT * SCENES.length;
const wordY = PAD_Y + (FIG - 8) / 2;

let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const r2 = (n) => Math.round(n * 100) / 100;
const cx = (c) => c * PITCH + PITCH / 2;
const cy = (r) => r * PITCH + PITCH / 2;

// Each scene (figure + word) is centred on its own.
function scenePoints({ shape, word }) {
  const figX = Math.floor((cols - (FIG + GAP_X + wordWidth(word))) / 2);
  const wordX = figX + FIG + GAP_X;
  const pts = [];
  for (let y = 0; y < FIG; y++) for (let x = 0; x < FIG; x++) if (SHAPES[shape](x, y)) pts.push([figX + x, PAD_Y + y]);
  let x0 = wordX;
  for (const ch of word) {
    FONT[ch].forEach((line, r) => [...line].forEach((c, i) => c === "1" && pts.push([x0 + i, wordY + r])));
    x0 += FONT[ch][0].length + LETTER_GAP;
  }
  return pts;
}

// Dots as round-capped zero-length segments, chained with relative moves to stay small.
function dots(points) {
  const sorted = points.map(([c, r]) => [cx(c), cy(r)]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  let d = "";
  let px = 0;
  let py = 0;
  sorted.forEach(([x, y], i) => {
    d += i === 0 ? `M${x} ${y}h0` : `m${x - px} ${y - py}h0`;
    px = x;
    py = y;
  });
  return d;
}

// Each scene split into shuffled groups.
const scenes = SCENES.map((s) => {
  const groups = Array.from({ length: GROUPS }, () => []);
  for (const p of scenePoints(s)) groups[Math.floor(rand() * GROUPS)].push(p);
  return groups;
});

// Transition cloud: random dots across the middle of the banner, denser in the centre, in three sizes.
const cloud = [[], [], []];
const seen = new Set();
while (seen.size < CLOUD) {
  const a = rand() * Math.PI * 2;
  const d = Math.sqrt(rand()) * (FIG * 0.75);
  const c = Math.round(cols / 2 + Math.cos(a) * d * 3);
  const r = Math.round(PAD_Y + FIG / 2 + Math.sin(a) * d * 0.7);
  if (c < 0 || c >= cols || r < 0 || r >= rows || seen.has(`${c}:${r}`)) continue;
  seen.add(`${c}:${r}`);
  cloud[d < FIG * 0.3 ? 2 : d < FIG * 0.5 ? 1 : 0].push([c, r]);
}

function render(theme) {
  const t = THEMES[theme];
  const pct = (s) => r2((s / PERIOD) * 100);
  const sw = (n) => r2(n * PITCH);
  const stops = t.ink.map((c, i) => `<stop offset="${r2(i / (t.ink.length - 1))}" stop-color="${c}"/>`).join("");
  const last = SCENES.length - 1;

  const figs = scenes
    .map(
      (groups, k) =>
        `<g class="k${k}">${groups
          .map((g, gi) => `<path style="animation-delay:${r2(k * SLOT + gi * 0.07)}s" d="${dots(g)}"/>`)
          .join("")}</g>`,
    )
    .join("");
  const clouds = cloud
    .map((pts, i) => `<path style="stroke-width:${sw(SIZE.cloud[i])};animation-delay:${r2(SLOT - 0.75 + i * 0.06)}s" d="${dots(pts)}"/>`)
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Shivansh: code, AI, tools, ship">
<title>sshivanshg</title>
<defs>
<pattern id="p" width="${PITCH}" height="${PITCH}" patternUnits="userSpaceOnUse"><circle cx="${PITCH / 2}" cy="${PITCH / 2}" r="${sw(SIZE.grid) / 2}" fill="${t.grid}"/></pattern>
<linearGradient id="i" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${r2(W * 0.9)}" y2="${H}" spreadMethod="reflect">${stops}<animateTransform attributeName="gradientTransform" type="translate" from="0 0" to="${r2(W * 1.8)} 0" dur="12s" repeatCount="indefinite"/></linearGradient>
<filter id="b" x="-10%" y="-40%" width="120%" height="180%"><feGaussianBlur stdDeviation="6"/></filter>
</defs>
<style>
path{fill:none;stroke-linecap:round}
.f path{stroke:url(#i);stroke-width:${sw(SIZE.ink)};opacity:0;animation:f ${PERIOD}s cubic-bezier(.2,.8,.2,1) infinite both}
.cl path{stroke:${t.cloud};opacity:0;animation:cl ${SLOT}s ease-in-out infinite both}
.g{opacity:${t.glow}}
@keyframes f{0%{opacity:0}${pct(0.3)}%{opacity:1}${pct(SLOT - 0.75)}%{opacity:1}${pct(SLOT - 0.4)}%,100%{opacity:0}}
@keyframes cl{0%{opacity:0}${r2((0.25 / SLOT) * 100)}%{opacity:.9}${r2((0.75 / SLOT) * 100)}%,100%{opacity:0}}
@media (prefers-reduced-motion:reduce){.f path{animation:none}.k${last} path{opacity:1}.cl{display:none}}
</style>
<rect width="${W}" height="${H}" fill="url(#p)"/>
<g class="cl">${clouds}</g>
<use class="g" xlink:href="#F" href="#F" filter="url(#b)"/>
<g id="F" class="f">${figs}</g>
</svg>
`;
}

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "assets");
mkdirSync(out, { recursive: true });
for (const theme of Object.keys(THEMES)) {
  const svg = render(theme);
  writeFileSync(join(out, `dots-${theme}.svg`), svg);
  console.log(`assets/dots-${theme}.svg  ${(svg.length / 1024).toFixed(1)} KB`);
}
