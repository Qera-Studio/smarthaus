import { useLayoutEffect, useRef } from "react";
import styles from "./Consent.module.scss";

type SwitchProps = {
  /** Form control name, and the id the label points at. */
  id: string;
  /** Accessible name. Rendered by the caller, so passed for aria-labelledby. */
  labelId: string;
  checked: boolean;
  onChange?: (next: boolean) => void;
  /**
   * Visibly on and genuinely not operable (the Essential row): the real
   * `disabled`, since a switch that looks live and silently refuses is a dark
   * pattern.
   */
  disabled?: boolean;
  /** Extra description, for the row body copy. */
  describedBy?: string;
};

/**
 * The consent toggle: a native `<input type="checkbox" role="switch">` styled
 * with `appearance: none`, so keyboard, accessibility tree and `:checked` come
 * from the platform. `role="switch"` so a screen reader says on/off; no
 * `aria-checked`, which the native state already sets.
 *
 * A toggle made before hydration is kept: React would otherwise set back a
 * checkbox the visitor flipped on a slow phone. At mount a disagreement with
 * the DOM is the visitor's, reported through onChange.
 */
export function Switch({
  id,
  labelId,
  checked,
  onChange,
  disabled = false,
  describedBy,
}: SwitchProps) {
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const element = input.current;
    if (element && onChange && !disabled && element.checked !== checked) onChange(element.checked);
    // Mount only: after hydration the input is controlled and cannot drift.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <input
      ref={input}
      type="checkbox"
      role="switch"
      id={id}
      className={styles.switch}
      checked={checked}
      disabled={disabled}
      // aria-disabled too, so assistive tech announces it rather than skipping it.
      aria-disabled={disabled || undefined}
      aria-labelledby={labelId}
      aria-describedby={describedBy}
      onChange={onChange ? (event) => onChange(event.currentTarget.checked) : undefined}
    />
  );
}
