import { useRef, useState } from 'react';
import type { Performance } from '../shared/types';
import { loadTakes, saveTakes, parsePerformance } from '../features/recording';
export function useArchive() {
  const initial = useRef<ReturnType<typeof loadTakes> | null>(null);
  initial.current ??= loadTakes();
  const [takes, setTakes] = useState(initial.current.takes);
  const [status, setStatus] = useState(initial.current.error || '就绪');
  const current = useRef(takes);
  function replace(next: Performance[]) {
    current.current = next;
    setTakes(next);
    try { saveTakes(next); setStatus('已保存到本地'); }
    catch { setStatus('本地空间不足，本场仍可下载。'); }
  }
  function store(take: Performance) {
    replace([take, ...current.current.filter(value => value.id !== take.id)].slice(0, 4));
  }
  function importTake(text: string): boolean {
    try {
      store(parsePerformance(text));
      return true;
    } catch (error) {
      setStatus(error instanceof Error ? error.message : '导入失败');
      return false;
    }
  }
  return { takes, status, setStatus, store, importTake, remove: (id: string) => replace(current.current.filter(take => take.id !== id)) };
}
