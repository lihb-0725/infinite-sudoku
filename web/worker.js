import { generateLevel } from './sudoku.js';

onmessage = (e) => {
  const { id, diff, level } = e.data;
  postMessage({ id, ...generateLevel(diff, level) });
};
