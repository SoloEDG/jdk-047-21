import type { Instrument, Voice } from '../../../shared/types';
import { instrumentNames } from '../model/voices';
interface Props { voice: Voice; region: number; disabled: boolean; noteCount: number; onChange: (voice: Voice) => void }
export function VoiceStrip({ voice, region, disabled, noteCount, onChange }: Props) {
  function instrumentSelect(kind: 'birth' | 'death') {
    return <select aria-label={`${voice.name}${kind === 'birth' ? '出生' : '消亡'}乐器`} disabled={disabled} value={voice[kind]} onChange={e => onChange({ ...voice, [kind]: e.target.value as Instrument })}>
      {Object.entries(instrumentNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select>;
  }
  return <div className={`voice-strip region-${region}`}>
    <div className="voice-name"><i className="voice-dot"/><strong>{voice.name}</strong><span className="mono">{noteCount} 音</span><button aria-label={`${voice.name}静音`} aria-pressed={voice.muted} className={voice.muted ? 'muted' : ''} disabled={disabled} onClick={() => onChange({ ...voice, muted: !voice.muted })}>{voice.muted ? '静音' : '发声'}</button></div>
    <div className="voice-controls"><label>出生{instrumentSelect('birth')}</label><label>消亡{instrumentSelect('death')}</label><label>根音<input aria-label={`${voice.name}根音`} type="number" min="24" max="84" value={voice.root} disabled={disabled} onChange={e => onChange({ ...voice, root: Math.min(84, Math.max(24, Number(e.target.value))) })}/></label></div>
    <label className="gain-label">音量<input aria-label={`${voice.name}音量`} type="range" min="0" max="1" step="0.05" value={voice.gain} disabled={disabled} onChange={e => onChange({ ...voice, gain: Number(e.target.value) })}/><span>{Math.round(voice.gain * 100)}</span></label>
  </div>;
}
