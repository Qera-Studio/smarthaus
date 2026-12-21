import { notFound } from "next/navigation";

/**
 * A page that throws, for e2e/error-pages.spec.ts. Only under Playwright;
 * everywhere else a 404. Dynamic, so the check runs per request, not at build,
 * where the e2e build would fail on it.
 */
export const dynamic = "force-dynamic";

export default function E2EError(): never {
  if (process.env.PLAYWRIGHT !== "1") notFound();
  throw new Error("e2e: the error boundary under test");
}
