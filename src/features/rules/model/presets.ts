import type { Rule } from '../../../shared/types';
export const defaultRule: Rule = { birth: [3], survive: [2, 3], boundary: 'wrap' };
export const rulePresets: { name: string; rule: Rule }[] = [
  { name: '生命', rule: defaultRule },
  { name: '高生命', rule: { birth: [3, 6], survive: [2, 3], boundary: 'wrap' } },
  { name: '种子', rule: { birth: [2], survive: [], boundary: 'wrap' } },
  { name: '白昼黑夜', rule: { birth: [3, 6, 7, 8], survive: [3, 4, 6, 7, 8], boundary: 'wrap' } },
];
