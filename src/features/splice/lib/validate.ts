import type { Grid, Rule, Voice, Rhythm } from '../../../shared/types';
import { gridHash } from '../../../shared/grid';
import type {
  ImpossibleEvidence,
  RuleLock,
  SpliceEvidence,
  SpliceProject,
  SpliceSolution,
  TakeFingerprint,
} from '../model/types';
import { MAX_GENERATIONS_LIMIT } from './project';

const integer = (value: unknown, low: number, high: number): boolean =>
  typeof value === 'number' && Number.isInteger(value) && value >= low && value <= high;

function isGrid(value: unknown, size: number): value is Grid {
  return Array.isArray(value) && value.length === size * size && value.every(n => n === 0 || n === 1);
}

function isRule(value: unknown): value is Rule {
  if (typeof value !== 'object' || value === null) return false;
  const rule = value as Record<string, unknown>;
  const counts = (field: unknown) =>
    Array.isArray(field) && field.length <= 9 && field.every(n => integer(n, 0, 8)) && new Set(field).size === field.length;
  return counts(rule.birth) && counts(rule.survive) && (rule.boundary === 'wrap' || rule.boundary === 'wall');
}

function isVoices(value: unknown): value is Voice[] {
  return Array.isArray(value) && value.length === 4 && value.every(voice =>
    typeof voice === 'object' && voice !== null &&
    typeof (voice as Voice).name === 'string' &&
    ['bell', 'pluck', 'bass', 'drum'].includes((voice as Voice).birth) &&
    ['bell', 'pluck', 'bass', 'drum'].includes((voice as Voice).death) &&
    integer((voice as Voice).root, 24, 84) &&
    typeof (voice as Voice).gain === 'number' &&
    typeof (voice as Voice).muted === 'boolean');
}

function isRhythm(value: unknown): value is Rhythm {
  if (typeof value !== 'object' || value === null) return false;
  const rhythm = value as Rhythm;
  return typeof rhythm.bpm === 'number' && Number.isFinite(rhythm.bpm) &&
    Array.isArray(rhythm.gates) && rhythm.gates.length === 4 &&
    rhythm.gates.every(row => Array.isArray(row) && row.length === 16 && row.every(n => typeof n === 'boolean'));
}

function isEvidence(value: unknown, size: number): value is SpliceEvidence {
  if (typeof value !== 'object' || value === null) return false;
  const evidence = value as SpliceEvidence;
  return typeof evidence.takeId === 'string' && evidence.takeId.length > 0 &&
    integer(evidence.frameIndex, 0, 511) && integer(evidence.generation, 0, Number.MAX_SAFE_INTEGER) &&
    isGrid(evidence.grid, size) && gridHash(evidence.grid) === evidence.gridHash &&
    typeof evidence.gridHash === 'string' && typeof evidence.outputHash === 'string' &&
    isRule(evidence.rule) && isVoices(evidence.voices) && isRhythm(evidence.rhythm);
}

function isFingerprint(value: unknown): value is TakeFingerprint {
  return typeof value === 'object' && value !== null &&
    typeof (value as TakeFingerprint).takeId === 'string' &&
    integer((value as TakeFingerprint).frameCount, 1, 512) &&
    typeof (value as TakeFingerprint).contentHash === 'string';
}

function isLocks(value: unknown, maxGenerations: number): value is RuleLock[] {
  if (!Array.isArray(value) || value.length > MAX_GENERATIONS_LIMIT) return false;
  const depths = new Set<number>();
  for (const lock of value) {
    if (typeof lock !== 'object' || lock === null) return false;
    const item = lock as RuleLock;
    if (!integer(item.depth, 1, maxGenerations) || typeof item.ruleId !== 'string') return false;
    if (depths.has(item.depth)) return false;
    depths.add(item.depth);
  }
  return true;
}

function isSolution(value: unknown, maxGenerations: number): value is SpliceSolution {
  if (typeof value !== 'object' || value === null) return false;
  const solution = value as SpliceSolution;
  if (!integer(solution.length, 0, maxGenerations) || !Array.isArray(solution.ruleIds) || solution.ruleIds.length !== solution.length) return false;
  if (!integer(solution.phaseStep, 0, 15) || !integer(solution.targetPhaseStep, 0, 15)) return false;
  if (!Array.isArray(solution.steps) || solution.steps.length !== solution.length) return false;
  for (const step of solution.steps) {
    if (typeof step !== 'object' || step === null) return false;
    if (!integer(step.depth, 1, maxGenerations) || typeof step.ruleId !== 'string' || typeof step.inputHash !== 'string' || typeof step.outputHash !== 'string') return false;
    if (!Array.isArray(step.events) || !integer(step.extraNotes, 0, 576) || !integer(step.births, 0, 576) || !integer(step.deaths, 0, 576)) return false;
    if (typeof step.locked !== 'boolean') return false;
  }
  if (!Array.isArray(solution.alternatives) || solution.alternatives.length > 12) return false;
  return integer(solution.extraNotes, 0, 576 * maxGenerations) &&
    integer(solution.totalBirths, 0, 576 * maxGenerations) &&
    integer(solution.totalDeaths, 0, 576 * maxGenerations);
}

function isImpossible(value: unknown, maxGenerations: number): value is ImpossibleEvidence {
  if (typeof value !== 'object' || value === null) return false;
  const evidence = value as ImpossibleEvidence;
  return ['exhausted', 'lock-conflict', 'phase-unreachable'].includes(evidence.reason) &&
    integer(evidence.maxGenerations, 1, MAX_GENERATIONS_LIMIT) && evidence.maxGenerations === maxGenerations &&
    integer(evidence.expanded, 0, Number.MAX_SAFE_INTEGER) && typeof evidence.targetHash === 'string' &&
    integer(evidence.targetPopulation, 0, 576) && integer(evidence.depthReached, 0, maxGenerations) &&
    integer(evidence.phaseMisses, 0, Number.MAX_SAFE_INTEGER) && typeof evidence.message === 'string';
}

export function validateSpliceProject(value: unknown): asserts value is SpliceProject {
  if (typeof value !== 'object' || value === null) throw new Error('接头存档无法读取');
  const project = value as SpliceProject;
  if (project.version !== 1 || project.size !== 24 || typeof project.id !== 'string' || !project.id) throw new Error('接头存档版本或尺寸不受支持');
  if (!isEvidence(project.start, project.size) || !isEvidence(project.end, project.size)) throw new Error('接头两端原始证据损坏');
  if (!Array.isArray(project.rulePool) || project.rulePool.length < 1 || project.rulePool.some(entry => !entry || typeof entry.id !== 'string' || !isRule(entry.rule))) throw new Error('接头规则池损坏');
  if (!integer(project.maxGenerations, 1, MAX_GENERATIONS_LIMIT)) throw new Error('接头代数上限不受支持');
  if (!isLocks(project.locks, project.maxGenerations)) throw new Error('接头锁点损坏');
  if (!['pending', 'searching', 'solved', 'impossible', 'stale'].includes(project.status)) throw new Error('接头状态不受支持');
  if (project.solution !== null && !isSolution(project.solution, project.maxGenerations)) throw new Error('接头解损坏');
  if (project.impossible !== null && !isImpossible(project.impossible, project.maxGenerations)) throw new Error('无接头证据损坏');
  if (!isFingerprint(project.sourceFingerprints?.start) || !isFingerprint(project.sourceFingerprints?.end)) throw new Error('源段指纹损坏');
  if (typeof project.confirmed !== 'boolean') throw new Error('接头确认标记损坏');
}
