import type { Performance } from '../../../shared/types';
import { validatePerformance } from './validate';
const key = 'cellular-band-takes-v1';
export function saveTakes(takes: Performance[]) {
  localStorage.setItem(key, JSON.stringify(takes.slice(0, 4)));
}
export function loadTakes(): { takes: Performance[]; error: string } {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { takes: [], error: '' };
    const values: unknown = JSON.parse(raw);
    if (!Array.isArray(values) || values.length > 4) throw new Error('无效存档');
    const takes: Performance[] = [];
    for (const value of values) { validatePerformance(value); takes.push(value); }
    return { takes, error: '' };
  } catch { return { takes: [], error: '本地演出档案无法读取，可重新导入下载的演出文件。' }; }
}
