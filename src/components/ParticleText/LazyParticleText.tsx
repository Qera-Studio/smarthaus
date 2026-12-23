"use client";

import dynamic from "next/dynamic";

/**
 * Fetched only where it is shown: the 404 boundary is in every page's tree, so
 * a plain import shipped it on every page. Still server-rendered, heading and all.
 */
export const ParticleText = dynamic(() => import("./ParticleText").then((m) => m.ParticleText));
