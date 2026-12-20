import { createElement, type ReactElement, type ReactNode } from "react";

const TAG = /<(\/?)([a-z]+)([^>]*?)(\/?)>/gi;
const ATTRIBUTE = /([\w:-]+)='([^']*)'/g;

/** React's name for an attribute: stroke-width is strokeWidth; data- and aria- stay. */
export const propName = (name: string) =>
  /^(data|aria)-/.test(name)
    ? name
    : name.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase());

type Open = { tag: string; props: Record<string, string>; children: ReactNode[] };

const close = ({ tag, props, children }: Open) => createElement(tag, props, ...children);

/**
 * One of drawings.json's drawings as React elements, built on the server.
 * Not dangerouslySetInnerHTML: on a soft navigation React writes that through
 * innerHTML, a Trusted Types sink the default policy refuses
 * (src/lib/trusted-types.ts; found 2026-12-19). The drawings are this repo's
 * own: elements and single-quoted attributes, no text and no comments, which
 * ProcessCards.test.tsx holds.
 */
export function drawing(svg: string): ReactElement {
  const stack: Open[] = [{ tag: "", props: {}, children: [] }];
  for (const [, closing, tag, attributes, empty] of svg.matchAll(TAG)) {
    const parent = () => stack.at(-1)!;
    if (closing) {
      const done = stack.pop()!;
      parent().children.push(close(done));
      continue;
    }
    const props = Object.fromEntries(
      Array.from(attributes!.matchAll(ATTRIBUTE), ([, name, value]) => [propName(name!), value!]),
    );
    const open = { tag: tag!, props, children: [] };
    if (empty) parent().children.push(close(open));
    else stack.push(open);
  }
  return stack[0]!.children[0] as ReactElement;
}
