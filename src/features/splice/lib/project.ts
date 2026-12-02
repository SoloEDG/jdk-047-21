import type { Performance } from '../../../shared/types';
import { buildRulePool } from './rulePool';
import { endEvidence, startEvidence, takeFingerprint, verifyEvidence } from './evidence';
import type {
  ImpossibleEvidence,
  RuleLock,
  SpliceProject,
  SpliceSolution,
  SpliceStatus,
  TakeFingerprint,
} from '../model/types';

export const MAX_GENERATIONS_LIMIT = 40;
export const DEFAULT_MAX_GENERATIONS = 16;
const MAX_LOCKS = 40;

function clampGenerations(value: number): number {
  if (!Number.isInteger(value)) return DEFAULT_MAX_GENERATIONS;
  return Math.min(MAX_GENERATIONS_LIMIT, Math.max(1, value));
}

export function createSpliceProject(
  first: Performance,
  second: Performance,
  options: { maxGenerations?: number; locks?: RuleLock[] } = {},
): SpliceProject {
  if (first.id === second.id) throw new Error('请选择两场不同的演出');
  if (first.size !== second.size) throw new Error('两场演出网格尺寸不同，无法拼接');
  const size = first.size;
  const start = endEvidence(first);
  const end = startEvidence(second);
  const maxGenerations = clampGenerations(options.maxGenerations ?? DEFAULT_MAX_GENERATIONS);
  const locks = (options.locks ?? []).filter(lock => lock.depth >= 1 && lock.depth <= maxGenerations).slice(0, MAX_LOCKS);
  const poolIds = new Set(buildRulePool(first, second).map(entry => entry.id));
  for (const lock of locks) {
    if (!poolIds.has(lock.ruleId)) {
      throw new Error(`锁点规则 ${lock.ruleId} 不在两段已有的规则池中（过渡不允许引入新规则）`);
    }
  }
  const lockDepths = new Set<number>();
  for (const lock of locks) {
    if (lockDepths.has(lock.depth)) throw new Error(`第 ${lock.depth} 代已存在锁点，每代至多一条`);
    lockDepths.add(lock.depth);
  }
  const now = new Date().toISOString();
  return {
    version: 1,
    id: crypto.randomUUID(),
    name: `${first.name} → ${second.name}`,
    created: now,
    size,
    start,
    end,
    rulePool: buildRulePool(first, second),
    maxGenerations,
    locks,
    status: 'pending',
    solution: null,
    impossible: null,
    searchNodeLimit: 0,
    partialExpanded: 0,
    partialDepth: 0,
    confirmed: false,
    confirmedAt: null,
    staleReason: null,
    sourceFingerprints: {
      start: takeFingerprint(first),
      end: takeFingerprint(second),
    },
  };
}

export interface SearchUpdate {
  state: 'pending' | 'solved' | 'impossible';
  solution: SpliceSolution | null;
  impossible: ImpossibleEvidence | null;
  expanded: number;
  depthReached: number;
  nodeLimit: number;
}

export function applySearchResult(project: SpliceProject, update: SearchUpdate): SpliceProject {
  const status: SpliceStatus = update.state === 'pending' ? 'searching' : update.state;
  return {
    ...project,
    status,
    staleReason: null,
    solution: update.solution,
    impossible: update.impossible,
    searchNodeLimit: update.nodeLimit,
    partialExpanded: update.expanded,
    partialDepth: update.depthReached,
    confirmed: false,
    confirmedAt: null,
  };
}

export function confirmProject(project: SpliceProject): SpliceProject {
  if (project.status !== 'solved' || !project.solution) throw new Error('只有求出合法接头后才能确认');
  return { ...project, confirmed: true, confirmedAt: new Date().toISOString() };
}

export function updateLocks(project: SpliceProject, locks: RuleLock[], maxGenerations = project.maxGenerations): SpliceProject {
  const limit = clampGenerations(maxGenerations);
  const cleaned = locks.filter(lock => lock.depth >= 1 && lock.depth <= limit).slice(0, MAX_LOCKS);
  const validIds = new Set(project.rulePool.map(entry => entry.id));
  for (const lock of cleaned) {
    if (!validIds.has(lock.ruleId)) throw new Error(`锁点规则 ${lock.ruleId} 不在接头规则池中`);
  }
  // 改一处锁点即作废旧确认与旧搜索结果，需要重新求接头。
  return {
    ...project,
    maxGenerations: limit,
    locks: cleaned,
    status: 'pending',
    solution: null,
    impossible: null,
    partialExpanded: 0,
    partialDepth: 0,
    confirmed: false,
    confirmedAt: null,
  };
}

export interface StaleReport {
  project: SpliceProject;
  changed: boolean;
  reasons: string[];
}

/**
 * 源段重新核对通过后，用当前演出的端点证据重建工程（保留规则序列编辑习惯：锁点与代数上限）。
 * 旧确认与旧解不带入，必须重新求接头。
 */
export function rebuildFromTakes(project: SpliceProject, first: Performance, second: Performance): SpliceProject {
  if (first.id !== project.start.takeId || second.id !== project.end.takeId) {
    throw new Error('重建接头必须使用与原工程同身份的两段演出');
  }
  const fresh = createSpliceProject(first, second, {
    maxGenerations: project.maxGenerations,
    locks: project.locks,
  });
  return { ...fresh, id: project.id, name: project.name, created: project.created };
}

/** 同身份（takeId 相同）但内容变化时，标出受影响接头并使旧确认失效。 */
export function reconcileWithTakes(project: SpliceProject, takes: Performance[]): StaleReport {
  const byId = new Map(takes.map(take => [take.id, take]));
  const reasons: string[] = [];
  const check = (side: 'start' | 'end', saved: TakeFingerprint): boolean => {
    const take = byId.get(saved.takeId);
    if (!take) {
      reasons.push(`${side === 'start' ? '第一段' : '第二段'}源演出已缺失（${saved.takeId}）`);
      return true;
    }
    const current = takeFingerprint(take);
    if (current.contentHash !== saved.contentHash || current.frameCount !== saved.frameCount) {
      reasons.push(`${side === 'start' ? '第一段' : '第二段'}源演出被重新导入且内容已变化，旧接头证据失效`);
      return true;
    }
    const evidence = side === 'start' ? project.start : project.end;
    if (!verifyEvidence(take, evidence)) {
      reasons.push(`${side === 'start' ? '第一段' : '第二段'}端点证据与当前演出帧不再一致`);
      return true;
    }
    return false;
  };
  const changed = check('start', project.sourceFingerprints.start) || check('end', project.sourceFingerprints.end);
  if (!changed) return { project, changed: false, reasons: [] };
  return {
    project: {
      ...project,
      status: 'stale',
      staleReason: reasons.join('；'),
      confirmed: false,
      confirmedAt: null,
      solution: null,
      impossible: null,
    },
    changed: true,
    reasons,
  };
}
