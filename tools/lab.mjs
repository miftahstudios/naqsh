// Shape lab: rasterise geometric motifs to ASCII and test them with the solver.
// Usage: node tools/lab.mjs  → prints each candidate and whether it passes.
import { check } from './solver.mjs';

const grid = (n, f) => Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => (f(x, y, n) ? '#' : '.')).join(''));
const c = (n) => (n - 1) / 2;
const shapes = {
  'star8-10': grid(10, (x, y, n) => { const dx = Math.abs(x - c(n)), dy = Math.abs(y - c(n)); return (Math.max(dx, dy) <= 3.2 || dx + dy <= 4.6); }),
  'star8-15': grid(15, (x, y, n) => { const dx = Math.abs(x - c(n)), dy = Math.abs(y - c(n)); const outer = Math.max(dx, dy) <= 5 || dx + dy <= 7; const inner = Math.max(dx, dy) <= 2 || dx + dy <= 2.5; return outer && !(inner && !(dx === 0 && dy === 0)); }),
  'rosette-15': grid(15, (x, y, n) => { const dx = x - c(n), dy = y - c(n); const r = Math.hypot(dx, dy); const a = Math.atan2(dy, dx); const petal = 4.2 + 2.6 * Math.abs(Math.cos(4 * a)); return r <= petal && !(r > 1.6 && r < 2.8); }),
  'diamond-lattice-10': grid(10, (x, y) => ((x + y) % 4 === 0 || (x - y + 40) % 4 === 0)),
};

for (const [name, rows] of Object.entries(shapes)) {
  const res = check(rows);
  console.log(`\n${name}: ${res.ok ? 'PASS' : 'FAIL ' + res.reason}`);
  console.log(rows.join('\n'));
}
