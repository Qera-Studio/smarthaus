import { plainText } from "../../lib/faq-data";
import { Fragment } from "react";
import { Placeholder } from "../LegalPage";
import type { FaqEntry } from "../../sanity/types";
import styles from "./Faq.module.scss";

/**
 * One question, a native <details>: the browser gives keyboard operation, the
 * expanded state and find-in-page for free, and every answer is in the HTML.
 */
export function FaqAccordion({ entry, group }: { entry: FaqEntry; group?: string }) {
  return (
    // `group` is the native `name`: rows sharing one open one at a time.
    <details className={styles.entry} id={entry.id} name={group}>
      {/*
        No role or aria-expanded: a bare <summary> already exposes its expanded
        state. Playwright's getByRole("button") misses it, so e2e finds it by
        element; do not add a role to suit a locator.
      */}
      <summary className={styles.question}>
        <span className={styles.questionText}>{entry.question}</span>
        {/* Hidden: <summary> already announces the state. */}
        <svg
          className={styles.chevron}
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>

      <div className={styles.answer}>
        {entry.answer.map((paragraph, i) => (
          <p key={i}>{renderPlaceholders(paragraph)}</p>
        ))}
        {entry.pending ? (
          <p className={styles.pendingNote}>
            <Placeholder>{entry.pending}</Placeholder>
          </p>
        ) : null}
      </div>
    </details>
  );
}

/**
 * Wraps every `{…}` span in the placeholder marker; no other prose uses braces.
 * The capture group puts the matches at odd indices.
 */
function renderPlaceholders(text: string) {
  const parts = text.split(/\{([^}]+)\}/g);
  return parts.map((part, i) =>
    i % 2 === 1 ? <Placeholder key={i}>{part}</Placeholder> : <Fragment key={i}>{part}</Fragment>,
  );
}

/** The plain-text answer, placeholder braces stripped. Used for the JSON-LD. */
export function plainAnswer(entry: FaqEntry): string {
  return plainText(entry.answer);
}
