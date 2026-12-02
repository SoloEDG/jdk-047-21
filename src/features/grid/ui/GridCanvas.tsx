import { useEffect, useRef } from 'react';
import type { CellEvent, Grid } from '../../../shared/types';
import { regionAt } from '../../../shared/grid';
interface Props { grid: Grid; size: number; events: CellEvent[]; disabled: boolean; onPaint: (from: number, to: number, value: number) => void }
const colors = ['#367e89', '#d77b60', '#7472a3', '#af8d4e'];
export function GridCanvas({ grid, size, events, disabled, onPaint }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stroke = useRef<{ last: number; value: number } | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!context || !canvas) return;
    const step = canvas.width / size;
    context.clearRect(0, 0, canvas.width, canvas.height);
    const changed = new Map(events.map(event => [event.index, event.kind]));
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const index = y * size + x;
        const region = regionAt(x, y, size);
        context.fillStyle = grid[index] ? colors[region] : changed.get(index) === 'death' ? '#dfbfb4' : '#e7e9eb';
        const inset = grid[index] ? 2.4 : 1.8;
        context.beginPath();
        context.roundRect(x * step + inset, y * step + inset, step - inset * 2, step - inset * 2, grid[index] ? 4 : 2);
        context.fill();
        if (changed.get(index) === 'birth') {
          context.fillStyle = '#fff6df';
          context.beginPath();
          context.arc(x * step + step / 2, y * step + step / 2, 2.3, 0, Math.PI * 2);
          context.fill();
        }
      }
    }
    context.strokeStyle = '#bcc4ce';
    context.setLineDash([4, 6]);
    context.beginPath();
    context.moveTo(canvas.width / 2, 0); context.lineTo(canvas.width / 2, canvas.height);
    context.moveTo(0, canvas.height / 2); context.lineTo(canvas.width, canvas.height / 2);
    context.stroke();
  }, [grid, size, events]);
  function locate(event: React.PointerEvent<HTMLCanvasElement>): number {
    const box = event.currentTarget.getBoundingClientRect();
    const x = Math.min(size - 1, Math.max(0, Math.floor((event.clientX - box.left) / box.width * size)));
    const y = Math.min(size - 1, Math.max(0, Math.floor((event.clientY - box.top) / box.height * size)));
    return y * size + x;
  }
  function apply(index: number) {
    const current = stroke.current;
    if (!current) return;
    onPaint(current.last, index, current.value);
    current.last = index;
  }
  return <canvas ref={canvasRef} width={624} height={624} aria-label="24乘24演化网格，点击或拖动绘制细胞" role="img"
    onPointerDown={event => {
      if (disabled || event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      const index = locate(event);
      stroke.current = { last: index, value: grid[index] ? 0 : 1 };
      apply(index);
    }}
    onPointerMove={event => { if (!disabled && stroke.current) apply(locate(event)); }}
    onPointerUp={() => { stroke.current = null; }} onPointerCancel={() => { stroke.current = null; }} onLostPointerCapture={() => { stroke.current = null; }} />;
}
