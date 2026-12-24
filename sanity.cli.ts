// For the Sanity CLI (dataset import, CORS, tokens, and the Studio's build). A
// plain object: the CLI's loader could not resolve defineCliConfig here ("Class
// extends value undefined"), and defineCliConfig only returns its argument.
const api = {
  projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ?? "nqc5m5ls",
  dataset: process.env.NEXT_PUBLIC_SANITY_DATASET ?? "production",
};

const config = {
  api,
  // The Studio is built as static files into public/studio and served at
  // /studio from the Worker's assets, out of the Worker's script (checklist 264).
  project: { basePath: "/studio" },
  // Never Sanity's own copy from its CDN: the Studio is this build's files.
  deployment: { autoUpdates: false },
  vite: (vite: { define?: Record<string, string> }) => ({
    ...vite,
    // Not public/: Vite would copy the whole site into the Studio.
    publicDir: false,
    // Sanity's build hands the browser only SANITY_STUDIO_ names, and no
    // `process`. src/sanity/env.ts reads the site's two public ids, so those
    // two are written in, and nothing else.
    define: {
      ...vite.define,
      "process.env.NEXT_PUBLIC_SANITY_PROJECT_ID": JSON.stringify(api.projectId),
      "process.env.NEXT_PUBLIC_SANITY_DATASET": JSON.stringify(api.dataset),
    },
  }),
};

export default config;
