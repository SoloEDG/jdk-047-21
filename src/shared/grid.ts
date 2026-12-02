import type { Grid } from './types';
export function emptyGrid(size: number): Grid {
  return Array<number>(size * size).fill(0);
}
export function gridHash(grid: Grid): string {
  let hash = 2166136261;
  for (const value of grid) {
    hash ^= value;
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
export function population(grid: Grid): number {
  return grid.reduce((sum, value) => sum + value, 0);
}
export function regionAt(x: number, y: number, size: number): number {
  return (y >= size / 2 ? 2 : 0) + (x >= size / 2 ? 1 : 0);
}
