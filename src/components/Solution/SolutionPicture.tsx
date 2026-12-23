"use client";

import Image from "next/image";
import { useState } from "react";

import { openedWith, solutionPictureProps } from "../../lib/solution-picture";
import { usePage } from "../../lib/use-page";
import type { Picture } from "../../sanity/types";

/**
 * The page's picture: the menu's, or the one it was opened from in the hero
 * strip or the hardware (Shivanshu, 2026-12-21). Chosen once on arrival, so
 * nothing changes under hydration.
 */
export function SolutionPicture({
  picture,
  className,
}: {
  picture: Picture;
  className: string | undefined;
}) {
  const { href } = usePage();
  const [other] = useState(() => openedWith(href));
  const { alt, ...props } = solutionPictureProps(other ?? picture);
  return <Image {...props} alt={alt} className={className} loading="eager" fetchPriority="high" />;
}
