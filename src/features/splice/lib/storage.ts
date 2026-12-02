import type { SpliceProject } from '../model/types';
import { validateSpliceProject } from './validate';

const key = 'cellular-band-splices-v1';
const MAX_PROJECTS = 8;

export function saveSplices(projects: SpliceProject[]): void {
  localStorage.setItem(key, JSON.stringify(projects.slice(0, MAX_PROJECTS)));
}

export function loadSplices(): { projects: SpliceProject[]; error: string } {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { projects: [], error: '' };
    const values: unknown = JSON.parse(raw);
    if (!Array.isArray(values) || values.length > MAX_PROJECTS) throw new Error('无效接头存档');
    const projects: SpliceProject[] = [];
    for (const value of values) {
      validateSpliceProject(value);
      projects.push(value);
    }
    return { projects, error: '' };
  } catch {
    return { projects: [], error: '本地接头存档无法读取，可重新导入下载的接头工程。' };
  }
}
