import type { Performance, Rule } from '../../../shared/types';
import type { RuleId } from '../model/types';

function sortedCounts(values: number[]): string {
  return [...new Set(values)].sort((a, b) => a - b).join(',');
}

export function ruleId(rule: Rule): RuleId {
  return `B[${sortedCounts(rule.birth)}]/S[${sortedCounts(rule.survive)}]@${rule.boundary}`;
}

export function sameRule(a: Rule, b: Rule): boolean {
  return ruleId(a) === ruleId(b);
}

/** 过渡只允许使用两段演出内已经存在过的规则；按出现顺序去重。 */
export function buildRulePool(a: Performance, b: Performance): { id: RuleId; rule: Rule }[] {
  const seen = new Map<RuleId, Rule>();
  for (const take of [a, b]) {
    for (const frame of take.frames) {
      const id = ruleId(frame.rule);
      if (!seen.has(id)) seen.set(id, structuredClone(frame.rule));
    }
  }
  return [...seen.entries()].map(([id, rule]) => ({ id, rule }));
}
