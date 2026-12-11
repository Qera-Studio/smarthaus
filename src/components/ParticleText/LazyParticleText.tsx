"use client";

import dynamic from "next/dynamic";

/**
 * The particle text, fetched only on a page that shows it: the 404, its
 * global twin and the coming-soon pages (Shivanshu, 2026-12-12). The site's
 * 404 boundary is in every page's tree, so a plain import put its 2.3KB
 * gzipped on every page. Still rendered on the server, so the heading is in
 * the HTML before the effect arrives.
 */
export const ParticleText = dynamic(() => import("./ParticleText").then((m) => m.ParticleText));
