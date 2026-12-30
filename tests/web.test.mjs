// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { clues, count, generateLevel } from '../web/sudoku.js';
import { CODES, LANG_NAMES, STRINGS } from '../web/i18n.js';

const web = new URL('../web/', import.meta.url);

test('clue targets match the Android version', () => {
  assert.deepEqual([clues(0, 1), clues(0, 25), clues(0, 999)], [44, 38, 38]);
  assert.deepEqual([clues(1, 1), clues(1, 26), clues(1, 999)], [35, 30, 30]);
  assert.deepEqual([clues(2, 1), clues(2, 31), clues(2, 999)], [29, 24, 24]);
});

for (const d of [0, 1, 2]) {
  test(`difficulty ${d}: valid boards with one solution`, () => {
    for (const level of [1, 1, 10, 10, 50, 50]) {
      const { puzzle, solution } = generateLevel(d, level);
      for (let k = 0; k < 9; k++) {
        const nine = [...Array(9).keys()];
        for (const unit of [
          nine.map((i) => solution[k * 9 + i]),
          nine.map((i) => solution[i * 9 + k]),
          nine.map((i) => solution[(Math.floor(k / 3) * 3 + Math.floor(i / 3)) * 9 + (k % 3) * 3 + (i % 3)]),
        ]) assert.equal(new Set(unit).size, 9);
      }
      assert.ok(puzzle.every((v, i) => v === 0 || v === solution[i]));
      assert.equal(count(puzzle, 2), 1);
      const given = puzzle.filter(Boolean).length;
      assert.ok(given >= clues(d, level) && given <= clues(d, level) + 4, `${given} clues at level ${level}`);
    }
  });
}

test('boards are random', () => {
  assert.notDeepEqual(generateLevel(0, 1).solution, generateLevel(0, 1).solution);
});

test('every language has every string', () => {
  assert.equal(LANG_NAMES.length, CODES.length);
  for (const [k, v] of Object.entries(STRINGS)) assert.ok(v.length === CODES.length && v.every(Boolean), k);
});

test('files cached for offline play exist', () => {
  const list = readFileSync(new URL('sw.js', web), 'utf8').match(/FILES = \[([^\]]+)\]/)[1].match(/'[^']+'/g).map((s) => s.slice(1, -1));
  const have = [...readdirSync(web), ...readdirSync(new URL('icons/', web)).map((n) => 'icons/' + n)];
  for (const name of list.filter((n) => n !== './')) assert.ok(have.includes(name), name);
});
