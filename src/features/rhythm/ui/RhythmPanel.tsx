import type { Rhythm, Voice } from '../../../shared/types';
import { toggleGate } from '../lib/clock';
import { StepRow } from './StepRow';
interface Props { rhythm: Rhythm; voices: Voice[]; generation: number; disabled: boolean; onChange: (rhythm: Rhythm) => void }
export function RhythmPanel({ rhythm, voices, generation, disabled, onChange }: Props) {
  return <section className="panel rhythm-panel" aria-label="节奏编排">
    <div className="section-heading"><div><h2>节奏编排</h2><p className="hint">每步演化一代 · 关闭步只静音，网格继续演化</p></div><label className="tempo">BPM<input aria-label="BPM" type="number" min="40" max="200" value={rhythm.bpm} disabled={disabled} onChange={e => onChange({ ...rhythm, bpm: Math.min(200, Math.max(40, Number(e.target.value))) })}/></label></div>
    {rhythm.gates.map((row, region) => <StepRow key={region} name={voices[region].name} region={region} gates={row} step={generation === 0 ? -1 : (generation - 1) % 16} disabled={disabled} onToggle={step => onChange(toggleGate(rhythm, region, step))}/>)}
  </section>;
}
