import { useRef } from 'react';
import type { Performance } from '../../../shared/types';
interface Props {
  takes: Performance[]; recording: boolean; frameCount: number; replaying: boolean; replayIndex: number;
  status: string; onRecord: () => void; onReplay: (take: Performance) => void;
  onExport: (take: Performance) => void; onDelete: (id: string) => void; onImport: (text: string) => void;
}
export function RecordingPanel(props: Props) {
  const input = useRef<HTMLInputElement>(null);
  return <section className="panel recording-panel" aria-label="演出录制">
    <div className="section-heading"><div><h2>演出录制</h2><p className="hint">逐代重演规则与声音 · 本地保留最近四场</p></div><button className={`record-button ${props.recording ? 'recording' : ''}`} disabled={props.replaying} onClick={props.onRecord}><i/>{props.recording ? `结束录制 · ${props.frameCount} 代` : '开始录制'}</button></div>
    <div className="take-list">{props.takes.length === 0 ? <p className="empty-takes">先录一段，留下这片细胞的声音。</p> : props.takes.map(take => <div className="take-row" key={take.id}><span className="take-symbol">≋</span><div><strong>{take.name}</strong><small>{take.frames.length} 代 · {take.frames[0]?.rhythm.bpm} BPM</small></div><button disabled={props.recording || props.replaying} onClick={() => props.onReplay(take)}>重放</button><button onClick={() => props.onExport(take)}>下载</button><button aria-label={`删除${take.name}`} disabled={props.replaying || props.recording} onClick={() => props.onDelete(take.id)}>×</button></div>)}</div>
    <div className="recording-footer"><button disabled={props.recording || props.replaying} onClick={() => input.current?.click()}>导入演出</button><span role="status">{props.replaying ? `重放第 ${props.replayIndex} 代` : props.status}</span></div>
    <input ref={input} type="file" hidden accept=".json,application/json" onChange={async event => {
      const file = event.target.files?.[0];
      if (file) {
        if (file.size > 8_000_000) props.onImport('');
        else props.onImport(await file.text());
      }
      event.target.value = '';
    }}/>
  </section>;
}
