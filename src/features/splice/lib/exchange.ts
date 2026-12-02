import type { SpliceProject } from '../model/types';
import { validateSpliceProject } from './validate';

export function parseSpliceProject(text: string): SpliceProject {
  if (text.length > 12_000_000) throw new Error('接头工程超过 12 MB');
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error('无法读取接头工程文件');
  }
  validateSpliceProject(value);
  return value;
}

export function exportSpliceProject(project: SpliceProject): void {
  const blob = new Blob([JSON.stringify(project)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `cellular-band-splice-${project.id}.json`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
