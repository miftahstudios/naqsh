// Naqsh: Picture Logic. Plain JavaScript, no engine, no accounts, no trackers.
// Progress is saved on this device only (localStorage key below).
import { COURTYARDS, PUZZLES } from './puzzles.js';

const KEY = 'naqsh-v1';
const EMPTY = 0, FILL = 1, MARK = 2;

// ── Saved state ──
let save = { solved: {}, progress: {}, checked: {}, muted: false, seenHelp: false };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* fresh start */ }
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* storage full or blocked */ } };

// ── Puzzle helpers ──
const runsOf = (line) => {
  const out = []; let run = 0;
  for (const v of line) { if (v === 1) run++; else if (run) { out.push(run); run = 0; } }
  if (run) out.push(run);
  return out;
};
const solutionOf = (p) => Uint8Array.from(p.rows.join(''), (ch) => (ch === '#' ? 1 : 0));
const courtOf = (p) => COURTYARDS.find((c) => c.id === p.court);
const puzzlesIn = (courtId) => PUZZLES.filter((p) => p.court === courtId);
const courtDone = (courtId) => puzzlesIn(courtId).every((p) => save.solved[p.id]);
const courtOpen = (courtId) => {
  const i = COURTYARDS.findIndex((c) => c.id === courtId);
  return i === 0 || courtDone(COURTYARDS[i - 1].id);
};

// ── Sound: short synthesised taps and a frame-drum flourish. No music. ──
let audio;
let lastTap = 0;
const ac = () => (audio ||= new (window.AudioContext || window.webkitAudioContext)());
function tone(freq, start, dur, vol, type = 'triangle', drop = 0.5) {
  const a = ac(), t = a.currentTime + start;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(freq * drop, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
const sound = {
  tap(kind) {
    if (save.muted) return;
    const now = performance.now();
    if (now - lastTap < 35) return;
    lastTap = now;
    kind === MARK ? tone(520, 0, 0.05, 0.12) : kind === FILL ? tone(1050, 0, 0.045, 0.14) : tone(760, 0, 0.035, 0.08);
  },
  flourish() {
    if (save.muted) return;
    [[0, 150, 0.5], [0.16, 150, 0.4], [0.32, 210, 0.45], [0.56, 120, 0.6]].forEach(([s, f, v]) => tone(f, s, 0.35, v, 'sine', 0.4));
  },
};

// ── Elements ──
const $ = (id) => document.getElementById(id);
const el = {
  home: $('home'), play: $('play'), courts: $('courts'), back: $('back'), title: $('title'),
  where: $('where'), board: $('board'), wrap: $('wrap'), msg: $('msg'),
  fill: $('mode-fill'), mark: $('mode-mark'), undo: $('undo'), redo: $('redo'), zoom: $('zoom'),
  restart: $('restart'), check: $('check'), solved: $('solved'), reveal: $('reveal'),
  solvedName: $('solved-name'), solvedStar: $('solved-star'), next: $('next'), toCourt: $('to-court'),
  actions: $('puzzle-actions'), help: $('help'), helpBtn: $('help-btn'), mute: $('mute'),
};

// ── Small picture of a solved puzzle ──
function drawPicture(canvas, p, scale) {
  const n = p.rows.length, s = scale || Math.floor(canvas.width / n);
  canvas.width = canvas.height = n * s;
  const g = canvas.getContext('2d');
  g.fillStyle = '#0e2a1d'; g.fillRect(0, 0, n * s, n * s);
  g.fillStyle = '#e8c84a';
  p.rows.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === '#') g.fillRect(c * s, r * s, s, s); }));
}

// ── Courtyard list ──
function renderHome() {
  el.courts.innerHTML = '';
  for (const court of COURTYARDS) {
    const list = puzzlesIn(court.id);
    const open = courtOpen(court.id);
    const solved = list.filter((p) => save.solved[p.id]).length;
    const stars = list.filter((p) => save.solved[p.id]?.star).length;
    const box = document.createElement('section');
    box.className = 'court' + (open ? '' : ' locked') + (solved === list.length ? ' done' : '');
    const prev = COURTYARDS[COURTYARDS.indexOf(court) - 1];
    const sub = !open
      ? `Finish ${prev.name} to open this courtyard.`
      : solved === list.length
        ? `Courtyard complete · ${stars} of ${list.length} gold stars`
        : `${court.blurb} ${solved} of ${list.length} solved · ${court.size}×${court.size}`;
    box.innerHTML = `<h2>${court.name}</h2><p class="sub">${sub}</p><div class="tiles"></div>`;
    const tiles = box.querySelector('.tiles');
    list.forEach((p, i) => {
      const b = document.createElement('button');
      b.className = 'tile';
      b.disabled = !open;
      const s = save.solved[p.id];
      if (s) {
        const cv = document.createElement('canvas');
        drawPicture(cv, p, 4);
        b.append(cv);
        b.setAttribute('aria-label', `${p.name}, solved${s.star ? ', gold star' : ''}`);
        if (s.star) b.insertAdjacentHTML('beforeend', '<span class="star" aria-hidden="true">★</span>');
      } else {
        b.textContent = i + 1;
        b.setAttribute('aria-label', `Pattern ${i + 1}${save.progress[p.id] ? ', in progress' : ''}${open ? '' : ', locked'}`);
        if (save.progress[p.id]) b.insertAdjacentHTML('beforeend', '<span class="dot" aria-hidden="true"></span>');
      }
      b.addEventListener('click', () => { location.hash = 'p=' + p.id; });
      tiles.append(b);
    });
    el.courts.append(box);
  }
}

// ── Current puzzle ──
let P = null;      // puzzle
let N = 0;
let sol = null;    // Uint8Array
let state = null;  // Uint8Array of EMPTY/FILL/MARK
let cells = [];
let rowClueEls = [], colClueEls = [];
let undoStack = [], redoStack = [];
let mode = FILL;
let won = false;
let cursor = { r: 0, c: 0 };
let zoomed = false;

function openPuzzle(p) {
  P = p; N = p.rows.length; sol = solutionOf(p);
  const saved = save.progress[p.id];
  state = saved && saved.length === N * N ? Uint8Array.from(saved, Number) : new Uint8Array(N * N);
  undoStack = []; redoStack = []; won = false; cursor = { r: 0, c: 0 };
  zoomed = false;
  const court = courtOf(p), list = puzzlesIn(court.id), idx = list.indexOf(p);
  el.where.textContent = `${court.name} · pattern ${idx + 1} of ${list.length}`;
  el.solved.hidden = true;
  el.actions.hidden = false;
  el.msg.textContent = '';
  el.zoom.hidden = N < 15;
  buildBoard();
  refresh();
  if (save.solved[p.id]) el.msg.textContent = `You solved this one${save.solved[p.id].star ? ' with a gold star' : ''}. Play it again any time.`;
  if (!save.seenHelp) { save.seenHelp = true; persist(); el.help.showModal(); }
}

function buildBoard() {
  const b = el.board;
  b.innerHTML = '';
  b.classList.remove('won');
  b.style.setProperty('--n', N);
  cells = []; rowClueEls = []; colClueEls = [];
  const solRow = (r) => Array.from({ length: N }, (_, c) => sol[r * N + c]);
  const solCol = (c) => Array.from({ length: N }, (_, r) => sol[r * N + c]);
  const clueHtml = (runs) => (runs.length ? runs : [0]).map((n) => `<span>${n}</span>`).join('');
  b.append(Object.assign(document.createElement('div'), { className: 'corner' }));
  for (let c = 0; c < N; c++) {
    const d = document.createElement('div');
    d.className = 'cclue';
    d.innerHTML = clueHtml(runsOf(solCol(c)));
    d.setAttribute('aria-label', `Column ${c + 1} clue: ${runsOf(solCol(c)).join(' ') || '0'}`);
    colClueEls.push(d); b.append(d);
  }
  for (let r = 0; r < N; r++) {
    const d = document.createElement('div');
    d.className = 'rclue';
    d.innerHTML = clueHtml(runsOf(solRow(r)));
    d.setAttribute('aria-label', `Row ${r + 1} clue: ${runsOf(solRow(r)).join(' ') || '0'}`);
    rowClueEls.push(d); b.append(d);
    for (let c = 0; c < N; c++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.setAttribute('role', 'gridcell');
      if (c === 0) cell.classList.add('c0');
      if (r === 0) cell.classList.add('r0');
      if (c === N - 1) cell.classList.add('cr'); else if ((c + 1) % 5 === 0) cell.classList.add('c5');
      if (r === N - 1) cell.classList.add('rb'); else if ((r + 1) % 5 === 0) cell.classList.add('r5');
      cell.dataset.i = r * N + c;
      cells.push(cell); b.append(cell);
    }
  }
  sizeBoard();
}

function sizeBoard() {
  if (!P) return;
  // Fit the whole board (clues included) into the space the layout leaves for it, so nothing scrolls.
  const m = Math.max(1, ...colClueEls.map((e) => e.children.length)); // most clue numbers stacked above a column
  let size = 44;
  for (let pass = 0; pass < 2; pass++) { // row-clue width depends on the size, so settle it twice
    el.board.style.setProperty('--cell', size + 'px');
    const clueW = Math.max(...rowClueEls.map((e) => e.scrollWidth)) || 40;
    const wrapW = el.wrap.clientWidth || 340, wrapH = (el.wrap.clientHeight || window.innerHeight - 330) - 6; // 6px slack for rounding
    const byWidth = Math.floor((wrapW - clueW - 12) / N);
    // board height = padding (12) + column clues (m lines of max(11px, 0.42 cell) at 1.15 line height) + N cells
    let byHeight = (wrapH - 12) / (N + 0.483 * m);
    if (byHeight < 26.2) byHeight = (wrapH - 12 - 12.65 * m) / N;
    size = Math.max(18, Math.min(44, byWidth, Math.floor(byHeight)));
  }
  if (zoomed) size = 36;
  el.board.style.setProperty('--cell', size + 'px');
  el.wrap.classList.toggle('zoomed', zoomed);
  el.zoom.setAttribute('aria-pressed', String(zoomed));
}

const lineOf = (i, axis) => {
  const r = Math.floor(i / N), c = i % N;
  return Array.from({ length: N }, (_, k) => (axis === 'row' ? r * N + k : k * N + c));
};
const sameRuns = (a, b) => a.length === b.length && a.every((v, k) => v === b[k]);

function refresh() {
  for (let i = 0; i < cells.length; i++) {
    const v = state[i], cell = cells[i];
    cell.classList.toggle('f', v === FILL);
    cell.classList.toggle('m', v === MARK);
    const r = Math.floor(i / N) + 1, c = (i % N) + 1;
    cell.setAttribute('aria-label', `Row ${r}, column ${c}, ${v === FILL ? 'filled' : v === MARK ? 'marked empty' : 'blank'}`);
  }
  for (let r = 0; r < N; r++) {
    const idx = lineOf(r * N, 'row');
    rowClueEls[r].classList.toggle('ok', sameRuns(runsOf(idx.map((i) => (state[i] === FILL ? 1 : 0))), runsOf(idx.map((i) => sol[i]))));
  }
  for (let c = 0; c < N; c++) {
    const idx = lineOf(c, 'col');
    colClueEls[c].classList.toggle('ok', sameRuns(runsOf(idx.map((i) => (state[i] === FILL ? 1 : 0))), runsOf(idx.map((i) => sol[i]))));
  }
  showCursor();
  el.undo.disabled = !undoStack.length || won;
  el.redo.disabled = !redoStack.length || won;
}

function showCursor(hoverIndex) {
  const i = hoverIndex ?? cursor.r * N + cursor.c;
  const r = Math.floor(i / N), c = i % N;
  cells.forEach((cell, k) => {
    cell.classList.toggle('hl', !won && (Math.floor(k / N) === r || k % N === c));
    cell.classList.toggle('cur', !won && document.activeElement === el.board && k === cursor.r * N + cursor.c);
  });
  rowClueEls.forEach((e, k) => e.classList.toggle('hl', !won && k === r));
  colClueEls.forEach((e, k) => e.classList.toggle('hl', !won && k === c));
}

function commit(before) {
  if (before.every((v, i) => v === state[i])) return;
  undoStack.push(before);
  if (undoStack.length > 200) undoStack.shift();
  redoStack = [];
  afterChange();
}
function afterChange() {
  save.progress[P.id] = state.join('');
  persist();
  el.msg.textContent = '';
  refresh();
  checkWin();
}

function checkWin() {
  for (let i = 0; i < sol.length; i++) if ((state[i] === FILL) !== (sol[i] === 1)) return;
  won = true;
  const star = !save.checked[P.id];
  const had = save.solved[P.id];
  save.solved[P.id] = { star: star || !!had?.star };
  delete save.progress[P.id];
  delete save.checked[P.id];
  persist();
  el.board.classList.add('won');
  refresh();
  sound.flourish();
  drawPicture(el.reveal, P, 20);
  el.solvedName.textContent = P.name;
  el.solvedStar.textContent = star ? '★ Gold star: solved without Check' : 'Solved. Try again without Check for a gold star.';
  const list = puzzlesIn(P.court);
  const nextP = nextPuzzle();
  el.next.hidden = !nextP;
  el.next.textContent = nextP && nextP.court !== P.court ? `Open ${courtOf(nextP).name}` : 'Next pattern';
  if (list.every((p) => save.solved[p.id])) el.solvedStar.textContent += ` · ${courtOf(P).name} is complete!`;
  el.solved.hidden = false;
  el.actions.hidden = true;
  el.solved.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
}

function nextPuzzle() {
  const i = PUZZLES.indexOf(P);
  for (let k = 1; k < PUZZLES.length; k++) {
    const q = PUZZLES[(i + k) % PUZZLES.length];
    if (!save.solved[q.id] && courtOpen(q.court)) return q;
  }
  return null;
}

// ── Input: tap, drag along a line, right-click to mark ──
let stroke = null;
const indexAt = (x, y) => {
  const t = document.elementFromPoint(x, y)?.closest?.('.cell');
  return t && el.board.contains(t) ? +t.dataset.i : -1;
};
function paint(i) {
  const v = state[i];
  if (stroke.target === EMPTY ? v === stroke.want : v === EMPTY) {
    state[i] = stroke.target;
    stroke.changed = true;
    sound.tap(stroke.target);
  }
}
el.board.addEventListener('pointerdown', (e) => {
  if (won) return;
  const cell = e.target.closest('.cell');
  if (!cell || (e.button !== 0 && e.button !== 2)) return;
  e.preventDefault();
  el.board.focus({ preventScroll: true });
  const i = +cell.dataset.i;
  const want = e.button === 2 ? MARK : mode;
  stroke = { want, target: state[i] === want ? EMPTY : want, start: i, before: state.slice(), axis: null, changed: false };
  cursor = { r: Math.floor(i / N), c: i % N };
  el.board.setPointerCapture(e.pointerId);
  paint(i);
  refresh();
});
el.board.addEventListener('pointermove', (e) => {
  if (!stroke) {
    if (e.pointerType === 'mouse' && !won) { const i = indexAt(e.clientX, e.clientY); if (i >= 0) showCursor(i); }
    return;
  }
  const i = indexAt(e.clientX, e.clientY);
  if (i < 0) return;
  const r0 = Math.floor(stroke.start / N), c0 = stroke.start % N;
  let r = Math.floor(i / N), c = i % N;
  if (!stroke.axis && (r !== r0 || c !== c0)) stroke.axis = Math.abs(r - r0) >= Math.abs(c - c0) ? 'col' : 'row';
  if (stroke.axis === 'row') r = r0; else if (stroke.axis === 'col') c = c0;
  const [a, b] = stroke.axis === 'row' ? [c0, c] : [r0, r];
  for (let k = Math.min(a, b); k <= Math.max(a, b); k++) paint(stroke.axis === 'row' ? r0 * N + k : k * N + c0);
  cursor = { r, c };
  refresh();
});
const endStroke = () => {
  if (!stroke) return;
  const s = stroke; stroke = null;
  if (s.changed) commit(s.before); else refresh();
};
el.board.addEventListener('pointerup', endStroke);
el.board.addEventListener('pointercancel', endStroke);
el.board.addEventListener('contextmenu', (e) => e.preventDefault());
el.board.addEventListener('pointerleave', () => { if (!stroke) showCursor(); });
el.board.addEventListener('focus', () => showCursor());
el.board.addEventListener('blur', () => showCursor());

el.board.addEventListener('keydown', (e) => {
  if (won) return;
  const moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  if (moves[e.key]) {
    e.preventDefault();
    const [dr, dc] = moves[e.key];
    cursor = { r: Math.min(N - 1, Math.max(0, cursor.r + dr)), c: Math.min(N - 1, Math.max(0, cursor.c + dc)) };
    cells[cursor.r * N + cursor.c].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return showCursor();
  }
  const key = e.key.toLowerCase();
  if (key === ' ' || key === 'enter' || key === 'x') {
    e.preventDefault();
    const i = cursor.r * N + cursor.c, want = key === 'x' ? MARK : FILL;
    const before = state.slice();
    stroke = { want, target: state[i] === want ? EMPTY : want, changed: false };
    paint(i); stroke = null;
    commit(before);
  }
});

// ── Tools ──
function setMode(m) {
  mode = m;
  el.fill.setAttribute('aria-checked', String(m === FILL));
  el.mark.setAttribute('aria-checked', String(m === MARK));
}
el.fill.addEventListener('click', () => setMode(FILL));
el.mark.addEventListener('click', () => setMode(MARK));
el.undo.addEventListener('click', () => { if (!undoStack.length || won) return; redoStack.push(state); state = undoStack.pop(); afterChange(); });
el.redo.addEventListener('click', () => { if (!redoStack.length || won) return; undoStack.push(state); state = redoStack.pop(); afterChange(); });
document.addEventListener('keydown', (e) => {
  if (el.play.hidden || !(e.ctrlKey || e.metaKey)) return;
  if (e.key.toLowerCase() === 'z') { e.preventDefault(); (e.shiftKey ? el.redo : el.undo).click(); }
  if (e.key.toLowerCase() === 'y') { e.preventDefault(); el.redo.click(); }
});
el.restart.addEventListener('click', () => {
  if (won || state.every((v) => v === EMPTY)) return;
  const before = state.slice();
  state = new Uint8Array(N * N);
  commit(before);
  el.msg.textContent = 'Started again. Undo brings your work back.';
});
el.check.addEventListener('click', () => {
  if (won) return;
  save.checked[P.id] = true; persist();
  const wrong = [];
  state.forEach((v, i) => { if ((v === FILL && !sol[i]) || (v === MARK && sol[i])) wrong.push(i); });
  wrong.forEach((i) => cells[i].classList.add('wrong'));
  setTimeout(() => wrong.forEach((i) => cells[i]?.classList.remove('wrong')), 1800);
  el.msg.textContent = wrong.length
    ? `${wrong.length} square${wrong.length > 1 ? 's are' : ' is'} wrong, shown in red.`
    : 'No mistakes so far. Keep going!';
});
el.zoom.addEventListener('click', () => {
  zoomed = !zoomed; sizeBoard();
  el.msg.textContent = zoomed ? 'Zoomed in. Drag the number clues to move around.' : '';
});
el.next.addEventListener('click', () => { const q = nextPuzzle(); if (q) location.hash = 'p=' + q.id; });
el.toCourt.addEventListener('click', () => { location.hash = ''; });
el.back.addEventListener('click', () => { location.hash = ''; });
el.helpBtn.addEventListener('click', () => el.help.showModal());
el.mute.addEventListener('click', () => { save.muted = !save.muted; persist(); showMute(); });
function showMute() {
  el.mute.textContent = save.muted ? '🔇' : '🔊';
  el.mute.setAttribute('aria-pressed', String(save.muted));
  el.mute.setAttribute('aria-label', save.muted ? 'Sound off' : 'Sound on');
}
window.addEventListener('resize', () => sizeBoard());

// ── Screens ──
function route() {
  const id = (location.hash.match(/^#p=(\w+)$/) || [])[1];
  const p = PUZZLES.find((q) => q.id === id);
  if (p && courtOpen(p.court)) {
    el.home.hidden = true; el.play.hidden = false; el.back.hidden = false;
    openPuzzle(p);
    document.querySelector('main').scrollTop = 0;
  } else {
    P = null;
    el.home.hidden = false; el.play.hidden = true; el.back.hidden = true;
    renderHome();
  }
}
window.addEventListener('hashchange', route);
showMute();
route();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
