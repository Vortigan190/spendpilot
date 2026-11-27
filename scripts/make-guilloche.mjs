// Draws SpendPilot's guilloché line work (the fine engraving of banknotes and
// share certificates) into public/patterns/. The files are static: run this
// again only to change the drawings.
//
//   node scripts/make-guilloche.mjs
//
// The SVGs are used as CSS masks (see .guilloche-* in src/app/globals.css), so
// the stroke colour here doesn't matter: the element's text colour shows through.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const OUT = path.resolve("public", "patterns");
mkdirSync(OUT, { recursive: true });

const n1 = (v) => (Math.round(v * 10) / 10).toString();

function pathFrom(points, close = false) {
  return points.map(([x, y], i) => `${i ? "L" : "M"}${n1(x)} ${n1(y)}`).join("") + (close ? "Z" : "");
}

function svg(width, height, body, strokeWidth) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" fill="none" stroke="#000" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">` +
    body +
    `</svg>\n`
  );
}

/** A braided ring: `strands` sine waves around a circle, each a step out of phase. */
function braid({ cx, cy, radius, amplitude, lobes, strands, step = 12 }) {
  const paths = [];
  const count = lobes * step;
  for (let k = 0; k < strands; k++) {
    const phase = (2 * Math.PI * k) / strands;
    const points = [];
    for (let i = 0; i < count; i++) {
      const a = (2 * Math.PI * i) / count;
      const r = radius + amplitude * Math.sin(lobes * a + phase);
      points.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    paths.push(`<path d="${pathFrom(points, true)}"/>`);
  }
  return paths.join("");
}

const circle = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`;

// 1. Rosette: concentric braids, tighter towards the centre.
{
  const c = { cx: 300, cy: 300 };
  const body =
    circle(300, 300, 296) +
    braid({ ...c, radius: 266, amplitude: 24, lobes: 30, strands: 4 }) +
    circle(300, 300, 236) +
    braid({ ...c, radius: 198, amplitude: 31, lobes: 18, strands: 5 }) +
    circle(300, 300, 160) +
    braid({ ...c, radius: 122, amplitude: 32, lobes: 12, strands: 6 }) +
    circle(300, 300, 84) +
    braid({ ...c, radius: 52, amplitude: 24, lobes: 8, strands: 4 }) +
    circle(300, 300, 22);
  writeFileSync(path.join(OUT, "rosette.svg"), svg(600, 600, body, 0.7));
}

// 2. Band: a woven ribbon, one period wide, repeated along x.
{
  const W = 96;
  const H = 40;
  const paths = [];
  const wave = (amplitude, periods, phase) => {
    const points = [];
    for (let x = 0; x <= W; x += 1.5) points.push([x, H / 2 + amplitude * Math.sin((2 * Math.PI * periods * x) / W + phase)]);
    return `<path d="${pathFrom(points)}"/>`;
  };
  for (let k = 0; k < 6; k++) paths.push(wave(14, 1, (2 * Math.PI * k) / 6));
  for (let k = 0; k < 4; k++) paths.push(wave(6.5, 2, (2 * Math.PI * k) / 4 + 0.4));
  paths.push(`<path d="M0 1.5H${W}"/>`, `<path d="M0 ${H - 1.5}H${W}"/>`);
  writeFileSync(path.join(OUT, "band.svg"), svg(W, H, paths.join(""), 0.6));
}

// 3. Field: the wavy hatching of security paper, seamless in both directions.
{
  const W = 240;
  const H = 120;
  const rows = 12;
  const paths = [];
  for (let j = 0; j < rows; j++) {
    const phase = (2 * Math.PI * j * 2) / rows;
    const y0 = (H / rows) * (j + 0.5);
    const points = [];
    for (let x = 0; x <= W; x += 4) points.push([x, y0 + 3.4 * Math.sin((2 * Math.PI * 2 * x) / W + phase)]);
    paths.push(`<path d="${pathFrom(points)}"/>`);
  }
  writeFileSync(path.join(OUT, "field.svg"), svg(W, H, paths.join(""), 0.6));
}

console.log("Wrote rosette.svg, band.svg, field.svg to public/patterns");
