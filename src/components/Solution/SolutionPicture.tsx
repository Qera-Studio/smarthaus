"use client";

import Image from "next/image";
import { useState } from "react";

import { openedWith, solutionPictureProps } from "../../lib/solution-picture";
import { usePage } from "../../lib/use-page";
import type { Picture } from "../../sanity/types";

/**
 * The page's picture: the menu's own, in the server's HTML, or the one the
 * visitor opened the page with, on the way in from the hero strip or the
 * hardware (Shivanshu, 2026-12-21). Chosen once, as the page arrives: the
 * router puts the page in fresh, so nothing changes under hydration, and a
 * full load knows of no other picture.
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
