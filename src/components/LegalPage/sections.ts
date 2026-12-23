/**
 * A section of a legal page or the FAQ. The ToC and the body's <h2>s both
 * render from one list, so they cannot drift apart.
 */

export type LegalSection = {
  /** Scroll anchor. Stable: it appears in shared URLs. */
  id: string;
  /** The full heading, rendered as the <h2>. */
  title: string;
  /** Optional shorter label for the ToC rail. Falls back to `title`. */
  short?: string;
};
