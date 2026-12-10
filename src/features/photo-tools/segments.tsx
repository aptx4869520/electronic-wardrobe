import { useId } from "react";
import styles from "./studio-bench.module.css";

// A few short choices in one row (aspect ratio, quality). Real radio buttons, so the arrow keys work.
export function Segments<T extends string>({ label, value, options, onChange, disabled }: { readonly label: string; readonly value: T; readonly options: readonly T[]; readonly onChange: (value: T) => void; readonly disabled?: boolean }) {
  const name = useId();
  return <fieldset className={styles.segments} disabled={disabled}>
    <legend>{label}</legend>
    <div>{options.map((option) => <label key={option}>
      <input type="radio" name={name} value={option} checked={option === value} onChange={() => onChange(option)} /><span>{option}</span>
    </label>)}</div>
  </fieldset>;
}
