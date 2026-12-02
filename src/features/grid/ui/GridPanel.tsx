import type { CellEvent, Grid } from '../../../shared/types';
import { population } from '../../../shared/grid';
import { GridCanvas } from './GridCanvas';
import type { PatternName } from '../model/patterns';
interface Props {
  grid: Grid; size: number; generation: number; events: CellEvent[]; disabled: boolean;
  onPaint: (from: number, to: number, value: number) => void; onPattern: (pattern: PatternName) => void;
}
export function GridPanel(props: Props) {
  const births = props.events.filter(event => event.kind === 'birth').length;
  return <section className="grid-panel" aria-label="网格演化">
    <div className="grid-title"><div><span className="eyebrow">CELLULAR STAGE</span><h2>网格演化</h2></div><span className="mono">{String(props.generation).padStart(4, '0')} <small>代</small></span></div>
    <div className="pattern-row"><span>初始图案</span>{([['garden', '花园'], ['gliders', '滑翔'], ['pulse', '脉冲'], ['random', '随机'], ['empty', '清空']] as [PatternName, string][]).map(([value, label]) => <button key={value} disabled={props.disabled} onClick={() => props.onPattern(value)}>{label}</button>)}</div>
    <div className="canvas-frame"><div className="region-tag tag-0">钟琴</div><div className="region-tag tag-1">拨弦</div><GridCanvas {...props} /><div className="region-tag tag-2">低音</div><div className="region-tag tag-3">打击</div></div>
    <div className="grid-stats"><span><i className="dot alive"/>存活 <strong data-testid="population">{population(props.grid)}</strong></span><span><i className="dot birth"/>出生 <strong data-testid="births">{births}</strong></span><span><i className="dot death"/>消亡 <strong data-testid="deaths">{props.events.length - births}</strong></span><span>24 × 24</span></div>
    <p className="hint">点击或拖动增删细胞 · 亮点表示本代出生 · 淡珊瑚表示消亡</p>
  </section>;
}
