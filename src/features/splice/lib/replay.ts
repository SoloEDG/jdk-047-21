import type { Grid, Performance, Rhythm, Rule, Voice } from '../../../shared/types';
import { gridHash } from '../../../shared/grid';
import { evolve } from '../../grid';
import { TransitionPlanner } from './search';
import type { ReplayStepStage, RuleId, SpliceProject } from '../model/types';

export interface ReplayStep {
  stage: ReplayStepStage;
  /** 该段内的序号，从 0 起。 */
  index: number;
  generation: number;
  input: Grid;
  rule: Rule;
  voices: Voice[];
  rhythm: Rhythm;
  expectedOutputHash: string;
}

export interface ReplayPlan {
  projectId: string;
  projectName: string;
  steps: ReplayStep[];
  transitionStart: number;
  secondStart: number;
}

function requireTake(takes: Performance[], takeId: string): Performance {
  const take = takes.find(value => value.id === takeId);
  if (!take) throw new Error(`源演出 ${takeId} 不在当前档案中，请重新导入后再重演`);
  return take;
}

function takeSteps(take: Performance, stage: ReplayStepStage): ReplayStep[] {
  return take.frames.map((frame, index) => ({
    stage,
    index,
    generation: frame.generation,
    input: [...frame.input],
    rule: structuredClone(frame.rule),
    voices: structuredClone(frame.voices),
    rhythm: structuredClone(frame.rhythm),
    expectedOutputHash: frame.outputHash,
  }));
}

function ruleMap(project: SpliceProject): Map<RuleId, Rule> {
  return new Map(project.rulePool.map(entry => [entry.id, entry.rule]));
}

/** 逐代重算接头，不读取保存画面：每一步都由上一代网格真实演化得到并核对哈希。 */
export function buildTransitionSteps(project: SpliceProject): ReplayStep[] {
  if (project.status !== 'solved' || !project.solution) {
    throw new Error('接头尚未求出合法解，无法重演');
  }
  const rules = ruleMap(project);
  const steps: ReplayStep[] = [];
  let grid: Grid = [...project.start.grid];
  project.solution.ruleIds.forEach((id, offset) => {
    const rule = rules.get(id);
    if (!rule) throw new Error(`接头规则 ${id} 已不在规则池中`);
    const depth = offset + 1;
    const generation = project.start.generation + depth;
    const output = evolve(grid, project.size, rule);
    const outputHash = gridHash(output.grid);
    const saved = project.solution?.steps[offset];
    if (!saved || saved.outputHash !== outputHash) {
      throw new Error(`接头第 ${depth} 代演化结果与确认时的证据不一致`);
    }
    steps.push({
      stage: 'transition',
      index: offset,
      generation,
      input: [...grid],
      rule: structuredClone(rule),
      voices: structuredClone(project.end.voices),
      rhythm: structuredClone(project.end.rhythm),
      expectedOutputHash: outputHash,
    });
    grid = output.grid;
  });
  const finalHash = gridHash(grid);
  if (finalHash !== project.end.gridHash) {
    throw new Error(`接头落点 ${finalHash} 与第二段入口 ${project.end.gridHash} 不一致`);
  }
  if ((project.start.generation + project.solution.length) % 16 !== project.end.generation % 16) {
    throw new Error('接头落点节奏相位与第二段入口不一致');
  }
  return steps;
}

export function buildReplayPlan(project: SpliceProject, takes: Performance[]): ReplayPlan {
  if (project.status === 'stale') throw new Error('接头已被标记为失效，请重新核对后再重演');
  const first = requireTake(takes, project.start.takeId);
  const second = requireTake(takes, project.end.takeId);
  const firstSteps = takeSteps(first, 'first');
  const transitionSteps = buildTransitionSteps(project);
  const secondSteps = takeSteps(second, 'second');
  return {
    projectId: project.id,
    projectName: project.name,
    steps: [...firstSteps, ...transitionSteps, ...secondSteps],
    transitionStart: firstSteps.length,
    secondStart: firstSteps.length + transitionSteps.length,
  };
}

/** 接头试听：只重演过渡代，不重复第一段尾帧或第二段入口帧。 */
export function buildJunctionPlan(project: SpliceProject): ReplayPlan {
  const steps = buildTransitionSteps(project);
  return {
    projectId: project.id,
    projectName: project.name,
    steps,
    transitionStart: 0,
    secondStart: steps.length,
  };
}

export function verifyPlanStep(step: ReplayStep, size: number): boolean {
  const output = evolve(step.input, size, step.rule);
  return gridHash(output.grid) === step.expectedOutputHash;
}

export function plannerFor(project: SpliceProject): TransitionPlanner {
  return new TransitionPlanner({
    size: project.size,
    start: project.start,
    end: project.end,
    pool: project.rulePool,
    maxGenerations: project.maxGenerations,
    locks: project.locks,
  });
}
