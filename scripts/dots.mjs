// Renders the dot-matrix name banner for the profile README.
// Usage: node scripts/dots.mjs   ->  assets/dots-light.svg, assets/dots-dark.svg
// No dependencies. GitHub runs no JS in READMEs, so all motion is CSS/SMIL inside the SVG.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const TEXT = "SHIVANSH";
const PITCH = 10; // distance between dot centres
const PAD_X = 6; // empty dot columns left/right
const PAD_Y = 5; // empty dot rows top/bottom
const GAP = 2; // dot columns between letters
const PERIOD = 8; // seconds per loop
const GROUPS = 10; // letter dots light up in this many shuffled groups
const SPARKS = 22;

// Dot diameters (fraction of PITCH): letters, halo rings near the letters, plain grid.
const SIZE = { ink: 0.78, h1: 0.56, h2: 0.42, h3: 0.32, grid: 0.22 };

const THEMES = {
  light: {
    grid: "#ebe5fb",
    halo: "#c4b5fd",
    ink: ["#5b21b6", "#7c3aed", "#c026d3", "#7c3aed"],
    glow: 0.28,
  },
  dark: {
    grid: "#221c38",
    halo: "#6d4fc7",
    ink: ["#8b5cf6", "#c084fc", "#f0abfc", "#a78bfa"],
    glow: 0.55,
  },
};

// Bold 10-row pixel font, 2-dot strokes. "1" = lit.
const FONT = {
  S: [".111111", "1111111", "11.....", "11.....", "111111.", ".111111", ".....11", ".....11", "1111111", "111111."],
  H: ["11...11", "11...11", "11...11", "11...11", "1111111", "1111111", "11...11", "11...11", "11...11", "11...11"],
  I: ["111111", "111111", "..11..", "..11..", "..11..", "..11..", "..11..", "..11..", "111111", "111111"],
  V: ["11...11", "11...11", "11...11", "11...11", "11...11", "11...11", ".11.11.", ".11.11.", "..111..", "...1..."],
  A: [".11111.", "1111111", "11...11", "11...11", "1111111", "1111111", "11...11", "11...11", "11...11", "11...11"],
  N: ["111..11", "111..11", "1111.11", "1111.11", "11.1111", "11.1111", "11..111", "11..111", "11...11", "11...11"],
};

const glyphs = [...TEXT].map((c) => FONT[c]);
const textCols = glyphs.reduce((n, g) => n + g[0].length + GAP, -GAP);
const cols = textCols + PAD_X * 2;
const rows = 10 + PAD_Y * 2;
const W = cols * PITCH;
const H = rows * PITCH;

// Lit dots as [col, row].
const ink = [];
let x0 = PAD_X;
for (const g of glyphs) {
  g.forEach((line, r) => [...line].forEach((c, i) => c === "1" && ink.push([x0 + i, PAD_Y + r])));
  x0 += g[0].length + GAP;
}
const inkSet = new Set(ink.map(([c, r]) => `${c}:${r}`));

// Seeded random so every render is identical.
let seed = 11;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const r2 = (n) => Math.round(n * 100) / 100;
const cx = (c) => c * PITCH + PITCH / 2;
const cy = (r) => r * PITCH + PITCH / 2;

// Dots as round-capped zero-length segments, chained with relative moves to stay small.
function dots(points) {
  const sorted = [...points].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  let d = "";
  let px = 0;
  let py = 0;
  sorted.forEach(([c, r], i) => {
    const x = cx(c);
    const y = cy(r);
    d += i === 0 ? `M${x} ${y}h0` : `m${x - px} ${y - py}h0`;
    px = x;
    py = y;
  });
  return d;
}

// Halftone halo: grid dots near a letter get bigger the closer they are.
const halo = { h1: [], h2: [], h3: [] };
for (let r = 0; r < rows; r++) {
  for (let c = 0; c < cols; c++) {
    if (inkSet.has(`${c}:${r}`)) continue;
    let best = Infinity;
    for (const [ic, ir] of ink) best = Math.min(best, Math.hypot(ic - c, ir - r));
    if (best <= 1.5) halo.h1.push([c, r]);
    else if (best <= 2.3) halo.h2.push([c, r]);
    else if (best <= 3.2) halo.h3.push([c, r]);
  }
}

// Letter dots split into groups that light up one after another: mostly left to right, a bit shuffled.
const groups = Array.from({ length: GROUPS }, () => []);
for (const p of ink) {
  const g = Math.min(GROUPS - 1, Math.floor(((p[0] - PAD_X) / textCols) * GROUPS * 0.6 + rand() * GROUPS * 0.4));
  groups[g].push(p);
}

const sparks = [];
while (sparks.length < SPARKS) {
  const c = Math.floor(rand() * cols);
  const r = Math.floor(rand() * rows);
  if (inkSet.has(`${c}:${r}`)) continue;
  sparks.push({ d: `M${cx(c)} ${cy(r)}h0`, delay: r2(rand() * PERIOD) });
}

function render(theme) {
  const t = THEMES[theme];
  const pct = (s) => r2((s / PERIOD) * 100);
  const sw = (k) => r2(SIZE[k] * PITCH);
  const letters = groups
    .map((g, i) => `<path style="animation-delay:${r2(i * 0.11)}s" d="${dots(g)}"/>`)
    .join("");
  const stops = t.ink.map((c, i) => `<stop offset="${r2(i / (t.ink.length - 1))}" stop-color="${c}"/>`).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${TEXT}">
<title>${TEXT}</title>
<defs>
<pattern id="p" width="${PITCH}" height="${PITCH}" patternUnits="userSpaceOnUse"><circle cx="${PITCH / 2}" cy="${PITCH / 2}" r="${sw("grid") / 2}" fill="${t.grid}"/></pattern>
<linearGradient id="i" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${r2(W * 0.6)}" y2="${H}" spreadMethod="reflect">${stops}<animateTransform attributeName="gradientTransform" type="translate" from="0 0" to="${r2(W * 1.2)} 0" dur="9s" repeatCount="indefinite"/></linearGradient>
<filter id="b" x="-10%" y="-40%" width="120%" height="180%"><feGaussianBlur stdDeviation="7"/></filter>
</defs>
<style>
path{fill:none;stroke-linecap:round}
.l path{stroke:url(#i);stroke-width:${sw("ink")};opacity:.1;animation:l ${PERIOD}s cubic-bezier(.2,.8,.2,1) infinite both}
.h{stroke:${t.halo};animation:h ${PERIOD}s ease-in-out infinite both}
.h1{stroke-width:${sw("h1")};opacity:.42}.h2{stroke-width:${sw("h2")};opacity:.26}.h3{stroke-width:${sw("h3")};opacity:.15}
.g{opacity:${t.glow};animation:g ${PERIOD}s ease-in-out infinite both}
.s path{stroke:url(#i);stroke-width:${sw("h2")};opacity:0;animation:s ${PERIOD}s ease-in-out infinite both}
@keyframes l{0%{opacity:.1}${pct(0.4)}%{opacity:1}${pct(5.6)}%{opacity:1}${pct(6.3)}%{opacity:.1}100%{opacity:.1}}
@keyframes h{0%,${pct(0.6)}%{stroke-opacity:0}${pct(1.6)}%{stroke-opacity:1}${pct(5.8)}%{stroke-opacity:1}${pct(6.8)}%,100%{stroke-opacity:0}}
@keyframes g{0%,${pct(0.8)}%{opacity:0}${pct(2)}%{opacity:${t.glow}}${pct(5.8)}%{opacity:${t.glow}}${pct(6.8)}%,100%{opacity:0}}
@keyframes s{0%{opacity:0}5%{opacity:.8}12%,100%{opacity:0}}
@media (prefers-reduced-motion:reduce){.l path,.h,.g{animation:none}.l path{opacity:1}.g{opacity:${t.glow}}.s{display:none}}
</style>
<rect width="${W}" height="${H}" fill="url(#p)"/>
<g>${Object.entries(halo).map(([k, pts]) => `<path class="h ${k}" d="${dots(pts)}"/>`).join("")}</g>
<g class="s">${sparks.map((s) => `<path style="animation-delay:${s.delay}s" d="${s.d}"/>`).join("")}</g>
<use class="g" xlink:href="#L" href="#L" filter="url(#b)"/>
<g id="L" class="l">${letters}</g>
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
