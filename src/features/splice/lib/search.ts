import type { Grid, Note, Rule } from '../../../shared/types';
import { gridHash } from '../../../shared/grid';
import { evolve } from '../../grid';
import { mapEvents } from '../../mapping/lib/mapEvents';
import { gateNotes } from '../../rhythm/lib/clock';
import { ruleId } from './rulePool';
import type {
  FrontierSample,
  ImpossibleEvidence,
  RuleId,
  RuleLock,
  SpliceAlternative,
  SpliceEvidence,
  SpliceSolution,
  TransitionEvent,
  TransitionStep,
} from '../model/types';

export interface SearchConfig {
  size: number;
  start: SpliceEvidence;
  end: SpliceEvidence;
  pool: { id: RuleId; rule: Rule }[];
  maxGenerations: number;
  locks: RuleLock[];
}

export type SearchState = 'pending' | 'solved' | 'impossible';

export interface SearchRunResult {
  state: SearchState;
  solution: SpliceSolution | null;
  impossible: ImpossibleEvidence | null;
  expanded: number;
  depthReached: number;
}

interface Node {
  grid: Grid;
  path: RuleId[];
}

interface Hit {
  path: RuleId[];
}

export const MAX_ALTERNATIVES = 12;
export const MAX_FRONTIER_NODES = 12000;

export function hammingDistance(a: Grid, b: Grid): number {
  let distance = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) distance++;
  return distance;
}

export function populationOf(grid: Grid): number {
  let total = 0;
  for (const value of grid) total += value;
  return total;
}

export class TransitionPlanner {
  private readonly size: number;
  private readonly start: SpliceEvidence;
  private readonly end: SpliceEvidence;
  private readonly rules: { id: RuleId; rule: Rule }[];
  private readonly ruleById = new Map<RuleId, Rule>();
  private readonly lockAt = new Map<number, RuleId>();
  private readonly lockCount: number;
  private readonly maxGenerations: number;
  private readonly targetHash: string;
  private readonly targetPhase: number;
  private readonly startPhase: number;

  private frontier: Node[] = [];
  private nextLayer: Node[] = [];
  private readonly visited = new Map<string, number>();
  private expanded = 0;
  private depthReached = 0;
  private phaseMisses = 0;
  private targetHitDepth = -1;
  private closest: FrontierSample | null = null;
  private state: SearchState = 'pending';
  private solution: SpliceSolution | null = null;
  private impossible: ImpossibleEvidence | null = null;

  constructor(config: SearchConfig) {
    this.size = config.size;
    this.start = config.start;
    this.end = config.end;
    this.maxGenerations = config.maxGenerations;
    this.rules = config.pool;
    for (const entry of config.pool) this.ruleById.set(entry.id, entry.rule);
    for (const lock of config.locks) {
      if (!Number.isInteger(lock.depth) || lock.depth < 1 || lock.depth > config.maxGenerations) {
        throw new Error(`锁点代数 ${lock.depth} 超出 1..${config.maxGenerations}`);
      }
      if (!this.ruleById.has(lock.ruleId)) throw new Error(`锁点规则 ${lock.ruleId} 不在两段已有的规则池中（过渡不允许引入新规则）`);
      if (this.lockAt.has(lock.depth)) throw new Error(`第 ${lock.depth} 代已存在锁点，每代至多一条`);
      this.lockAt.set(lock.depth, lock.ruleId);
    }
    this.lockCount = config.locks.length;
    this.targetHash = this.end.gridHash;
    this.targetPhase = this.end.generation % 16;
    this.startPhase = this.start.generation % 16;
    this.frontier = [{ grid: [...this.start.grid], path: [] }];
    this.visited.set(this.start.gridHash, 0);
  }

  /** 零代直达：首尾网格与节奏相位本就一致时，合法空接头。 */
  private directHit(): SpliceSolution | null {
    if (this.start.gridHash !== this.targetHash || this.startPhase !== this.targetPhase) return null;
    return this.finalizeSolution([], []);
  }

  run(nodeBudget: number): SearchRunResult {
    if (this.state !== 'pending') return this.result();
    const direct = this.directHit();
    if (direct) {
      this.state = 'solved';
      this.solution = direct;
      return this.result();
    }
    let budget = Math.max(0, Math.floor(nodeBudget));
    while (this.state === 'pending' && budget > 0 && this.frontier.length > 0) {
      const depth = this.frontier[0].path.length;
      if (depth >= this.maxGenerations) {
        this.finishImpossible();
        break;
      }
      const nextDepth = depth + 1;
      const layer: Node[] = [];
      const hits: Hit[] = [];
      let index = 0;
      while (index < this.frontier.length) {
        const node = this.frontier[index];
        if (node.path.length !== depth) break;
        if (budget <= 0) break;
        index++;
        budget--;
        this.expanded++;
        const lockedId = this.lockAt.get(nextDepth);
        const choices = lockedId ? [lockedId] : this.rules.map(entry => entry.id);
        for (const id of choices) {
          const rule = this.ruleById.get(id);
          if (!rule) continue;
          const output = evolve(node.grid, this.size, rule);
          const hash = gridHash(output.grid);
          this.observeClosest(output.grid, nextDepth, hash);
          const phase = (this.start.generation + nextDepth) % 16;
          if (hash === this.targetHash) {
            // 网格到达即记录最短网格命中；但只有节奏相位同时对齐才算合法解。
            if (this.targetHitDepth < 0) this.targetHitDepth = nextDepth;
            if (phase !== this.targetPhase) {
              this.phaseMisses++;
              continue;
            }
            if (hits.length < MAX_ALTERNATIVES) hits.push({ path: [...node.path, id] });
            continue;
          }
          if (this.visited.has(hash)) continue;
          if (this.visited.size >= MAX_FRONTIER_NODES) continue;
          this.visited.set(hash, nextDepth);
          layer.push({ grid: output.grid, path: [...node.path, id] });
        }
      }
      if (hits.length > 0) {
        this.state = 'solved';
        this.depthReached = nextDepth;
        this.solution = this.finalizeSolution(hits[0].path, this.alternativesFromHits(hits));
        break;
      }
      if (index < this.frontier.length) {
        // 本层未展开完：保留未处理的同层节点与已生成的下层，下次仍按正确深度续搜。
        this.frontier = this.frontier.slice(index);
        this.nextLayer = layer;
        this.depthReached = Math.max(this.depthReached, depth);
        return this.result();
      }
      // 本层已穷尽：进入下一 BFS 层，锁点代数随深度正确推进。
      this.frontier = [...this.nextLayer, ...layer];
      this.nextLayer = [];
      this.depthReached = nextDepth;
      if (this.frontier.length === 0) this.finishImpossible();
    }
    if (this.state === 'pending' && this.frontier.length === 0) this.finishImpossible();
    return this.result();
  }

  private alternativesFromHits(hits: Hit[]): SpliceAlternative[] {
    return hits.map(hit => {
      const score = this.scorePath(hit.path);
      return { ruleIds: hit.path, totalNotes: score.notes, totalBirths: score.births, totalDeaths: score.deaths };
    });
  }

  private scorePath(path: RuleId[]): { notes: number; births: number; deaths: number } {
    let grid = [...this.start.grid];
    let notes = 0;
    let births = 0;
    let deaths = 0;
    path.forEach((id, offset) => {
      const rule = this.ruleById.get(id);
      if (!rule) throw new Error('内部错误：规则池缺少路径中的规则');
      const output = evolve(grid, this.size, rule);
      const generation = this.start.generation + offset + 1;
      const gated = gateNotes(mapEvents(output.events, this.end.voices, this.size), this.end.rhythm, generation);
      notes += gated.length;
      for (const event of output.events) {
        if (event.kind === 'birth') births++;
        else deaths++;
      }
      grid = output.grid;
    });
    return { notes, births, deaths };
  }

  private buildSteps(path: RuleId[]): TransitionStep[] {
    let grid = [...this.start.grid];
    const steps: TransitionStep[] = [];
    path.forEach((id, offset) => {
      const rule = this.ruleById.get(id);
      if (!rule) throw new Error('内部错误：规则池缺少路径中的规则');
      const depth = offset + 1;
      const inputHash = gridHash(grid);
      const output = evolve(grid, this.size, rule);
      const outputHash = gridHash(output.grid);
      const generation = this.start.generation + depth;
      const notes: Note[] = gateNotes(mapEvents(output.events, this.end.voices, this.size), this.end.rhythm, generation);
      let births = 0;
      let deaths = 0;
      const events: TransitionEvent[] = output.events.map(event => {
        if (event.kind === 'birth') births++;
        else deaths++;
        return { index: event.index, kind: event.kind };
      });
      steps.push({
        depth,
        ruleId: id,
        locked: this.lockAt.get(depth) === id,
        inputHash,
        outputHash,
        events,
        extraNotes: notes.length,
        births,
        deaths,
      });
      grid = output.grid;
    });
    return steps;
  }

  private finalizeSolution(path: RuleId[], alternatives: SpliceAlternative[]): SpliceSolution {
    const steps = this.buildSteps(path);
    const score = this.scorePath(path);
    const phaseStep = (this.start.generation + path.length) % 16;
    return {
      length: path.length,
      ruleIds: path,
      phaseStep,
      targetPhaseStep: this.targetPhase,
      steps,
      extraNotes: score.notes,
      totalBirths: score.births,
      totalDeaths: score.deaths,
      alternatives,
    };
  }

  private observeClosest(grid: Grid, depth: number, hash: string) {
    const distance = hammingDistance(grid, this.end.grid);
    if (!this.closest || distance < this.closest.distance) {
      this.closest = { depth, gridHash: hash, distance, population: populationOf(grid) };
    }
  }

  private finishImpossible() {
    this.state = 'impossible';
    const reason: ImpossibleEvidence['reason'] =
      this.phaseMisses > 0 || this.targetHitDepth >= 0 ? 'phase-unreachable'
        : this.lockCount > 0 ? 'lock-conflict' : 'exhausted';
    const message =
      reason === 'phase-unreachable'
        ? `目标网格可在第 ${this.targetHitDepth >= 0 ? this.targetHitDepth : '—'} 代到达，但落点节奏相位始终不是第 ${this.targetPhase} 步，共错失 ${this.phaseMisses} 次；网格与相位必须同时到达。`
        : reason === 'lock-conflict'
          ? `锁点规则在有限代数内把所有分支带离目标，目标 ${this.targetHash} 无法到达，可修改锁点后再求接头。`
          : `在 ${this.maxGenerations} 代内穷尽 ${this.expanded} 个状态，仍无法到达目标 ${this.targetHash}。`;
    this.impossible = {
      reason,
      maxGenerations: this.maxGenerations,
      expanded: this.expanded,
      targetHash: this.targetHash,
      targetPopulation: populationOf(this.end.grid),
      depthReached: this.depthReached,
      phaseMisses: this.phaseMisses,
      closest: this.closest,
      message,
    };
  }

  private result(): SearchRunResult {
    return {
      state: this.state,
      solution: this.solution ? structuredClone(this.solution) : null,
      impossible: this.impossible ? structuredClone(this.impossible) : null,
      expanded: this.expanded,
      depthReached: this.depthReached,
    };
  }
}

export function ruleIdOf(rule: Rule): RuleId {
  return ruleId(rule);
}
