import { useRef, useState } from 'react';
import type { Performance } from '../../../shared/types';
import type { RuleId, RuleLock, SpliceProject } from '../model/types';
import { MAX_GENERATIONS_LIMIT } from '../lib/project';
import { exportSpliceProject } from '../lib/exchange';
import type { SpliceStudio } from './useSpliceStudio';

interface Props {
  takes: Performance[];
  studio: SpliceStudio;
  replaying: boolean;
  onPreviewTake: (take: Performance) => void;
  onPreviewJunction: (project: SpliceProject) => void;
  onReplayProject: (project: SpliceProject) => void;
}

const previewColors = ['#367e89', '#d77b60', '#7472a3', '#af8d4e'];

function MiniGrid({ grid, size, label }: { grid: number[]; size: number; label: string }) {
  const cells: string[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = y * size + x;
      const region = (y >= size / 2 ? 2 : 0) + (x >= size / 2 ? 1 : 0);
      cells.push(grid[index] ? previewColors[region] : '#e7e9eb');
    }
  }
  return <div className="mini-grid-wrap">
    <div className="mini-grid" role="img" aria-label={label}
      style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}>
      {cells.map((color, index) => <i key={index} style={{ background: color }} />)}
    </div>
    <small>{label}</small>
  </div>;
}

function LockEditor({ project, studio }: { project: SpliceProject; studio: SpliceStudio }) {
  const [depth, setDepth] = useState(1);
  const [ruleId, setRuleId] = useState<RuleId>(project.rulePool[0]?.id ?? '');
  const disabled = project.status === 'searching';
  return <div className="lock-editor">
    <div className="lock-row">
      <label>第
        <input type="number" min={1} max={project.maxGenerations} value={depth} disabled={disabled}
          onChange={event => setDepth(Math.min(project.maxGenerations, Math.max(1, Number(event.target.value) || 1)))} /> 代锁定
      </label>
      <select aria-label="锁点规则" value={ruleId} disabled={disabled} onChange={event => setRuleId(event.target.value)}>
        {project.rulePool.map(entry => <option key={entry.id} value={entry.id}>{entry.id}</option>)}
      </select>
      <button disabled={disabled} onClick={() => {
        const next: RuleLock[] = [...project.locks.filter(lock => lock.depth !== depth), { depth, ruleId }]
          .sort((a, b) => a.depth - b.depth);
        studio.setLocks(project.id, next);
      }}>加锁</button>
    </div>
    {project.locks.length === 0 ? <p className="hint">暂无锁点：搜索可在规则池内自由组合。</p> :
      <ul className="lock-list">{project.locks.map(lock => <li key={lock.depth}>
        <span className="mono">G{lock.depth}</span><code>{lock.ruleId}</code>
        <button aria-label={`移除第${lock.depth}代锁点`} disabled={disabled}
          onClick={() => studio.setLocks(project.id, project.locks.filter(item => item.depth !== lock.depth))}>×</button>
      </li>)}</ul>}
  </div>;
}

function SolutionView({ project }: { project: SpliceProject }) {
  const solution = project.solution;
  if (!solution) return null;
  return <div className="solution-view">
    <div className="solution-summary">
      <span>过渡长度 <strong>{solution.length}</strong> 代</span>
      <span>接头额外发声 <strong>{solution.extraNotes}</strong> 个音符</span>
      <span>出生 <strong>{solution.totalBirths}</strong> / 消亡 <strong>{solution.totalDeaths}</strong></span>
      <span>落点相位 <strong className="mono">{solution.phaseStep}/16</strong>（目标 {solution.targetPhaseStep}/16）</span>
    </div>
    <ol className="step-list">
      {solution.steps.map(step => <li key={step.depth} className={step.locked ? 'locked' : ''}>
        <span className="mono">G{step.depth}</span>
        <code>{step.ruleId}</code>
        {step.locked && <em className="lock-badge">锁</em>}
        <span className="step-sounds">+{step.extraNotes} 音 · {step.births}↑ {step.deaths}↓</span>
      </li>)}
    </ol>
    {solution.alternatives.length > 1 && <details className="alternatives">
      <summary>同等长度的其它规则序列（{solution.alternatives.length} 条，按额外发声比较）</summary>
      <ol start={0}>
        {solution.alternatives.map((alt, index) => <li key={index} className={index === 0 ? 'chosen' : ''}>
          <code>{alt.ruleIds.join(' → ') || '（零代直达）'}</code>
          <span>{alt.totalNotes} 音 · {alt.totalBirths}↑ {alt.totalDeaths}↓{index === 0 ? ' · 当前选用' : ''}</span>
        </li>)}
      </ol>
    </details>}
  </div>;
}

function ImpossibleView({ project }: { project: SpliceProject }) {
  const evidence = project.impossible;
  if (!evidence) return null;
  return <div className="impossible-view" role="alert">
    <strong>无法接上</strong>
    <p>{evidence.message}</p>
    <dl className="evidence-grid">
      <div><dt>已展开状态</dt><dd className="mono">{evidence.expanded}</dd></div>
      <div><dt>到达深度</dt><dd className="mono">{evidence.depthReached} / {evidence.maxGenerations}</dd></div>
      <div><dt>目标哈希</dt><dd className="mono">{evidence.targetHash}</dd></div>
      <div><dt>目标细胞数</dt><dd className="mono">{evidence.targetPopulation}</dd></div>
      {evidence.closest && <>
        <div><dt>最近状态哈希</dt><dd className="mono">{evidence.closest.gridHash}</dd></div>
        <div><dt>最近距离（汉明）</dt><dd className="mono">{evidence.closest.distance}</dd></div>
        <div><dt>出现代数</dt><dd className="mono">{evidence.closest.depth}</dd></div>
      </>}
      {evidence.phaseMisses > 0 && <div><dt>相位错失次数</dt><dd className="mono">{evidence.phaseMisses}</dd></div>}
    </dl>
    <p className="hint">可放宽代数上限、修改或移除锁点后重新搜索；淡入淡出或冻结画面不会被当作合法演化。</p>
  </div>;
}

function ProjectCard({ project, studio, replaying, onPreviewTake, onPreviewJunction, onReplayProject, takes }:
  Props & { project: SpliceProject }) {
  const firstTake = takes.find(take => take.id === project.start.takeId);
  const secondTake = takes.find(take => take.id === project.end.takeId);
  const sourcesReady = Boolean(firstTake && secondTake);
  const busy = project.status === 'searching';
  return <article className={`splice-card status-${project.status}`}>
    <header className="splice-card-head">
      <div><strong>{project.name}</strong><small className="mono">{project.id.slice(0, 8)}</small></div>
      <span className={`splice-badge badge-${project.status}`}>{
        project.status === 'pending' ? '待搜索' :
        project.status === 'searching' ? '搜索中（待定）' :
        project.status === 'solved' ? (project.confirmed ? '已确认' : '待确认') :
        project.status === 'impossible' ? '无解' : '已失效'}
      </span>
    </header>
    <div className="splice-endpoints">
      <MiniGrid grid={project.start.grid} size={project.size} label={`A 尾 · 帧${project.start.frameIndex} · ${project.start.gridHash}`} />
      <span className="splice-arrow">演化 →</span>
      <MiniGrid grid={project.end.grid} size={project.size} label={`B 首 · 帧${project.end.frameIndex} · ${project.end.gridHash}`} />
    </div>
    {!sourcesReady && <p className="warn-line">源演出不在当前档案：导入同身份演出并重新核对后才能重演。</p>}
    {project.status === 'stale' && <p className="warn-line" role="alert">{project.staleReason}</p>}
    <div className="splice-controls">
      <label className="generations-field">代数上限
        <input type="number" min={1} max={MAX_GENERATIONS_LIMIT} value={project.maxGenerations}
          disabled={busy || project.status === 'stale'}
          onChange={event => studio.setMaxGenerations(project.id, Number(event.target.value) || 1)} />
      </label>
      <span className="hint">规则池 {project.rulePool.length} 条，均来自两场已有录制</span>
    </div>
    <LockEditor project={project} studio={studio} />
    <div className="splice-actions">
      <button disabled={busy || project.status === 'stale' || replaying} onClick={() => studio.search(project.id)}>
        {project.partialExpanded > 0 ? '重新求接头' : '求接头'}
      </button>
      {busy && <button onClick={() => studio.stopSearch(project.id)}>暂停（保留待定）</button>}
      {!busy && project.partialExpanded > 0 && project.status !== 'solved' && project.status !== 'impossible' &&
        <button disabled={replaying || project.status === 'stale'} onClick={() => studio.continueSearch(project.id)}>继续搜索</button>}
      {project.status === 'stale' &&
        <button disabled={replaying || !sourcesReady} onClick={() => studio.rebuild(project.id, takes)}>用当前源段重建工程</button>}
    </div>
    {busy && <p className="hint" role="status">已展开 {project.partialExpanded} 个状态，最深第 {project.partialDepth} 代；搜索未完，结果保留为待定。</p>}
    <SolutionView project={project} />
    <ImpossibleView project={project} />
    {project.status === 'solved' && <div className="splice-actions">
      {firstTake && <button disabled={replaying} onClick={() => onPreviewTake(firstTake)}>试听原段 A</button>}
      {secondTake && <button disabled={replaying} onClick={() => onPreviewTake(secondTake)}>试听原段 B</button>}
      <button disabled={replaying || !sourcesReady} onClick={() => onPreviewJunction(project)}>只试听接头</button>
      <button className="primary" disabled={replaying || !sourcesReady || project.confirmed}
        onClick={() => studio.confirm(project.id)}>{project.confirmed ? '已确认' : '确认接头'}</button>
      <button className="primary" disabled={replaying || !sourcesReady || !project.confirmed}
        onClick={() => onReplayProject(project)}>逐代重演整首</button>
    </div>}
    <footer className="splice-card-foot">
      <span className="hint">{project.confirmed ? `确认于 ${project.confirmedAt?.slice(0, 19).replace('T', ' ')}` : '未确认：重演整首前需先确认接头'}</span>
      <span className="foot-buttons">
        <button className="text-button" disabled={replaying || busy} onClick={() => exportSpliceProject(project)}>下载工程</button>
        <button className="text-button" disabled={replaying || busy} onClick={() => studio.remove(project.id)}>删除工程</button>
      </span>
    </footer>
  </article>;
}

export function SplicePanel(props: Props) {
  const { takes, studio } = props;
  const [firstId, setFirstId] = useState('');
  const [secondId, setSecondId] = useState('');
  const [maxGenerations, setMaxGenerations] = useState(16);
  const importInput = useRef<HTMLInputElement>(null);
  return <section className="panel splice-panel" aria-label="演化接头拼接">
    <div className="section-heading">
      <div><h2>演化接头拼接</h2><p className="hint">只允许用两段已有规则真实演化，不淡入淡出、不冻结画面；网格与节奏相位同时到达才算接上</p></div>
      <button disabled={props.replaying} onClick={() => importInput.current?.click()}>导入工程</button>
    </div>
    <div className="splice-create">
      <label>第一段（取末帧）
        <select value={firstId} onChange={event => setFirstId(event.target.value)}>
          <option value="">选择演出…</option>
          {takes.map(take => <option key={take.id} value={take.id}>{take.name}（{take.frames.length} 代）</option>)}
        </select>
      </label>
      <span className="splice-plus">＋</span>
      <label>第二段（取首帧输入）
        <select value={secondId} onChange={event => setSecondId(event.target.value)}>
          <option value="">选择演出…</option>
          {takes.map(take => <option key={take.id} value={take.id}>{take.name}（{take.frames.length} 代）</option>)}
        </select>
      </label>
      <label className="generations-field">最多几代
        <input type="number" min={1} max={MAX_GENERATIONS_LIMIT} value={maxGenerations}
          onChange={event => setMaxGenerations(Number(event.target.value) || 1)} />
      </label>
      <button className="primary" disabled={!firstId || !secondId || firstId === secondId || props.replaying} onClick={() => {
        const first = takes.find(take => take.id === firstId);
        const second = takes.find(take => take.id === secondId);
        if (first && second) {
          const project = studio.create(first, second, maxGenerations);
          if (project) {
            setFirstId('');
            setSecondId('');
          }
        }
      }}>建立接头工程</button>
    </div>
    {studio.projects.length === 0
      ? <p className="empty-takes">先录制或导入两场演出，再建立只靠规则演化的接头。</p>
      : studio.projects.map(project => <ProjectCard key={project.id} {...props} project={project} takes={takes} />)}
    <div className="recording-footer">
      <span role="status">{studio.status}</span>
    </div>
    <input ref={importInput} type="file" hidden accept=".json,application/json" onChange={async event => {
      const file = event.target.files?.[0];
      if (file) {
        if (file.size > 12_000_000) studio.setStatus('接头工程超过 12 MB');
        else studio.importProject(await file.text());
      }
      event.target.value = '';
    }} />
  </section>;
}
