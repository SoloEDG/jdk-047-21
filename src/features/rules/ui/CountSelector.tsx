interface Props {
  label: string;
  values: number[];
  disabled: boolean;
  onToggle: (count: number) => void;
}
export function CountSelector({ label, values, disabled, onToggle }: Props) {
  return <fieldset className="count-field" disabled={disabled}>
    <legend>{label}</legend>
    <div className="count-buttons">{Array.from({ length: 9 }, (_, count) =>
      <button key={count} aria-label={`${label} ${count}`} aria-pressed={values.includes(count)} className={values.includes(count) ? 'selected' : ''} onClick={() => onToggle(count)}>{count}</button>
    )}</div>
  </fieldset>;
}
