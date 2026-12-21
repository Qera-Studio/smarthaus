/**
 * The newest IntersectionObserver entry, for an observer of one target. A
 * callback can get several queued entries for it, oldest first (a scroll just
 * as the observer starts), and reading the first applies a stale state no later
 * crossing corrects: the nav's capsule never formed. With several targets, fold
 * over them by target instead.
 */
export function latestEntry(
  entries: readonly IntersectionObserverEntry[],
): IntersectionObserverEntry | undefined {
  return entries[entries.length - 1];
}
