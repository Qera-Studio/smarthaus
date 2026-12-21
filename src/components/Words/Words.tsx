import { Fragment } from "react";

/**
 * One inline span per word, spaces as text, so a screen reader still reads one
 * sentence. Animate paint only: inline-block would make it stop at each word.
 */
export function Words({ text, className }: { text: string; className?: string }) {
  return text.split(" ").map((word, index) => (
    <Fragment key={index}>
      {index > 0 && " "}
      <span className={className}>{word}</span>
    </Fragment>
  ));
}
