import type { Grid, Rule, Voice, Rhythm, EventKind } from '../../../shared/types';

export type RuleId = string;

export type ReplayStepStage = 'first' | 'transition' | 'second';

/** 过渡内第 depth 代（从 1 起）强制使用 ruleId。 */
export interface RuleLock {
  depth: number;
  ruleId: RuleId;
}

/** 接头端点的原始证据：完整网格 + 该帧的规则/声部/节奏，可独立重算校验。 */
export interface SpliceEvidence {
  takeId: string;
  frameIndex: number;
  generation: number;
  grid: Grid;
  gridHash: string;
  rule: Rule;
  voices: Voice[];
  rhythm: Rhythm;
  outputHash: string;
}

export interface TakeFingerprint {
  takeId: string;
  frameCount: number;
  contentHash: string;
}

export type SpliceStatus = 'pending' | 'searching' | 'solved' | 'impossible' | 'stale';

export interface TransitionEvent {
  index: number;
  kind: EventKind;
}

export interface TransitionStep {
  depth: number;
  ruleId: RuleId;
  locked: boolean;
  inputHash: string;
  outputHash: string;
  events: TransitionEvent[];
  /** 用第二段入口的声部与节奏门控后，这一代实际会发出的音符数。 */
  extraNotes: number;
  births: number;
  deaths: number;
}

export interface SpliceAlternative {
  ruleIds: RuleId[];
  totalNotes: number;
  totalBirths: number;
  totalDeaths: number;
}

export interface SpliceSolution {
  length: number;
  ruleIds: RuleId[];
  /** 接头落点在 16 步节奏环上的相位，必须等于第二段入口相位。 */
  phaseStep: number;
  targetPhaseStep: number;
  steps: TransitionStep[];
  extraNotes: number;
  totalBirths: number;
  totalDeaths: number;
  /** 同等长度的其它合法序列，用于比较接头处额外发声。 */
  alternatives: SpliceAlternative[];
}

export interface FrontierSample {
  depth: number;
  gridHash: string;
  distance: number;
  population: number;
}

export interface ImpossibleEvidence {
  reason: 'exhausted' | 'lock-conflict' | 'phase-unreachable';
  maxGenerations: number;
  expanded: number;
  targetHash: string;
  targetPopulation: number;
  depthReached: number;
  phaseMisses: number;
  closest: FrontierSample | null;
  message: string;
}

export interface SpliceProject {
  version: 1;
  id: string;
  name: string;
  created: string;
  size: number;
  /** 第一段最后的完整网格（A 尾）。 */
  start: SpliceEvidence;
  /** 第二段开始的输入网格（B 首）。 */
  end: SpliceEvidence;
  /** 两段演出中已经存在过的规则，过渡只允许从此池中选取。 */
  rulePool: { id: RuleId; rule: Rule }[];
  maxGenerations: number;
  locks: RuleLock[];
  status: SpliceStatus;
  solution: SpliceSolution | null;
  impossible: ImpossibleEvidence | null;
  /** 已展开节点数与本次搜索上限；未完时保留进度。 */
  searchNodeLimit: number;
  partialExpanded: number;
  partialDepth: number;
  confirmed: boolean;
  confirmedAt: string | null;
  staleReason: string | null;
  sourceFingerprints: {
    start: TakeFingerprint;
    end: TakeFingerprint;
  };
}
