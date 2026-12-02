import { emptyGrid } from '../../../shared/grid';
import type { Grid } from '../../../shared/types';
export type PatternName = 'garden' | 'gliders' | 'pulse' | 'random' | 'empty';
export function makePattern(name: PatternName, size: number, seed = 47): Grid {
  const grid = emptyGrid(size);
  const put = (x: number, y: number, points: number[][]) => {
    for (const [dx, dy] of points) grid[((y + dy) % size) * size + (x + dx) % size] = 1;
  };
  const glider = [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]];
  if (name === 'garden') {
    for (const [x, y] of [[3, 3], [15, 3], [3, 15], [15, 15]]) put(x, y, [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]]);
    put(9, 9, glider);
  }
  if (name === 'gliders') {
    put(2, 2, glider);
    put(15, 3, glider);
    put(4, 15, glider);
    put(16, 16, glider);
  }
  if (name === 'pulse') {
    for (const [x, y] of [[5, 5], [17, 5], [5, 17], [17, 17]]) put(x, y, [[0, 0], [1, 0], [2, 0]]);
  }
  if (name === 'random') {
    let state = seed >>> 0;
    for (let i = 0; i < grid.length; i++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      grid[i] = state / 4294967296 < 0.24 ? 1 : 0;
    }
  }
  return grid;
}
