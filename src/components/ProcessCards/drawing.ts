import { createElement, type ReactElement, type ReactNode } from "react";

const TAG = /<(\/?)([a-z]+)(?![a-z])([^>]*?)(\/?)>/gi;
const ATTRIBUTE = /([\w:-]+)='([^']*)'/g;

/** React's name for an attribute: stroke-width is strokeWidth; data- and aria- stay. */
export const propName = (name: string) =>
  /^(data|aria)-/.test(name)
    ? name
    : name.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase());

type Open = { tag: string; props: Record<string, string>; children: ReactNode[] };

const close = ({ tag, props, children }: Open) => createElement(tag, props, ...children);

/**
 * A drawings.json drawing as React elements. Not dangerouslySetInnerHTML: a
 * soft navigation writes that through innerHTML, a Trusted Types sink
 * (src/lib/trusted-types.ts). Parses only elements and single-quoted
 * attributes, which ProcessCards.test.tsx holds the files to.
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
