import { useRef, useState } from 'react';
import type { Performance } from '../../../shared/types';
import type { RuleLock, SpliceProject } from '../model/types';
import { loadSplices, saveSplices } from '../lib/storage';
import { parseSpliceProject } from '../lib/exchange';
import {
  applySearchResult,
  confirmProject,
  createSpliceProject,
  rebuildFromTakes,
  reconcileWithTakes,
  updateLocks,
} from '../lib/project';
import { plannerFor } from '../lib/replay';
import type { TransitionPlanner } from '../lib/search';

const CHUNK_BUDGET = 1500;
const DEFAULT_NODE_LIMIT = 12000;

export interface SpliceStudio {
  projects: SpliceProject[];
  status: string;
  setStatus: (text: string) => void;
  create: (first: Performance, second: Performance, maxGenerations: number) => SpliceProject | null;
  search: (projectId: string) => void;
  continueSearch: (projectId: string) => void;
  stopSearch: (projectId: string) => void;
  setLocks: (projectId: string, locks: RuleLock[]) => void;
  setMaxGenerations: (projectId: string, maxGenerations: number) => void;
  confirm: (projectId: string) => void;
  remove: (projectId: string) => void;
  rebuild: (projectId: string, takes: Performance[]) => void;
  importProject: (text: string) => void;
  reconcile: (takes: Performance[]) => string[];
}

interface RunningSearch {
  timer: ReturnType<typeof setTimeout>;
  cancelled: boolean;
}

export function useSpliceStudio(): SpliceStudio {
  const initial = useRef<ReturnType<typeof loadSplices> | null>(null);
  initial.current ??= loadSplices();
  const [projects, setProjects] = useState<SpliceProject[]>(initial.current.projects);
  const [status, setStatus] = useState(initial.current.error || '就绪');
  const current = useRef(projects);
  current.current = projects;
  const running = useRef(new Map<string, RunningSearch>());
  const planners = useRef(new Map<string, TransitionPlanner>());

  function persist(next: SpliceProject[], message?: string) {
    current.current = next;
    setProjects(next);
    try {
      saveSplices(next);
      if (message) setStatus(message);
    } catch {
      setStatus('本地空间不足，接头工程仍可下载保存。');
    }
  }

  function patch(id: string, updater: (project: SpliceProject) => SpliceProject): void {
    persist(current.current.map(project => (project.id === id ? updater(project) : project)));
  }

  function stopTimer(id: string) {
    const active = running.current.get(id);
    if (active) {
      active.cancelled = true;
      clearTimeout(active.timer);
      running.current.delete(id);
    }
  }

  function driveSearch(project: SpliceProject, planner: TransitionPlanner, nodeLimit: number) {
    stopTimer(project.id);
    planners.current.set(project.id, planner);
    const handle: RunningSearch = { timer: setTimeout(function loop() {
      const result = planner.run(CHUNK_BUDGET);
      const latest = current.current.find(item => item.id === project.id);
      if (!latest || handle.cancelled) return;
      const updated = applySearchResult(latest, { ...result, nodeLimit });
      persist(
        current.current.map(item => (item.id === project.id ? updated : item)),
        result.state === 'pending'
          ? `搜索中…已展开 ${result.expanded} 个状态，最深第 ${result.depthReached} 代，可继续等待或先暂停。`
          : result.state === 'solved'
            ? `已找到 ${result.solution?.length ?? 0} 代合法演化接头。`
            : '有限代数内无合法接头，已保留不能接上的状态证据。',
      );
      if (result.state === 'pending' && !handle.cancelled) {
        handle.timer = setTimeout(loop, 0);
      } else {
        running.current.delete(project.id);
        planners.current.delete(project.id);
      }
    }, 0), cancelled: false };
    running.current.set(project.id, handle);
  }

  function freshPlannerSearch(project: SpliceProject, nodeLimit: number) {
    driveSearch(project, plannerFor(project), nodeLimit);
  }

  return {
    projects,
    status,
    setStatus,
    create(first, second, maxGenerations) {
      try {
        const project = createSpliceProject(first, second, { maxGenerations });
        persist([project, ...current.current].slice(0, 8), '接头工程已建立，可加锁点后开始搜索。');
        return project;
      } catch (error) {
        setStatus(error instanceof Error ? error.message : '建立接头失败');
        return null;
      }
    },
    search(id) {
      const project = current.current.find(item => item.id === id);
      if (!project || running.current.has(id)) return;
      planners.current.delete(id);
      const reset = applySearchResult(project, {
        state: 'pending',
        solution: null,
        impossible: null,
        expanded: 0,
        depthReached: 0,
        nodeLimit: project.searchNodeLimit || DEFAULT_NODE_LIMIT,
      });
      persist(
        current.current.map(item => (item.id === id ? reset : item)),
        '开始搜索合法演化接头…',
      );
      try {
        freshPlannerSearch(reset, reset.searchNodeLimit);
      } catch (error) {
        setStatus(error instanceof Error ? error.message : '搜索启动失败');
      }
    },
    continueSearch(id) {
      const project = current.current.find(item => item.id === id);
      if (!project || running.current.has(id)) return;
      if (!['searching', 'pending'].includes(project.status) || project.partialExpanded === 0) return;
      const retained = planners.current.get(id);
      try {
        if (retained) {
          // 暂停后继续：复用保留 BFS 前沿的同一搜索器，不重头再来。
          driveSearch(project, retained, Math.max(project.searchNodeLimit, DEFAULT_NODE_LIMIT));
        } else {
          freshPlannerSearch(project, Math.max(project.searchNodeLimit, DEFAULT_NODE_LIMIT));
        }
      } catch (error) {
        setStatus(error instanceof Error ? error.message : '继续搜索失败');
      }
    },
    stopSearch(id) {
      stopTimer(id);
      patch(id, project => (project.status === 'searching' ? { ...project, status: 'pending' } : project));
      setStatus('搜索已暂停，进度已保留，可随时继续。');
    },
    setLocks(id, locks) {
      stopTimer(id);
      planners.current.delete(id);
      patch(id, project => updateLocks(project, locks));
      setStatus('锁点已更新，旧结果作废，请重新求接头。');
    },
    setMaxGenerations(id, maxGenerations) {
      stopTimer(id);
      planners.current.delete(id);
      patch(id, project => updateLocks(project, project.locks, maxGenerations));
      setStatus('代数上限已更新，请重新求接头。');
    },
    confirm(id) {
      patch(id, project => confirmProject(project));
      setStatus('接头已确认：规则序列、锁点与两端原证据已保存，可逐代重演整首。');
    },
    remove(id) {
      stopTimer(id);
      planners.current.delete(id);
      persist(
        current.current.filter(project => project.id !== id),
        '接头工程已删除。',
      );
    },
    rebuild(id, takes) {
      const project = current.current.find(item => item.id === id);
      if (!project || project.status !== 'stale') return;
      const first = takes.find(take => take.id === project.start.takeId);
      const second = takes.find(take => take.id === project.end.takeId);
      if (!first || !second) {
        setStatus('两段源演出都在当前档案中时才能重建接头。');
        return;
      }
      try {
        stopTimer(id);
        planners.current.delete(id);
        const rebuilt = rebuildFromTakes(project, first, second);
        persist(
          current.current.map(item => (item.id === id ? rebuilt : item)),
          '已用当前源段重建端点证据与规则池，请重新求接头。',
        );
      } catch (error) {
        setStatus(error instanceof Error ? error.message : '重建接头失败');
      }
    },
    importProject(text) {
      try {
        const project = parseSpliceProject(text);
        persist(
          [project, ...current.current.filter(item => item.id !== project.id)].slice(0, 8),
          '接头工程已导入，请与当前演出档案核对源段。',
        );
      } catch (error) {
        setStatus(error instanceof Error ? error.message : '接头工程导入失败');
      }
    },
    reconcile(takes) {
      const reasons: string[] = [];
      const next = current.current.map(project => {
        const report = reconcileWithTakes(project, takes);
        if (!report.changed) return project;
        reasons.push(...report.reasons.map(reason => `${project.name}：${reason}`));
        return report.project;
      });
      if (reasons.length > 0) {
        persist(next, '检测到同身份源段内容变化，受影响接头已标记失效。');
      }
      return reasons;
    },
  };
}
