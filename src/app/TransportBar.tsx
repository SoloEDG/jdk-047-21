interface Props {
  running: boolean; replaying: boolean; generation: number; sound: boolean; busy: boolean;
  onPlay: () => void; onStep: () => void; onReset: () => void; onSound: () => void;
}
export function TransportBar(props: Props) {
  return <div className="transport" aria-label="演奏控制">
    <button className="play-button" disabled={props.busy} onClick={props.onPlay}><span>{props.running ? 'Ⅱ' : '▶'}</span>{props.running ? '暂停' : props.replaying ? '继续重放' : '开始演奏'}</button>
    <button disabled={props.running || props.replaying || props.busy} onClick={props.onStep}>单步 →</button>
    <button onClick={props.onReset}>复位</button>
    <div className="transport-progress"><span className={props.running ? 'live-indicator active' : 'live-indicator'}/><span>{props.replaying ? '录制重放' : props.running ? '正在演化' : '准备演奏'}</span><span className="mono">GEN {String(props.generation).padStart(4, '0')}</span></div>
    <button className="sound-button" aria-pressed={props.sound} onClick={props.onSound}>{props.sound ? '♫ 声音开' : '♫ 声音关'}</button>
  </div>;
}
