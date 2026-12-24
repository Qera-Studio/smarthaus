import type { Handler } from "./image-cache";

/**
 * The Studio is static files in the Worker's assets, built into public/studio by
 * `pnpm build:studio` (checklist 264), so none of Sanity is in the Worker's
 * script, whose startup compiles every byte of it. The assets answer the
 * Studio's files and /studio/ itself before the Worker runs. Any other path
 * under /studio is one of the Studio's own routes, opened directly or reloaded:
 * `withStudio` answers it with the Studio's page from the assets, which give it
 * public/_headers' headers as they give /studio/ (the asset worker sets them on
 * every response it makes, the binding's included).
 */

/** The page the assets serve for the Studio's folder. */
export const STUDIO_PAGE = "/studio/";

/** The part of the assets binding this needs: `env.ASSETS` on the Worker. */
export interface AssetsEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

/** A route the Studio draws itself; a missing file under static/ stays a 404. */
export function isStudioRoute(pathname: string): boolean {
  return pathname.startsWith(STUDIO_PAGE) && !pathname.startsWith(`${STUDIO_PAGE}static/`);
}

export function withStudio<Env extends AssetsEnv>(handler: Handler<Env>): Handler<Env> {
  return {
    ...handler,
    fetch(request, env, ctx) {
      const url = new URL(request.url);
      const read = request.method === "GET" || request.method === "HEAD";
      if (!read || !isStudioRoute(url.pathname)) return handler.fetch(request, env, ctx);
      return env.ASSETS.fetch(new Request(new URL(STUDIO_PAGE, url), request));
    },
  };
}
