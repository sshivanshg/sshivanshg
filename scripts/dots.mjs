// Renders the dot-matrix name banner for the profile README.
// Usage: node scripts/dots.mjs   ->  assets/dots-light.svg, assets/dots-dark.svg
// No dependencies. GitHub runs no JS in READMEs, so all motion is CSS/SMIL inside the SVG.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const TEXT = "SHIVANSH";
const TAGLINE = "> AI + DEV TOOLS";
const PITCH = 10; // distance between dot centres
const PAD_X = 6; // empty dot columns left/right
const PAD_TOP = 4;
const PAD_BOTTOM = 4;
const LINE_GAP = 3; // empty rows between name and tagline
const GAP = 2; // dot columns between big letters
const PERIOD = 8; // seconds per loop
const SPARKS = 22;
const TAG_PITCH = 6; // the tagline sits on a finer dot grid of its own

// Dot diameters (fraction of PITCH).
const SIZE = { ink: 0.78, tag: 0.46, h1: 0.56, h2: 0.42, h3: 0.32, grid: 0.22 };

const THEMES = {
  light: {
    grid: "#e7e5f7",
    halo: "#c7c2f5",
    ink: ["#0e7490", "#4f46e5", "#7c3aed", "#c026d3", "#7c3aed", "#4f46e5"],
    beam: "#7c3aed",
    glow: 0.25,
  },
  dark: {
    grid: "#1c1a32",
    halo: "#4b3fa6",
    ink: ["#22d3ee", "#818cf8", "#a78bfa", "#e879f9", "#a78bfa", "#818cf8"],
    beam: "#e0e7ff",
    glow: 0.55,
  },
};

// Bold 10-row pixel font, 2-dot strokes. "1" = lit.
const BIG = {
  S: [".111111", "1111111", "11.....", "11.....", "111111.", ".111111", ".....11", ".....11", "1111111", "111111."],
  H: ["11...11", "11...11", "11...11", "11...11", "1111111", "1111111", "11...11", "11...11", "11...11", "11...11"],
  I: ["111111", "111111", "..11..", "..11..", "..11..", "..11..", "..11..", "..11..", "111111", "111111"],
  V: ["11...11", "11...11", "11...11", "11...11", "11...11", "11...11", ".11.11.", ".11.11.", "..111..", "...1..."],
  A: [".11111.", "1111111", "11...11", "11...11", "1111111", "1111111", "11...11", "11...11", "11...11", "11...11"],
  N: ["111..11", "111..11", "1111.11", "1111.11", "11.1111", "11.1111", "11..111", "11..111", "11...11", "11...11"],
};

// Small 3x5 font for the tagline.
const SMALL = {
  ">": ["1..", ".1.", "..1", ".1.", "1.."],
  " ": ["...", "...", "...", "...", "..."],
  "+": ["...", ".1.", "111", ".1.", "..."],
  A: [".1.", "1.1", "111", "1.1", "1.1"],
  I: ["111", ".1.", ".1.", ".1.", "111"],
  D: ["11.", "1.1", "1.1", "1.1", "11."],
  E: ["111", "1..", "11.", "1..", "111"],
  V: ["1.1", "1.1", "1.1", "1.1", ".1."],
  T: ["111", ".1.", ".1.", ".1.", ".1."],
  O: ["111", "1.1", "1.1", "1.1", "111"],
  L: ["1..", "1..", "1..", "1..", "111"],
  S: [".11", "1..", ".1.", "..1", "11."],
};

const bigGlyphs = [...TEXT].map((c) => BIG[c]);
const textCols = bigGlyphs.reduce((n, g) => n + g[0].length + GAP, -GAP);
const cols = textCols + PAD_X * 2;
const tagRow = PAD_TOP + 10 + LINE_GAP;
const rows = tagRow + 5 + PAD_BOTTOM;
const W = cols * PITCH;
const H = rows * PITCH;

// Big letter dots as [col, row].
const ink = [];
let x0 = PAD_X;
for (const g of bigGlyphs) {
  g.forEach((line, r) => [...line].forEach((c, i) => c === "1" && ink.push([x0 + i, PAD_TOP + r])));
  x0 += g[0].length + GAP;
}

// Tagline dots, one list per character so they can type in; then a cursor block.
// Tagline positions are in pixels, on the finer TAG_PITCH grid, vertically centred in its rows.
const tagX = PAD_X * PITCH;
const tagY = tagRow * PITCH + (5 * PITCH - 5 * TAG_PITCH) / 2;
const tp = (c, r) => [tagX + c * TAG_PITCH + TAG_PITCH / 2, tagY + r * TAG_PITCH + TAG_PITCH / 2];
const tagChars = [];
let tx = 0;
for (const ch of TAGLINE) {
  const pts = [];
  SMALL[ch].forEach((line, r) => [...line].forEach((c, i) => c === "1" && pts.push(tp(tx + i, r))));
  if (pts.length) tagChars.push({ pts, index: tagChars.length });
  tx += 4;
}
const cursor = [];
for (let r = 0; r < 5; r++) cursor.push(tp(tx + 1, r), tp(tx + 2, r));
const tagBox = { x: tagX - PITCH / 2, y: tagY - PITCH / 2, w: (tx + 3) * TAG_PITCH + PITCH, h: 5 * TAG_PITCH + PITCH };
const inTagBox = (c, r) =>
  cx(c) > tagBox.x && cx(c) < tagBox.x + tagBox.w && cy(r) > tagBox.y && cy(r) < tagBox.y + tagBox.h;

const taken = new Set(ink.map(([c, r]) => `${c}:${r}`));

// Seeded random so every render is identical.
let seed = 11;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const r2 = (n) => Math.round(n * 100) / 100;
const cx = (c) => c * PITCH + PITCH / 2;
const cy = (r) => r * PITCH + PITCH / 2;

// Dots as round-capped zero-length segments, chained with relative moves to stay small.
// Grid points are [col, row]; pass px=true for points already in pixels.
function dots(points, px0 = false) {
  const xy = px0 ? points : points.map(([c, r]) => [cx(c), cy(r)]);
  const sorted = xy.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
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

// Halftone halo: grid dots near a big letter get bigger the closer they are.
const halo = { h1: [], h2: [], h3: [] };
for (let r = 0; r < rows; r++) {
  for (let c = 0; c < cols; c++) {
    if (taken.has(`${c}:${r}`) || inTagBox(c, r)) continue;
    let best = Infinity;
    for (const [ic, ir] of ink) best = Math.min(best, Math.hypot(ic - c, ir - r));
    if (best <= 1.5) halo.h1.push([c, r]);
    else if (best <= 2.3) halo.h2.push([c, r]);
    else if (best <= 3.2) halo.h3.push([c, r]);
  }
}

const sparks = [];
while (sparks.length < SPARKS) {
  const c = Math.floor(rand() * cols);
  const r = Math.floor(rand() * rows);
  if (taken.has(`${c}:${r}`) || inTagBox(c, r)) continue;
  sparks.push({ d: `M${cx(c)} ${cy(r)}h0`, delay: r2(rand() * PERIOD) });
}

function render(theme) {
  const t = THEMES[theme];
  const pct = (s) => r2((s / PERIOD) * 100);
  const sw = (k) => r2(SIZE[k] * PITCH);
  const stops = t.ink.map((c, i) => `<stop offset="${r2(i / (t.ink.length - 1))}" stop-color="${c}"/>`).join("");
  const beamW = PITCH * 7;
  const typeStart = 1.2;
  const typeStep = 0.07;
  const typeEnd = typeStart + tagChars.length * typeStep;
  const tag = tagChars
    .map((ch) => `<path style="animation-delay:${r2(typeStart + ch.index * typeStep)}s" d="${dots(ch.pts, true)}"/>`)
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${TEXT}: ${TAGLINE.replace(/^> /, "")}">
<title>${TEXT}</title>
<defs>
<pattern id="p" width="${PITCH}" height="${PITCH}" patternUnits="userSpaceOnUse"><circle cx="${PITCH / 2}" cy="${PITCH / 2}" r="${sw("grid") / 2}" fill="${t.grid}"/></pattern>
<pattern id="q" width="${PITCH}" height="${PITCH}" patternUnits="userSpaceOnUse"><circle cx="${PITCH / 2}" cy="${PITCH / 2}" r="${sw("h1") / 2}" fill="#fff"/></pattern>
<mask id="k"><rect width="${W}" height="${H}" fill="#fff"/><rect x="${tagBox.x}" y="${tagBox.y}" width="${tagBox.w}" height="${tagBox.h}"/></mask>
<mask id="m"><rect width="${W}" height="${H}" fill="url(#q)"/></mask>
<linearGradient id="i" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${r2(W * 0.9)}" y2="${H}" spreadMethod="reflect">${stops}<animateTransform attributeName="gradientTransform" type="translate" from="0 0" to="${r2(W * 1.8)} 0" dur="12s" repeatCount="indefinite"/></linearGradient>
<linearGradient id="bm"><stop offset="0" stop-color="${t.beam}" stop-opacity="0"/><stop offset=".75" stop-color="${t.beam}" stop-opacity=".5"/><stop offset=".9" stop-color="${t.beam}" stop-opacity=".95"/><stop offset="1" stop-color="${t.beam}" stop-opacity="0"/></linearGradient>
<filter id="b" x="-10%" y="-40%" width="120%" height="180%"><feGaussianBlur stdDeviation="7"/></filter>
</defs>
<style>
path{fill:none;stroke-linecap:round}
.l{stroke:url(#i);stroke-width:${sw("ink")}}
.h{stroke:${t.halo}}
.h1{stroke-width:${sw("h1")};opacity:.42}.h2{stroke-width:${sw("h2")};opacity:.26}.h3{stroke-width:${sw("h3")};opacity:.15}
.g{opacity:${t.glow};animation:g ${PERIOD / 2}s ease-in-out infinite alternate}
.t path{stroke:url(#i);stroke-width:${sw("tag")};opacity:0;animation:t ${PERIOD}s steps(1) infinite both}
.c{stroke:url(#i);stroke-width:${sw("tag")};animation:c 1s steps(1) infinite}
.s path{stroke:url(#i);stroke-width:${sw("h2")};opacity:0;animation:s ${PERIOD}s ease-in-out infinite both}
.bm{animation:bm ${PERIOD / 2}s cubic-bezier(.45,0,.2,1) infinite both}
@keyframes g{from{opacity:${r2(t.glow * 0.6)}}to{opacity:${t.glow}}}
@keyframes t{0%{opacity:1}${pct(PERIOD - typeEnd - 0.6)}%,100%{opacity:0}}
@keyframes c{0%{opacity:1}50%{opacity:0}}
@keyframes s{0%{opacity:0}5%{opacity:.8}12%,100%{opacity:0}}
@keyframes bm{0%{transform:translateX(${-beamW}px)}55%,100%{transform:translateX(${W}px)}}
@media (prefers-reduced-motion:reduce){.g,.c{animation:none}.t path{animation:none;opacity:1}.s,.bm{display:none}}
</style>
<rect width="${W}" height="${H}" fill="url(#p)" mask="url(#k)"/>
<g>${Object.entries(halo).map(([k, pts]) => `<path class="h ${k}" d="${dots(pts)}"/>`).join("")}</g>
<g class="s">${sparks.map((s) => `<path style="animation-delay:${s.delay}s" d="${s.d}"/>`).join("")}</g>
<use class="g" xlink:href="#L" href="#L" filter="url(#b)"/>
<path id="L" class="l" d="${dots(ink)}"/>
<g class="t">${tag}</g>
<path class="c" d="${dots(cursor, true)}"/>
<g mask="url(#m)"><rect class="bm" width="${beamW}" height="${H}" fill="url(#bm)"/></g>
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
