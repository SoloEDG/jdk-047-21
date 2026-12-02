import type { Rule } from '../../../shared/types';
import { rulePresets } from '../model/presets';
import { ruleLabel, toggleCount } from '../lib/rule';
import { CountSelector } from './CountSelector';
interface Props { rule: Rule; disabled: boolean; onChange: (rule: Rule) => void }
export function RulesPanel({ rule, disabled, onChange }: Props) {
  return <section className="panel rules-panel" aria-label="规则编辑">
    <div className="section-heading"><h2>规则编辑</h2><span className="mono rule-code">{ruleLabel(rule)}</span></div>
    <div className="preset-row">{rulePresets.map(preset => <button key={preset.name} disabled={disabled} className={ruleLabel(preset.rule) === ruleLabel(rule) ? 'active' : ''} onClick={() => onChange({ ...preset.rule, boundary: rule.boundary })}>{preset.name}</button>)}</div>
    <CountSelector label="出生 · 相邻存活数" values={rule.birth} disabled={disabled} onToggle={n => onChange(toggleCount(rule, 'birth', n))} />
    <CountSelector label="存活 · 相邻存活数" values={rule.survive} disabled={disabled} onToggle={n => onChange(toggleCount(rule, 'survive', n))} />
    <label className="inline-label">边界<select aria-label="边界" disabled={disabled} value={rule.boundary} onChange={e => onChange({ ...rule, boundary: e.target.value as Rule['boundary'] })}><option value="wrap">环绕相接</option><option value="wall">边缘外全为空</option></select></label>
  </section>;
}
