import { clues } from '../web/sudoku.js';

/** Returns a well-formed copy of a player's progress, or null when it is malformed. */
export function cleanProgress(p) {
  const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
  const three = (a, min, max) => Array.isArray(a) && a.length === 3 && a.every((v) => int(v, min, max));
  const grid = (a, max) => Array.isArray(a) && a.length === 81 && a.every((v) => int(v, 0, max));
  if (!p || !three(p.level, 1, 1e6) || !three(p.cleared, 0, 1e6) || !three(p.best, 0, 1e8)
    || !int(p.points, 0, 1e7) || !int(p.stars, 0, 1e7)) return null;
  const out = { points: p.points, stars: p.stars, liked: p.liked === true, level: p.level, cleared: p.cleared, best: p.best, save: null };
  const s = p.save;
  if (s) {
    if (!int(s.diff, 0, 2) || !int(s.level, 1, 1e6) || !grid(s.puzzle, 9) || !grid(s.solution, 9) || !grid(s.cur, 9) || !grid(s.notes, 1023)
      || !int(s.elapsed, 0, 1e8) || !int(s.mistakes, 0, 1e6) || !int(s.hints, 0, 1e6) || !int(s.at, 0, 1e14)) return null;
    const { diff, level, puzzle, solution, cur, notes, elapsed, mistakes, hints, at } = s;
    out.save = { diff, level, puzzle, solution, cur, notes, elapsed, mistakes, hints, at };
  }
  return out;
}

/**
 * Checks one finished puzzle: a correct full grid that matches the clues, with no more clues than the
 * level allows, in a humanly possible time (auto-fill does part of the typing). This stops made-up numbers, not a script that really solves.
 */
export function cleanSolve(s) {
  if (!s || ![0, 1, 2].includes(s.diff) || !Number.isInteger(s.level) || s.level < 1 || !Number.isInteger(s.elapsed) || s.elapsed > 1e7
    || !/^[0-9]{81}$/.test(s.puzzle) || !/^[1-9]{81}$/.test(s.solution)) return null;
  const given = [...s.puzzle].filter((c) => c !== '0').length;
  if (given < 17 || given > clues(s.diff, s.level) + 4 || s.elapsed < (81 - given) / 4) return null;
  const units = new Set();
  for (let i = 0; i < 81; i++) {
    const v = s.solution[i], r = Math.floor(i / 9), c = i % 9;
    if (s.puzzle[i] !== '0' && s.puzzle[i] !== v) return null;
    units.add(`r${r}${v}`).add(`c${c}${v}`).add(`b${Math.floor(r / 3)}${Math.floor(c / 3)}${v}`);
  }
  return units.size === 243 ? { diff: s.diff, puzzle: s.puzzle, elapsed: s.elapsed } : null;
}
