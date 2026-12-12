// Renders the dot-matrix name banner for the profile README.
// Usage: node scripts/dots.mjs   ->  assets/dots-light.svg, assets/dots-dark.svg
// No dependencies. GitHub runs no JS in READMEs, so the motion is plain CSS inside the SVG.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const TEXT = "SHIVANSH";
const SCALE = 2; // each font pixel becomes SCALE x SCALE dots
const PITCH = 10; // distance between dot centres
const DOT = 6; // dot diameter
const PAD_X = 4; // empty dot columns left/right
const PAD_Y = 3; // empty dot rows top/bottom
const PERIOD = 7; // seconds per loop
const SWEEP = 1.4; // seconds for the wave to cross the name
const SPARKS = 28; // background dots that twinkle

const THEMES = {
  // ink runs left to right through three purples
  light: { faint: "#e6e0f5", ink: ["#5b21b6", "#7c3aed", "#c026d3"], band: "#8b5cf6" },
  dark: { faint: "#2a2342", ink: ["#a78bfa", "#c084fc", "#f0abfc"], band: "#a78bfa" },
};

// 5x7 dot-matrix glyphs, "1" = lit.
const FONT = {
  S: [".1111", "1....", "1....", ".111.", "....1", "....1", "1111."],
  H: ["1...1", "1...1", "1...1", "11111", "1...1", "1...1", "1...1"],
  I: [".111.", "..1..", "..1..", "..1..", "..1..", "..1..", ".111."],
  V: ["1...1", "1...1", "1...1", "1...1", "1...1", ".1.1.", "..1.."],
  A: [".111.", "1...1", "1...1", "11111", "1...1", "1...1", "1...1"],
  N: ["1...1", "11..1", "1.1.1", "1..11", "1...1", "1...1", "1...1"],
  CURSOR: ["1", "1", "1", "1", "1", "1", "1"],
};

// Lay the glyphs out on one row of font pixels, with a terminal cursor at the end.
const glyphs = [...TEXT].map((c) => FONT[c]);
glyphs.push(FONT.CURSOR);
const fontCols = glyphs.reduce((n, g) => n + g[0].length + 1, -1);
const cols = fontCols * SCALE + PAD_X * 2;
const rows = 7 * SCALE + PAD_Y * 2;
const W = cols * PITCH;
const H = rows * PITCH;

// Lit dots per dot column; the cursor columns are kept apart so they can blink.
const letterCols = new Map();
const cursorDots = [];
let x0 = 0;
glyphs.forEach((g, gi) => {
  const isCursor = gi === glyphs.length - 1;
  g.forEach((line, r) => {
    [...line].forEach((c, i) => {
      if (c !== "1") return;
      for (let dy = 0; dy < SCALE; dy++) {
        for (let dx = 0; dx < SCALE; dx++) {
          const col = PAD_X + (x0 + i) * SCALE + dx;
          const row = PAD_Y + r * SCALE + dy;
          if (isCursor) cursorDots.push([col, row]);
          else {
            if (!letterCols.has(col)) letterCols.set(col, []);
            letterCols.get(col).push(row);
          }
        }
      }
    });
  });
  x0 += g[0].length + 1;
});

const cx = (col) => col * PITCH + PITCH / 2;
const cy = (row) => row * PITCH + PITCH / 2;
const r2 = (n) => Math.round(n * 100) / 100;

// One path per dot column: round-capped zero-length segments draw as dots.
function columnPath(col, rowsLit) {
  const sorted = [...rowsLit].sort((a, b) => a - b);
  let d = `M${cx(col)} ${cy(sorted[0])}h0`;
  for (let i = 1; i < sorted.length; i++) d += `m0 ${(sorted[i] - sorted[i - 1]) * PITCH}h0`;
  return d;
}

function dotsPath(points) {
  return points.map(([c, r]) => `M${cx(c)} ${cy(r)}h0`).join("");
}

// Seeded random so re-rendering gives the same sparkle pattern.
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

function render(theme) {
  const t = THEMES[theme];
  const colKeys = [...letterCols.keys()].sort((a, b) => a - b);

  // Dot columns from the same font column share one path and one delay.
  const byFontCol = new Map();
  for (const col of colKeys) {
    const key = Math.floor((col - PAD_X) / SCALE);
    if (!byFontCol.has(key)) byFontCol.set(key, []);
    byFontCol.get(key).push(columnPath(col, letterCols.get(col)));
  }
  const letters = [...byFontCol.values()]
    .map((paths, i, all) => {
      const delay = r2((i / (all.length - 1)) * SWEEP);
      return `<path style="animation-delay:${delay}s" d="${paths.join("")}"/>`;
    })
    .join("");

  seed = 7;
  const taken = new Set([...letterCols].flatMap(([c, rs]) => rs.map((r) => `${c}:${r}`)));
  const sparks = [];
  while (sparks.length < SPARKS) {
    const c = Math.floor(rand() * cols);
    const r = Math.floor(rand() * rows);
    if (taken.has(`${c}:${r}`)) continue;
    taken.add(`${c}:${r}`);
    sparks.push(`<path style="animation-delay:${r2(rand() * PERIOD)}s" d="M${cx(c)} ${cy(r)}h0"/>`);
  }

  const inPct = r2((0.35 / PERIOD) * 100);
  const holdPct = 64;
  const outPct = r2(holdPct + (0.5 / PERIOD) * 100);
  const bandW = W * 0.18;
  const bandEnd = r2(((SWEEP + 0.6) / PERIOD) * 100);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${TEXT}">
<title>${TEXT}</title>
<defs>
<pattern id="g" width="${PITCH}" height="${PITCH}" patternUnits="userSpaceOnUse"><circle cx="${PITCH / 2}" cy="${PITCH / 2}" r="${DOT / 2}" fill="#fff"/></pattern>
<mask id="m"><rect width="${W}" height="${H}" fill="url(#g)"/></mask>
<linearGradient id="i" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${W}" y2="0">${t.ink.map((c, i) => `<stop offset="${i / (t.ink.length - 1)}" stop-color="${c}"/>`).join("")}</linearGradient>
<linearGradient id="b"><stop offset="0" stop-color="${t.band}" stop-opacity="0"/><stop offset=".8" stop-color="${t.band}" stop-opacity=".55"/><stop offset="1" stop-color="${t.band}" stop-opacity="0"/></linearGradient>
</defs>
<style>
path{fill:none;stroke-linecap:round;stroke-width:${DOT}}
.f{fill:${t.faint}}
.l path{stroke:url(#i);opacity:.22;animation:l ${PERIOD}s cubic-bezier(.2,.8,.2,1) infinite both}
.c path{stroke:url(#i);animation:c 1.1s steps(1) infinite}
.s path{stroke:url(#i);opacity:0;animation:s ${PERIOD}s ease-in-out infinite both}
.b{animation:b ${PERIOD}s linear infinite both}
@keyframes l{0%{opacity:.22}${inPct}%{opacity:1}${holdPct}%{opacity:1}${outPct}%{opacity:.22}100%{opacity:.22}}
@keyframes c{0%{opacity:1}50%{opacity:.15}}
@keyframes s{0%{opacity:0}6%{opacity:.7}14%{opacity:0}100%{opacity:0}}
@keyframes b{0%{transform:translateX(${r2(-bandW)}px)}${bandEnd}%{transform:translateX(${W}px)}100%{transform:translateX(${W}px)}}
@media (prefers-reduced-motion:reduce){.l path,.c path{animation:none;opacity:1}.s,.b{display:none}}
</style>
<rect class="f" width="${W}" height="${H}" mask="url(#m)"/>
<g mask="url(#m)"><rect class="b" width="${r2(bandW)}" height="${H}" fill="url(#b)"/></g>
<g class="s">${sparks.join("")}</g>
<g class="l">${letters}</g>
<g class="c"><path d="${dotsPath(cursorDots)}"/></g>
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
