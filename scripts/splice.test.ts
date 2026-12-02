import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BandDocument, Grid, Performance, PerformanceFrame, Rule } from '../src/shared/types';
import { gridHash } from '../src/shared/grid';
import { evolve, makePattern } from '../src/features/grid';
import { defaultRule } from '../src/features/rules';
import { defaultVoices } from '../src/features/mapping';
import { defaultRhythm } from '../src/features/rhythm';
import {
  createSpliceProject,
  confirmProject,
  reconcileWithTakes,
  rebuildFromTakes,
  TransitionPlanner,
  plannerFor,
  buildReplayPlan,
  buildJunctionPlan,
  verifyPlanStep,
  ruleId,
  validateSpliceProject,
  updateLocks,
} from '../src/features/splice';
import type { RuleLock, SpliceProject } from '../src/features/splice';

if (!globalThis.crypto?.randomUUID) {
  Object.defineProperty(globalThis, 'crypto', {
    value: { randomUUID: () => `test-${Math.random().toString(16).slice(2)}` },
  });
}

const SIZE = 24;
const highLife: Rule = { birth: [3, 6], survive: [2, 3], boundary: 'wrap' };
const seedRule: Rule = { birth: [2], survive: [], boundary: 'wrap' };
const dayNight: Rule = { birth: [3, 6, 7, 8], survive: [3, 4, 6, 7, 8], boundary: 'wrap' };

function makeDocument(rule: Rule, seed: Grid): BandDocument {
  return { size: SIZE, seed: [...seed], rule: structuredClone(rule), voices: structuredClone(defaultVoices), rhythm: defaultRhythm() };
}

function recordFromSeed(rule: Rule, seed: Grid, frames: number, startGeneration: number, takeId: string, name = takeId): Performance {
  const document = makeDocument(rule, seed);
  const recorded: PerformanceFrame[] = [];
  let grid = [...seed];
  for (let i = 0; i < frames; i++) {
    const generation = startGeneration + i;
    const output = evolve(grid, SIZE, document.rule);
    recorded.push({
      generation,
      input: [...grid],
      rule: structuredClone(document.rule),
      voices: structuredClone(document.voices),
      rhythm: structuredClone(document.rhythm),
      outputHash: gridHash(output.grid),
    });
    grid = output.grid;
  }
  return { version: 1, id: takeId, name, created: new Date().toISOString(), size: SIZE, frames: recorded };
}

/** 从起始网格真实演化 generations 代。 */
function evolved(seed: Grid, rule: Rule, generations: number): Grid {
  let grid = [...seed];
  for (let i = 0; i < generations; i++) grid = evolve(grid, SIZE, rule).grid;
  return grid;
}

/**
 * 构造一对合法可接的演出：A 录 aFrames 帧，从 A 末帧输入再走 distance 代得到 B 首帧输入。
 * B 起始代数 = 末帧代数 + distance，使过渡落点 (startGen+distance)%16 与 B 入口相位一致。
 */
function makePair(options: {
  aId: string; bId: string; aRule: Rule; bRule?: Rule; pattern?: Parameters<typeof makePattern>[0]; seed?: number;
  aFrames?: number; distance: number; transitionRules?: Rule[];
}): { a: Performance; b: Performance; tail: Grid; target: Grid; tailGeneration: number } {
  const aFrames = options.aFrames ?? 3;
  const seed = makePattern(options.pattern ?? 'garden', SIZE, options.seed ?? 47);
  const a = recordFromSeed(options.aRule, seed, aFrames, 0, options.aId);
  const tail = a.frames[a.frames.length - 1].input;
  const tailGeneration = a.frames[a.frames.length - 1].generation;
  const sequence = options.transitionRules ?? Array.from({ length: options.distance }, () => options.aRule);
  assert.equal(sequence.length, options.distance);
  let target = [...tail];
  for (const rule of sequence) target = evolve(target, SIZE, rule).grid;
  const b = recordFromSeed(options.bRule ?? options.aRule, target, 2, tailGeneration + options.distance, options.bId);
  return { a, b, tail, target, tailGeneration };
}

function runToEnd(project: SpliceProject, budget = 50000) {
  const planner: TransitionPlanner = plannerFor(project);
  const result = planner.run(budget);
  assert.notEqual(result.state, 'pending', '测试预算内搜索应收敛');
  return result;
}

function solvedProject(a: Performance, b: Performance, maxGenerations = 16, locks: RuleLock[] = []): SpliceProject {
  const project = createSpliceProject(a, b, { maxGenerations, locks });
  const result = runToEnd(project);
  assert.equal(result.state, 'solved', '该用例应当有解');
  return { ...project, status: 'solved' as const, solution: result.solution, impossible: null };
}

test('零代直达：同一网格与同相位时给出长度为 0 的合法空接头', () => {
  const seed = makePattern('pulse', SIZE);
  const a = recordFromSeed(defaultRule, seed, 1, 0, 'A0');
  const b = recordFromSeed(defaultRule, seed, 1, 0, 'B0');
  const result = runToEnd(createSpliceProject(a, b));
  assert.equal(result.state, 'solved');
  assert.equal(result.solution?.length, 0);
  assert.equal(result.solution?.phaseStep, 0);
  const plan = buildReplayPlan({ ...createSpliceProject(a, b), status: 'solved', solution: result.solution }, [a, b]);
  assert.equal(plan.steps.length, a.frames.length + b.frames.length);
});

test('同网格但节奏相位不同：零代接头非法，相位无法对齐时给出 phase-unreachable 证据', () => {
  // 选一个在 20 代内不重现的随机态：网格相同只可能在 0 代，但 0 代相位不一致。
  const seed = makePattern('random', SIZE, 101);
  const a = recordFromSeed(defaultRule, seed, 1, 0, 'A1');
  const b = recordFromSeed(defaultRule, seed, 1, 1, 'B1');
  const result = runToEnd(createSpliceProject(a, b, { maxGenerations: 20 }));
  assert.equal(result.state, 'impossible');
  // 若该随机态在窗口内重现过则表现为相位错失，否则为穷尽；两种都证明不能合法接上。
  assert.ok(['phase-unreachable', 'exhausted'].includes(result.impossible!.reason));
});

test('确定性场景：滑翔机经两次生命规则演化到达已知目标，搜索找到真实规则序列', () => {
  const gliderGrid = (): Grid => {
    const grid = Array<number>(SIZE * SIZE).fill(0);
    const pts = [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]];
    for (const [x, y] of pts) grid[y * SIZE + x] = 1;
    return grid;
  };
  const a = recordFromSeed(defaultRule, gliderGrid(), 1, 0, 'GA');
  const target = evolved(gliderGrid(), defaultRule, 2);
  const b = recordFromSeed(defaultRule, target, 1, 2, 'GB');
  const project = solvedProject(a, b, 8);
  assert.equal(project.solution!.length, 2);
  assert.deepEqual(project.solution!.ruleIds, [ruleId(defaultRule), ruleId(defaultRule)]);
});

test('过渡只允许规则池内规则：仅含生命规则的池中解不会出现高生命', () => {
  const { a, b } = makePair({ aId: 'PA', bId: 'PB', aRule: defaultRule, distance: 3 });
  const project = solvedProject(a, b, 10);
  const allowed = new Set(project.rulePool.map(entry => entry.id));
  assert.equal(allowed.size, 1);
  for (const id of project.solution!.ruleIds) assert.ok(allowed.has(id));
  assert.ok(!project.solution!.ruleIds.includes(ruleId(highLife)));
});

test('锁点：指定中间代数必须用某条池内规则时，解中该代严格命中', () => {
  // 垂直 blinker：高生命 1 代 → 水平 blinker，生命 1 代 → 回到垂直态；路径恰为 [高生命, 生命]。
  const verticalBlinker = (): Grid => {
    const grid = Array<number>(SIZE * SIZE).fill(0);
    grid[11 * SIZE + 12] = 1;
    grid[12 * SIZE + 12] = 1;
    grid[13 * SIZE + 12] = 1;
    return grid;
  };
  const a = recordFromSeed(defaultRule, verticalBlinker(), 2, 0, 'LA');
  const tail = a.frames[a.frames.length - 1].input;
  const middle = evolved(tail, highLife, 1);
  const target = evolved(middle, defaultRule, 1);
  assert.notEqual(gridHash(middle), gridHash(tail));
  const b = recordFromSeed(highLife, target, 1, 3, 'LB');
  const locks: RuleLock[] = [{ depth: 1, ruleId: ruleId(highLife) }];
  const project = solvedProject(a, b, 12, locks);
  assert.equal(project.solution!.ruleIds[0], ruleId(highLife));
  assert.equal(project.solution!.steps[0].locked, true);
});

test('锁冲突：池外规则直接拒绝；锁死分支时产出带最近状态证据的无解结论', () => {
  const { a } = makePair({ aId: 'CA', bId: 'CB-X', aRule: defaultRule, pattern: 'gliders', distance: 2 });
  const target = evolved(a.frames[a.frames.length - 1].input, defaultRule, 2);
  const b = recordFromSeed(dayNight, target, 1, a.frames[a.frames.length - 1].generation + 2, 'CB');
  assert.throws(() => createSpliceProject(a, b, { locks: [{ depth: 1, ruleId: 'B[9]/S[]@wrap' }] }));
  // seedRule 进入规则池（B 段实际使用），但用它锁第 1 代会偏离生命演化目标。
  const bWithSeed: Performance = { ...b, frames: [{ ...b.frames[0], rule: structuredClone(seedRule) }] };
  const project = createSpliceProject(a, bWithSeed, {
    maxGenerations: 3,
    locks: [{ depth: 1, ruleId: ruleId(seedRule) }],
  });
  const result = runToEnd(project);
  assert.equal(result.state, 'impossible');
  assert.ok(result.impossible);
  assert.equal(typeof result.impossible!.closest!.gridHash, 'string');
  assert.ok(result.impossible!.closest!.distance > 0);
});

test('短过渡把必需状态消掉：1 代无解报告 exhausted，放宽代数后可达', () => {
  const { a, b } = makePair({ aId: 'SA', bId: 'SB', aRule: defaultRule, distance: 3 });
  const shortResult = runToEnd(createSpliceProject(a, b, { maxGenerations: 1 }));
  assert.equal(shortResult.state, 'impossible');
  assert.equal(shortResult.impossible!.reason, 'exhausted');
  const longer = solvedProject(a, b, 12);
  assert.ok(longer.solution!.length >= 3);
});

test('分块搜索：小预算下保留 pending，续搜后与一次跑完的规则序列一致', () => {
  const { a, b } = makePair({ aId: 'DA', bId: 'DB', aRule: defaultRule, pattern: 'random', seed: 11, aFrames: 3, distance: 6 });
  const project = createSpliceProject(a, b, { maxGenerations: 12 });
  const chunked = plannerFor(project);
  let state = chunked.run(5).state;
  let chunks = 1;
  while (state === 'pending' && chunks < 2000) {
    state = chunked.run(5).state;
    chunks++;
  }
  assert.equal(state, 'solved');
  const oneShot = plannerFor(project).run(50000);
  assert.equal(oneShot.state, 'solved');
  const finalResult = chunked.run(50000);
  assert.equal(finalResult.solution!.length, oneShot.solution!.length);
  assert.deepEqual(finalResult.solution!.ruleIds, oneShot.solution!.ruleIds);
  assert.ok(chunks > 1, '小预算应当真的触发过分片续搜');
});

test('分片续搜不打乱锁点代数：极小预算多次续跑后锁点仍精确命中', () => {
  const verticalBlinker = (): Grid => {
    const grid = Array<number>(SIZE * SIZE).fill(0);
    grid[11 * SIZE + 12] = 1;
    grid[12 * SIZE + 12] = 1;
    grid[13 * SIZE + 12] = 1;
    return grid;
  };
  const a = recordFromSeed(defaultRule, verticalBlinker(), 2, 0, 'XA');
  const tail = a.frames[a.frames.length - 1].input;
  const target = evolved(evolved(tail, highLife, 1), defaultRule, 1);
  const b = recordFromSeed(highLife, target, 1, 3, 'XB');
  const project = createSpliceProject(a, b, {
    maxGenerations: 12,
    locks: [{ depth: 1, ruleId: ruleId(highLife) }],
  });
  const planner = plannerFor(project);
  let state = planner.run(1).state;
  let guard = 0;
  while (state === 'pending' && guard < 500) {
    state = planner.run(1).state;
    guard++;
  }
  assert.equal(state, 'solved');
  const result = planner.run(50000);
  assert.equal(result.solution!.ruleIds[0], ruleId(highLife));
  assert.equal(result.solution!.steps[0].locked, true);
});

test('重演计划：逐代哈希校验通过，边界帧只出现一次；篡改过渡网格后校验失败', () => {
  const { a, b } = makePair({ aId: 'RA', bId: 'RB', aRule: defaultRule, distance: 3 });
  const project = confirmProject(solvedProject(a, b, 10));
  const plan = buildReplayPlan(project, [a, b]);
  assert.equal(plan.transitionStart, a.frames.length);
  assert.equal(plan.secondStart, a.frames.length + project.solution!.length);
  assert.equal(plan.steps.length, a.frames.length + project.solution!.length + b.frames.length);
  for (const step of plan.steps) assert.ok(verifyPlanStep(step, SIZE));
  const junction = buildJunctionPlan(project);
  assert.equal(junction.steps.length, project.solution!.length);
  const tampered = structuredClone(plan);
  const stepIndex = plan.transitionStart;
  const original = plan.steps[stepIndex];
  const transitionStep = tampered.steps[stepIndex];
  // 直接增删细胞：翻转一个确定存活的细胞，保留旧期望哈希，逐代演化校验必然失败。
  const aliveIndex = transitionStep.input.findIndex(value => value === 1);
  assert.ok(aliveIndex >= 0);
  transitionStep.input[aliveIndex] = 0;
  assert.equal(verifyPlanStep(transitionStep, SIZE), false);
  // 而未被篡改的同一步仍然通过：证明失败来自手工改格而非规则本身。
  assert.equal(verifyPlanStep(original, SIZE), true);
});

test('发声统计：extraNotes 与事件计数自洽，等长方案按额外发声排序可比较', () => {
  const { a, b } = makePair({ aId: 'NA', bId: 'NB', aRule: defaultRule, bRule: highLife, pattern: 'random', seed: 23, aFrames: 2, distance: 2 });
  const project = solvedProject(a, b, 8);
  let total = 0;
  for (const step of project.solution!.steps) {
    assert.ok(step.extraNotes >= 0);
    assert.equal(step.births + step.deaths, step.events.length);
    total += step.extraNotes;
  }
  assert.equal(total, project.solution!.extraNotes);
  const notes = project.solution!.alternatives.map(alt => alt.totalNotes);
  assert.deepEqual(notes, [...notes].sort((x, y) => x - y));
});

test('重新导入同身份但内容不同的源段：受影响接头 stale 且确认失效，未变化的不受影响', () => {
  const { a, b } = makePair({ aId: 'IA', bId: 'IB', aRule: defaultRule, pattern: 'garden', distance: 3 });
  const project = confirmProject(solvedProject(a, b, 12));
  const otherPair = makePair({ aId: 'OTHER', bId: 'IB2', aRule: defaultRule, pattern: 'gliders', distance: 3 });
  const untouched = confirmProject(solvedProject(otherPair.a, otherPair.b, 12));
  const mutatedB: Performance = structuredClone(b);
  mutatedB.frames[0] = { ...mutatedB.frames[0], input: makePattern('random', SIZE, 99), outputHash: 'deadbeef' };
  const report = reconcileWithTakes(project, [a, mutatedB]);
  assert.equal(report.changed, true);
  assert.equal(report.project.status, 'stale');
  assert.equal(report.project.confirmed, false);
  const okReport = reconcileWithTakes(untouched, [otherPair.a, otherPair.b]);
  assert.equal(okReport.changed, false);
  assert.throws(() => buildReplayPlan(report.project, [a, mutatedB]));
});

test('stale 工程用同身份新源段重建：保留锁点与代数，证据刷新，旧确认不带入', () => {
  const { a, b } = makePair({ aId: 'RA2', bId: 'RB2', aRule: defaultRule, distance: 2 });
  const confirmed = confirmProject(solvedProject(a, b, 10));
  const mutatedB: Performance = structuredClone(b);
  mutatedB.frames[0] = { ...mutatedB.frames[0], input: makePattern('random', SIZE, 77), outputHash: 'c0ffee12' };
  const stale = reconcileWithTakes(confirmed, [a, mutatedB]).project;
  assert.equal(stale.status, 'stale');
  const rebuilt = rebuildFromTakes(stale, a, mutatedB);
  assert.equal(rebuilt.id, stale.id);
  assert.equal(rebuilt.status, 'pending');
  assert.equal(rebuilt.confirmed, false);
  assert.equal(rebuilt.solution, null);
  assert.equal(rebuilt.end.gridHash, gridHash(mutatedB.frames[0].input));
  assert.equal(rebuilt.maxGenerations, stale.maxGenerations);
  assert.throws(() => rebuildFromTakes(stale, a, a));
});

test('改一处锁点即作废旧确认与旧解，需要重新求接头；工程通过校验后可重新载入', () => {
  const { a, b } = makePair({ aId: 'EA', bId: 'EB', aRule: defaultRule, bRule: highLife, aFrames: 2, distance: 3 });
  const confirmed = confirmProject(solvedProject(a, b, 10));
  const edited = updateLocks(confirmed, [{ depth: 1, ruleId: ruleId(highLife) }]);
  assert.equal(edited.status, 'pending');
  assert.equal(edited.confirmed, false);
  assert.equal(edited.solution, null);
  validateSpliceProject(structuredClone(confirmed));
  validateSpliceProject(structuredClone(edited));
});

test('直接增删细胞无法通过校验：手工编辑出的相邻网格不会被搜索当成演化结果', () => {
  const a = recordFromSeed(defaultRule, makePattern('garden', SIZE), 2, 0, 'MA');
  const tail = a.frames[a.frames.length - 1].input;
  const handEdited: Grid = [...tail];
  handEdited[0] = handEdited[0] ? 0 : 1;
  handEdited[5] = handEdited[5] ? 0 : 1;
  const b = recordFromSeed(defaultRule, handEdited, 1, 3, 'MB');
  const evolvedOnce = gridHash(evolve(tail, SIZE, defaultRule).grid);
  const result = runToEnd(createSpliceProject(a, b, { maxGenerations: 2 }));
  if (evolvedOnce !== gridHash(handEdited)) assert.equal(result.state, 'impossible');
});
