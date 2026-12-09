// Line-logic nonogram solver. A puzzle "passes" only if pure line logic (no guessing)
// fills in every cell and the result equals the drawn picture — that proves the picture
// has exactly one solution and that a player can reach it by reasoning alone.
//
// Cells: 1 = filled, 0 = empty, -1 = unknown.

export function cluesOf(line) {
  const out = [];
  let run = 0;
  for (const c of line) {
    if (c === 1) run++;
    else if (run) { out.push(run); run = 0; }
  }
  if (run) out.push(run);
  return out.length ? out : [0];
}

export function parse(rows) {
  return rows.map((r) => [...r].map((ch) => (ch === '#' ? 1 : 0)));
}

// All placements of the clue in a line of length n consistent with `known`; returns the
// per-cell intersection (1/0 where every placement agrees, -1 otherwise) or null if none fit.
function solveLine(clue, known) {
  const n = known.length;
  const blocks = clue[0] === 0 ? [] : clue;
  let canFill = new Array(n).fill(false);
  let canEmpty = new Array(n).fill(false);
  let any = false;
  const memo = new Map();
  // fits(b, pos): can blocks[b..] be placed starting at pos or later, consistent with known?
  const fits = (b, pos) => {
    const key = b * (n + 2) + pos;
    if (memo.has(key)) return memo.get(key);
    let ok = false;
    if (b === blocks.length) {
      ok = true;
      for (let i = pos; i < n; i++) if (known[i] === 1) { ok = false; break; }
    } else {
      const len = blocks[b];
      for (let start = pos; start + len <= n; start++) {
        // cells pos..start-1 must be allowed empty
        let gapOk = true;
        for (let i = pos; i < start; i++) if (known[i] === 1) { gapOk = false; break; }
        if (!gapOk) break;
        let blockOk = true;
        for (let i = start; i < start + len; i++) if (known[i] === 0) { blockOk = false; break; }
        if (!blockOk) continue;
        const end = start + len;
        if (end < n && known[end] === 1) continue;
        if (fits(b + 1, end < n ? end + 1 : end)) { ok = true; break; }
      }
    }
    memo.set(key, ok);
    return ok;
  };
  // Enumerate placements via DFS guided by `fits` to mark possible fill/empty cells.
  const walk = (b, pos, marks) => {
    if (b === blocks.length) {
      for (let i = pos; i < n; i++) if (known[i] === 1) return;
      any = true;
      for (let i = 0; i < n; i++) (marks[i] ? (canFill[i] = true) : (canEmpty[i] = true));
      return;
    }
    const len = blocks[b];
    for (let start = pos; start + len <= n; start++) {
      let gapOk = true;
      for (let i = pos; i < start; i++) if (known[i] === 1) { gapOk = false; break; }
      if (!gapOk) break;
      let blockOk = true;
      for (let i = start; i < start + len; i++) if (known[i] === 0) { blockOk = false; break; }
      if (!blockOk) continue;
      const end = start + len;
      if (end < n && known[end] === 1) continue;
      const next = end < n ? end + 1 : end;
      if (!fits(b + 1, next)) continue;
      const m = marks.slice();
      for (let i = start; i < end; i++) m[i] = 1;
      walk(b + 1, next, m);
    }
  };
  // Placement counts can explode on long lines; cap enumeration by working per-cell instead.
  if (n > 20) throw new Error('line too long');
  walk(0, 0, new Array(n).fill(0));
  if (!any) return null;
  return known.map((_, i) => (canFill[i] && !canEmpty[i] ? 1 : !canFill[i] && canEmpty[i] ? 0 : -1));
}

export function lineSolve(rowClues, colClues) {
  const H = rowClues.length, W = colClues.length;
  const g = Array.from({ length: H }, () => new Array(W).fill(-1));
  let changed = true, passes = 0;
  while (changed) {
    changed = false; passes++;
    for (let r = 0; r < H; r++) {
      const res = solveLine(rowClues[r], g[r]);
      if (!res) return { ok: false, grid: g, passes, contradiction: true };
      for (let c = 0; c < W; c++) if (res[c] !== -1 && g[r][c] === -1) { g[r][c] = res[c]; changed = true; }
    }
    for (let c = 0; c < W; c++) {
      const col = g.map((row) => row[c]);
      const res = solveLine(colClues[c], col);
      if (!res) return { ok: false, grid: g, passes, contradiction: true };
      for (let r = 0; r < H; r++) if (res[r] !== -1 && g[r][c] === -1) { g[r][c] = res[r]; changed = true; }
    }
  }
  const unknown = g.flat().filter((x) => x === -1).length;
  return { ok: unknown === 0, grid: g, passes, unknown };
}

export function check(rows) {
  const sol = parse(rows);
  const H = sol.length, W = sol[0].length;
  if (sol.some((r) => r.length !== W)) return { ok: false, reason: 'ragged rows' };
  const rowClues = sol.map(cluesOf);
  const colClues = sol[0].map((_, c) => cluesOf(sol.map((r) => r[c])));
  const res = lineSolve(rowClues, colClues);
  if (!res.ok) return { ok: false, reason: `line logic stalls with ${res.unknown} unknown cells`, grid: res.grid };
  const same = res.grid.every((r, i) => r.every((v, j) => v === sol[i][j]));
  return same ? { ok: true, passes: res.passes, filled: sol.flat().filter(Boolean).length / (H * W) } : { ok: false, reason: 'solution differs' };
}
