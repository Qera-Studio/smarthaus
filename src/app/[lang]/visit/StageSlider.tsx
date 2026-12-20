import { usePage } from "../../../lib/use-page";
import { STAGES, type Stage } from "../../../lib/visit-fields";
import styles from "./page.module.scss";

/**
 * How far along the property is: a native range with four stops, drawn over.
 * A range always has a value and this question may have none, so the answer is
 * a hidden input beside it and the dot is hollow until one is given. A click
 * counts as an answer too, since a range says nothing when it is pressed where
 * it already stands, at the first stop.
 */
export function StageSlider({
  labelledBy,
  stage,
  onPick,
}: {
  labelledBy: string;
  stage: Stage | "";
  onPick: (stage: Stage) => void;
}) {
  const { t } = usePage();
  const v = t.visit;
  const at = stage === "" ? undefined : STAGES.indexOf(stage);
  const pick = (value: string) => onPick(STAGES[Number(value)]!);
  return (
    <>
      <div className={styles.slider} data-at={at}>
        <div className={styles.stops}>
          {STAGES.map((option, i) => (
            <button
              key={option}
              type="button"
              className={styles.stop}
              aria-pressed={i === at}
              data-passed={at !== undefined && i <= at ? "" : undefined}
              onClick={() => onPick(option)}
            >
              {v.stages[option]}
            </button>
          ))}
        </div>
        <input
          id="stage"
          type="range"
          min={0}
          max={STAGES.length - 1}
          step={1}
          value={at ?? 0}
          className={styles.range}
          aria-labelledby={labelledBy}
          aria-valuetext={stage === "" ? v.stageUnset : v.stages[stage]}
          onChange={(event) => pick(event.currentTarget.value)}
          onClick={(event) => pick(event.currentTarget.value)}
        />
        <span className={styles.thumb} aria-hidden="true" />
        <input type="hidden" name="stage" value={stage} />
      </div>
      <p className={styles.hint} aria-live="polite">
        {stage === "" ? v.stageHint : v.stageNotes[stage]}
      </p>
    </>
  );
}
