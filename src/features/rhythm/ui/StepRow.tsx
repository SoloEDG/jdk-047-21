interface Props {
  name: string;
  region: number;
  gates: boolean[];
  step: number;
  disabled: boolean;
  onToggle: (step: number) => void;
}
export function StepRow({ name, region, gates, step, disabled, onToggle }: Props) {
  return <div className={`step-row region-${region}`}><span>{name}</span><div className="step-buttons">{gates.map((on, index) =>
    <button key={index} aria-label={`${name}第${index + 1}步`} aria-pressed={on} disabled={disabled} className={`${on ? 'on' : ''} ${index === step ? 'playhead' : ''}`} onClick={() => onToggle(index)}><span>{index + 1}</span></button>
  )}</div></div>;
}
