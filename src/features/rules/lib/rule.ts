import type { Rule } from '../../../shared/types';
export function normalizeRule(rule: Rule): Rule {
  const unique = (values: number[]) => [...new Set(values.filter(n => Number.isInteger(n) && n >= 0 && n <= 8))].sort();
  return { birth: unique(rule.birth), survive: unique(rule.survive), boundary: rule.boundary };
}
export function ruleLabel(rule: Rule): string {
  return `B${rule.birth.join('')}/S${rule.survive.join('')}`;
}
export function toggleCount(rule: Rule, field: 'birth' | 'survive', count: number): Rule {
  const values = rule[field];
  return normalizeRule({ ...rule, [field]: values.includes(count) ? values.filter(n => n !== count) : [...values, count] });
}
