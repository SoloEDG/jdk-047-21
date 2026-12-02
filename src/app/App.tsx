import { useEffect, useRef, useState } from 'react';
import type { Performance, Grid, BandDocument } from '../shared/types';
import { frameDocument } from '../shared/copy';
import { gridHash } from '../shared/grid';
import { RulesPanel } from '../features/rules';
import { GridPanel, evolve, makePattern, paintLine } from '../features/grid';
import type { PatternName } from '../features/grid';
import { MappingPanel, createAudioEngine, mapEvents } from '../features/mapping';
import { RhythmPanel, gateNotes, stepDuration } from '../features/rhythm';
import { RecordingPanel, appendFrame, createTake, exportPerformance, MAX_FRAMES } from '../features/recording';
import {
  SplicePanel,
  useSpliceStudio,
  buildReplayPlan,
  buildJunctionPlan,
  verifyPlanStep,
} from '../features/splice';
import type { ReplayPlan, ReplayStep } from '../features/splice';
import type { SpliceProject } from '../features/splice/model/types';
import { useBand } from './useBand';
import { useArchive } from './useArchive';
import { useTransport } from './useTransport';
import { TransportBar } from './TransportBar';

type ReplaySession =
  | { kind: 'take'; take: Performance; index: number; saved: { document: BandDocument; grid: Grid; generation: number } }
  | { kind: 'plan'; plan: ReplayPlan; index: number; saved: { document: BandDocument; grid: Grid; generation: number } };

export function App() {
  const band = useBand();
  const archive = useArchive();
  const studio = useSpliceStudio();
  const engine = useRef<ReturnType<typeof createAudioEngine> | null>(null);
  engine.current ??= createAudioEngine();
  const [sound, setSound] = useState(false);
  const audible = useRef(false);
  const [busy, setBusy] = useState(false);
  const operation = useRef(0);
  const [recording, setRecording] = useState(false);
  const take = useRef<Performance | null>(null);
  const [frameCount, setFrameCount] = useState(0);
  const [replaying, setReplaying] = useState(false);
  const [replayIndex, setReplayIndex] = useState(0);
  const replay = useRef<ReplaySession | null>(null);
  const randomSeed = useRef(47);
  const soundRef = useRef(sound);
  soundRef.current = sound;
  useEffect(() => () => { engine.current?.dispose(); }, []);
  const reconciled = useRef(false);
  useEffect(() => {
    if (reconciled.current) return;
    reconciled.current = true;
    if (studio.projects.length > 0) {
      const reasons = studio.reconcile(archive.takes);
      if (reasons.length > 0) archive.setStatus(`${reasons.length} 个接头的源段已变化，已标记失效需重新核对。`);
    }
    // 仅在挂载时依据本地档案核对一次。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function finishRecording() {
    if (take.current?.frames.length) archive.store(take.current);
    else archive.setStatus('录制尚未包含演化，可单步或开始演奏。');
    take.current = null;
    setRecording(false);
  }
  function endReplay() {
    const active = replay.current;
    if (active) band.restore(active.saved);
    replay.current = null;
    setReplaying(false);
    archive.setStatus('重放结束，已回到演出前的工作区。');
  }
  function publish(document: BandDocument, input: Grid, generation: number) {
    const output = evolve(input, document.size, document.rule);
    const notes = gateNotes(mapEvents(output.events, document.voices, document.size), document.rhythm, generation);
    band.updateGrid(output.grid, generation + 1);
    band.setEvents(output.events);
    band.setNotes(notes);
    if (audible.current) engine.current?.play(notes);
    return output;
  }
  function playTakeStep(session: Extract<ReplaySession, { kind: 'take' }>): number | null {
    const frame = session.take.frames[session.index];
    if (!frame) { endReplay(); return null; }
    const document = frameDocument(frame, session.take.size);
    const verified = evolve(frame.input, document.size, document.rule);
    if (gridHash(verified.grid) !== frame.outputHash) {
      endReplay(); archive.setStatus('录制校验失败，已恢复工作区。'); return null;
    }
    band.updateDocument(document);
    publish(document, frame.input, frame.generation);
    session.index++;
    setReplayIndex(session.index);
    return stepDuration(frame.rhythm);
  }
  function playPlanStep(session: Extract<ReplaySession, { kind: 'plan' }>): number | null {
    const step: ReplayStep | undefined = session.plan.steps[session.index];
    if (!step) { endReplay(); return null; }
    if (!verifyPlanStep(step, 24)) {
      endReplay(); archive.setStatus('接头重演校验失败：演化结果与确认证据不一致，已恢复工作区。'); return null;
    }
    const document: BandDocument = {
      size: 24,
      seed: [...step.input],
      rule: structuredClone(step.rule),
      voices: structuredClone(step.voices),
      rhythm: structuredClone(step.rhythm),
    };
    band.updateDocument(document);
    publish(document, step.input, step.generation);
    session.index++;
    setReplayIndex(session.index);
    return stepDuration(step.rhythm);
  }
  function tick(): number | null {
    const active = replay.current;
    if (active) {
      return active.kind === 'take' ? playTakeStep(active) : playPlanStep(active);
    }
    const { document, grid, generation } = band.current.current;
    const output = publish(document, grid, generation);
    if (take.current) {
      take.current = appendFrame(take.current, document, grid, generation, output.grid);
      setFrameCount(take.current.frames.length);
      if (take.current.frames.length === MAX_FRAMES) finishRecording();
    }
    return stepDuration(document.rhythm);
  }
  const transport = useTransport(tick, () => engine.current?.stop());
  async function enableSound(): Promise<boolean> {
    try { await engine.current?.unlock(); return true; }
    catch { archive.setStatus('浏览器未能启动声音，可继续无声演化。'); return false; }
  }
  async function play() {
    if (transport.running) { transport.stop(); return; }
    const token = ++operation.current;
    setBusy(true);
    if (soundRef.current) audible.current = await enableSound();
    if (token === operation.current) transport.start();
    setBusy(false);
  }
  function reset() {
    operation.current++;
    transport.stop();
    if (replay.current) endReplay();
    else { band.updateGrid([...band.current.current.document.seed], 0); band.setEvents([]); band.setNotes([]); }
  }
  function pattern(name: PatternName) {
    transport.stop();
    const document = band.current.current.document;
    const grid = makePattern(name, document.size, randomSeed.current++);
    band.updateDocument({ ...document, seed: [...grid] });
    band.updateGrid(grid, 0); band.setEvents([]); band.setNotes([]);
  }
  function paint(from: number, to: number, value: number) {
    const document = band.current.current.document;
    const grid = paintLine(band.current.current.grid, document.size, from, to, value);
    band.updateGrid(grid);
    if (band.current.current.generation === 0) band.updateDocument({ ...document, seed: [...grid] });
  }
  function beginTakeReplay(selected: Performance) {
    transport.stop();
    replay.current = { kind: 'take', take: selected, index: 0, saved: structuredClone(band.current.current) };
    setReplaying(true); setReplayIndex(0); transport.start();
  }
  function beginPlanReplay(plan: ReplayPlan) {
    transport.stop();
    replay.current = { kind: 'plan', plan, index: 0, saved: structuredClone(band.current.current) };
    setReplaying(true); setReplayIndex(0); transport.start();
  }
  function beginJunctionPreview(project: SpliceProject) {
    try {
      beginPlanReplay(buildJunctionPlan(project));
      archive.setStatus('接头试听：只逐代演化过渡段，A 尾音与 B 入口均不重复。');
    } catch (error) {
      archive.setStatus(error instanceof Error ? error.message : '接头试听失败');
    }
  }
  function beginFullReplay(project: SpliceProject) {
    try {
      beginPlanReplay(buildReplayPlan(project, archive.takes));
      archive.setStatus(`逐代重演整首：${project.name}，每一步均由真实演化校验。`);
    } catch (error) {
      archive.setStatus(error instanceof Error ? error.message : '整首重演失败');
    }
  }
  function importTakeThenReconcile(text: string) {
    if (archive.importTake(text)) {
      const reasons = studio.reconcile(archive.takes);
      archive.setStatus(reasons.length > 0
        ? `演出已导入；${reasons.length} 个接头因同身份源段内容变化被标记失效，需重新核对。`
        : '演出已导入，现有接头证据仍然有效。');
    }
  }
  return <main>
    <header className="page-header"><div className="brand-mark" aria-hidden="true"><span/><span/><span/><span/></div><div className="brand"><span className="eyebrow">CELLULAR BAND</span><h1>细胞自动机乐队</h1></div><p>让规则生长，让变化发声。</p><span className="studio-label">演奏工作台</span></header>
    <TransportBar running={transport.running} replaying={replaying} generation={band.generation} sound={sound} busy={busy} onPlay={() => { void play(); }} onStep={() => { tick(); }} onReset={reset} onSound={() => {
      const next = !sound;
      soundRef.current = next;
      setSound(next);
      if (!next) { audible.current = false; engine.current?.stop(); }
      else { void enableSound().then(ok => { if (soundRef.current) audible.current = ok; }); }
    }}/>
    <div className="workspace"><GridPanel grid={band.grid} size={band.document.size} generation={band.generation} events={band.events} disabled={replaying} onPaint={paint} onPattern={pattern}/><aside><RulesPanel rule={band.document.rule} disabled={replaying} onChange={rule => band.updateDocument({ ...band.current.current.document, rule })}/><MappingPanel voices={band.document.voices} notes={band.notes} disabled={replaying} onChange={voices => band.updateDocument({ ...band.current.current.document, voices })}/></aside></div>
    <RhythmPanel rhythm={band.document.rhythm} voices={band.document.voices} generation={band.generation} disabled={replaying} onChange={rhythm => band.updateDocument({ ...band.current.current.document, rhythm })}/>
    <RecordingPanel takes={archive.takes} recording={recording} frameCount={frameCount} replaying={replaying} replayIndex={replayIndex} status={archive.status} onRecord={() => {
      if (take.current) finishRecording();
      else { take.current = createTake(band.document.size); setRecording(true); setFrameCount(0); archive.setStatus('录制中，演奏或单步以写入每一代。'); }
    }} onReplay={beginTakeReplay} onExport={exportPerformance} onDelete={archive.remove} onImport={importTakeThenReconcile}/>
    <SplicePanel takes={archive.takes} studio={studio} replaying={replaying}
      onPreviewTake={beginTakeReplay}
      onPreviewJunction={beginJunctionPreview}
      onReplayProject={beginFullReplay}/>
    <footer className="page-footer"><span>出生与消亡，都是一次演奏。</span><span className="mono">BAND / JDK–047</span></footer>
  </main>;
}
