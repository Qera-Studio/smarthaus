// The Studio at /studio, built as static files by `pnpm build:studio` from
// sanity.config.ts, which re-exports this (checklist 264). No part of Next
// imports it.
import { defineConfig } from "sanity";
import { presentationTool } from "sanity/presentation";
import { structureTool } from "sanity/structure";
import { dataset, projectId } from "./env";
import { COLLECTIONS, schemaTypes } from "./schema";
import { structure } from "./structure";

export { dataset, projectId };

/**
 * Types whose documents are all fixed: no create, duplicate or delete. Every
 * document type but the articles, which editors write.
 */
const creatable: readonly string[] = COLLECTIONS;
const FIXED = new Set(
  schemaTypes
    .filter((t) => t.type === "document" && !creatable.includes(t.name))
    .map((t) => t.name),
);

export default defineConfig({
  name: "smarthaus",
  title: "Smarthaus",
  // No basePath: the build's own, /studio (sanity.cli.ts), is the root, and
  // Sanity joins a workspace's to it, so a second would make /studio/studio.
  projectId,
  dataset,
  plugins: [
    structureTool({ structure }),
    // The live preview of drafts, same origin; the route below turns draft mode
    // on with the server's Viewer token.
    presentationTool({
      previewUrl: { origin: "same-origin", previewMode: { enable: "/api/draft-mode/enable" } },
    }),
  ],
  schema: {
    types: schemaTypes as never,
    // Only an article from the "+" menu: every page already exists.
    templates: (templates) => templates.filter((t) => !FIXED.has(t.schemaType)),
  },
  document: {
    actions: (actions, { schemaType }) =>
      FIXED.has(schemaType)
        ? actions.filter(({ action }) => action !== "delete" && action !== "duplicate")
        : actions,
    newDocumentOptions: (items) => items.filter((item) => !FIXED.has(item.templateId)),
  },
});
