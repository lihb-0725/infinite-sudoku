// Puzzle generator, ported from src/com/infinite/sudoku/SudokuGen.java.
// Full grid by randomized backtracking, then clue removal keeping a unique solution.

/** Target number of given clues: fewer as the level rises, within each difficulty band. */
export function clues(d, level) {
  const k = level - 1;
  if (d === 0) return 44 - Math.min(Math.floor(k / 4), 6); // 44 → 38
  if (d === 1) return 35 - Math.min(Math.floor(k / 5), 5); // 35 → 30
  return 29 - Math.min(Math.floor(k / 6), 5); // 29 → 24
}

export function generateLevel(d, level) {
  return generate(clues(d, level), d < 2, d === 2 ? 8 : 3);
}

/** @returns {{puzzle: number[], solution: number[]}} */
export function generate(targetClues, symmetric, attempts) {
  const solution = new Array(81).fill(0);
  fill(solution, 0);
  let best = null;
  let bestClues = 99;
  for (let a = 0; a < attempts; a++) {
    const p = solution.slice();
    let left = 81;
    for (const i of shuffle(Array.from({ length: 81 }, (_, n) => n))) {
      if (left <= targetClues) break;
      if (p[i] === 0) continue;
      const j = 80 - i;
      const vi = p[i];
      if (symmetric && j !== i && p[j] !== 0) {
        if (left - 2 < targetClues) continue;
        const vj = p[j];
        p[i] = p[j] = 0;
        if (count(p, 2) !== 1) { p[i] = vi; p[j] = vj; } else left -= 2;
      } else {
        p[i] = 0;
        if (count(p, 2) !== 1) p[i] = vi; else left--;
      }
    }
    if (left < bestClues) { bestClues = left; best = p; }
    if (left <= targetClues) break;
  }
  return { puzzle: best, solution };
}

/**
 * Cells to fill in for the player: the last empty cell of every row, column or box whose other cells are
 * right, then whatever that completes in turn. Starts next to `cell`, the player's move, if there is one.
 */
export function lastCells(cur, solution, cell = 0) {
  const g = cur.slice();
  const found = [];
  for (const queue = [cell, ...g.keys()]; queue.length;) {
    for (const unit of unitsOf(queue.shift())) {
      const open = unit.filter((i) => g[i] !== solution[i]);
      if (open.length !== 1 || g[open[0]]) continue; // a wrong number stops it
      g[open[0]] = solution[open[0]];
      found.push(open[0]);
      queue.unshift(open[0]);
    }
  }
  return found;
}

function unitsOf(cell) {
  const r = Math.floor(cell / 9), c = cell % 9, first = (r - (r % 3)) * 9 + c - (c % 3);
  const nine = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  return [nine.map((k) => r * 9 + k), nine.map((k) => k * 9 + c), nine.map((k) => first + Math.floor(k / 3) * 9 + (k % 3))];
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const boxOf = (r, c) => Math.floor(r / 3) * 3 + Math.floor(c / 3);

function canPlace(g, pos, v) {
  const r = Math.floor(pos / 9), c = pos % 9, b = boxOf(r, c);
  for (let i = 0; i < 81; i++) {
    if (g[i] !== v) continue;
    const y = Math.floor(i / 9), x = i % 9;
    if (y === r || x === c || boxOf(y, x) === b) return false;
  }
  return true;
}

function fill(g, pos) {
  if (pos === 81) return true;
  for (const v of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
    if (!canPlace(g, pos, v)) continue;
    g[pos] = v;
    if (fill(g, pos + 1)) return true;
    g[pos] = 0;
  }
  return false;
}

/** Count solutions, stopping at limit. */
export function count(grid, limit) {
  const g = grid.slice();
  const row = new Array(9).fill(0), col = new Array(9).fill(0), box = new Array(9).fill(0);
  for (let i = 0; i < 81; i++) {
    if (!g[i]) continue;
    const bit = 1 << g[i], r = Math.floor(i / 9), c = i % 9;
    row[r] |= bit; col[c] |= bit; box[boxOf(r, c)] |= bit;
  }
  return search(g, row, col, box, limit);
}

function bitCount(m) { let n = 0; while (m) { m &= m - 1; n++; } return n; }

function search(g, row, col, box, limit) {
  let best = -1, mask = 0, fewest = 10;
  for (let i = 0; i < 81; i++) {
    if (g[i]) continue;
    const r = Math.floor(i / 9), c = i % 9;
    const m = ~(row[r] | col[c] | box[boxOf(r, c)]) & 0x3fe;
    const n = bitCount(m);
    if (n === 0) return 0;
    if (n < fewest) { best = i; mask = m; fewest = n; if (n === 1) break; }
  }
  if (best < 0) return 1;
  const r = Math.floor(best / 9), c = best % 9, b = boxOf(r, c);
  let total = 0;
  for (let v = 1; v <= 9 && total < limit; v++) {
    const bit = 1 << v;
    if (!(mask & bit)) continue;
    g[best] = v; row[r] |= bit; col[c] |= bit; box[b] |= bit;
    total += search(g, row, col, box, limit - total);
    g[best] = 0; row[r] &= ~bit; col[c] &= ~bit; box[b] &= ~bit;
  }
  return total;
}
