export { SplicePanel } from './ui/SplicePanel';
export { useSpliceStudio } from './ui/useSpliceStudio';
export type { SpliceStudio } from './ui/useSpliceStudio';
export { TransitionPlanner, hammingDistance, populationOf, MAX_ALTERNATIVES } from './lib/search';
export type { SearchConfig, SearchRunResult, SearchState } from './lib/search';
export { buildRulePool, ruleId, sameRule } from './lib/rulePool';
export { endEvidence, startEvidence, takeFingerprint, verifyEvidence } from './lib/evidence';
export {
  createSpliceProject,
  applySearchResult,
  confirmProject,
  updateLocks,
  reconcileWithTakes,
  rebuildFromTakes,
  MAX_GENERATIONS_LIMIT,
  DEFAULT_MAX_GENERATIONS,
} from './lib/project';
export type { StaleReport } from './lib/project';
export {
  buildReplayPlan,
  buildJunctionPlan,
  buildTransitionSteps,
  verifyPlanStep,
  plannerFor,
} from './lib/replay';
export type { ReplayPlan, ReplayStep } from './lib/replay';
export { exportSpliceProject, parseSpliceProject } from './lib/exchange';
export { loadSplices, saveSplices } from './lib/storage';
export { validateSpliceProject } from './lib/validate';
