import type { Note, Voice } from '../../../shared/types';
import { VoiceStrip } from './VoiceStrip';
interface Props { voices: Voice[]; notes: Note[]; disabled: boolean; onChange: (voices: Voice[]) => void }
export function MappingPanel({ voices, notes, disabled, onChange }: Props) {
  return <section className="panel mapping-panel" aria-label="声部映射">
    <div className="section-heading"><h2>声部映射</h2><span className="small-label">四象限 / 五声音阶</span></div>
    <div>{voices.map((voice, region) => <VoiceStrip key={region} voice={voice} region={region} disabled={disabled} noteCount={notes.filter(note => note.region === region).length} onChange={next => onChange(voices.map((value, index) => index === region ? next : value))}/>)}</div>
    <p className="hint">越高音越高，越靠左声像越偏左。每声部每代保留前八个变化。</p>
  </section>;
}
