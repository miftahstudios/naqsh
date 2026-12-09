// Checks every puzzle: right size, unique solution reachable by line logic alone.
// Exit code 1 if any puzzle fails. Run: node tools/check-puzzles.mjs
import { PUZZLES, COURTYARDS } from '../puzzles.js';
import { check } from './solver.mjs';

let bad = 0;
const ids = new Set();
for (const p of PUZZLES) {
  const size = COURTYARDS.find((c) => c.id === p.court)?.size;
  const problems = [];
  if (ids.has(p.id)) problems.push('duplicate id');
  ids.add(p.id);
  if (p.rows.length !== size || p.rows.some((r) => r.length !== size)) problems.push(`not ${size}×${size}`);
  if (!p.rows.join('').includes('#')) problems.push('empty');
  let res = { ok: false };
  if (!problems.length) {
    res = check(p.rows);
    if (!res.ok) problems.push(res.reason);
  }
  if (problems.length) {
    bad++;
    console.log(`FAIL ${p.id} ${p.name}: ${problems.join('; ')}`);
    if (res.grid) console.log(res.grid.map((r) => r.map((v) => (v === 1 ? '#' : v === 0 ? '.' : '?')).join('')).join('\n'));
  } else {
    console.log(`ok   ${p.id} ${p.name} (${Math.round(res.filled * 100)}% filled, ${res.passes} passes)`);
  }
}
console.log(`\n${PUZZLES.length - bad}/${PUZZLES.length} puzzles pass`);
process.exit(bad ? 1 : 0);
