import type { Grid } from '../../../shared/types';
export function paintLine(grid: Grid, size: number, from: number, to: number, value: number): Grid {
  const result = [...grid];
  let x = from % size;
  let y = Math.floor(from / size);
  const targetX = to % size;
  const targetY = Math.floor(to / size);
  const dx = Math.abs(targetX - x);
  const dy = -Math.abs(targetY - y);
  const sx = x < targetX ? 1 : -1;
  const sy = y < targetY ? 1 : -1;
  let error = dx + dy;
  for (;;) {
    result[y * size + x] = value;
    if (x === targetX && y === targetY) return result;
    const twice = 2 * error;
    if (twice >= dy) { error += dy; x += sx; }
    if (twice <= dx) { error += dx; y += sy; }
  }
}
