import type { Instrumentation } from "next";
import { checkConfig } from "./lib/runtime-config";

/**
 * Runs once per server instance. A production deployment missing its Resend or
 * Sanity settings says so at start-up, in one line naming each variable, never
 * its value. Logs rather than throws: a throw fails every server route, while
 * the form already fails safe to WhatsApp (Security System §18). Production
 * only (DEPLOY_ENV): local and CI builds run without the keys.
 */
export function register() {
  if (process.env.DEPLOY_ENV !== "production") return;
  const problems = checkConfig({
    ...process.env,
    // Read as the build bakes them in: a Worker has no NEXT_PUBLIC_ variables
    // at run time, and named this way the check read none (2026-12-23).
    NEXT_PUBLIC_SANITY_PROJECT_ID: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID,
    NEXT_PUBLIC_SANITY_DATASET: process.env.NEXT_PUBLIC_SANITY_DATASET,
  });
  if (problems.length > 0) {
    console.error(JSON.stringify({ event: "config-invalid", problems }));
  }
}

/**
 * Every server error, as one structured line with its route (Security System
 * §13). Name and digest, not the message, which can carry a lead's details; the
 * digest matches the error a visitor saw. The path loses its query string too.
 */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  const digest =
    typeof error === "object" && error !== null && "digest" in error
      ? String((error as { digest: unknown }).digest)
      : undefined;
  console.error(
    JSON.stringify({
      event: "request-error",
      name: error instanceof Error ? error.name : typeof error,
      digest,
      method: request.method,
      path: request.path.split("?")[0],
      routePath: context.routePath,
      routeType: context.routeType,
    }),
  );
};
