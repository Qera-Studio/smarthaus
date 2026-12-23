"use client";

import { useRef, type MouseEvent, type PointerEvent, type ReactNode } from "react";

/**
 * Opens a value while a mouse rests on it, on top of the native click. The rows
 * are `<details name="values">`, so the browser keeps one open; a hover-opened
 * row closes when the mouse leaves (Shivanshu, 2026-10-07).
 *
 * The click that lands on a hover-opened row is swallowed, which pins it open;
 * otherwise the native toggle would shut it.
 *
 * Opening a row slides the list under a still mouse, and Chrome fires boundary
 * events for the shift. So the row remembers the mouse's last page position
 * over it, and a boundary event at that spot is ignored. Page, not screen,
 * coordinates: a scroll can bring the next row to the same screen point.
 *
 * Mouse only, per event: touch, pen, keyboard and no-JS keep plain <details>.
 */
export function ValuesHover({ className, children }: { className?: string; children: ReactNode }) {
  const hoverOpened = useRef<HTMLDetailsElement | null>(null);
  const openedAt = useRef<{ x: number; y: number } | null>(null);

  const onPage = (event: PointerEvent<HTMLDivElement>) => ({
    x: event.clientX + window.scrollX,
    y: event.clientY + window.scrollY,
  });

  const stillPointer = (event: PointerEvent<HTMLDivElement>) => {
    const { x, y } = onPage(event);
    return openedAt.current?.x === x && openedAt.current.y === y;
  };

  function onPointerOver(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || stillPointer(event)) return;
    const row = (event.target as Element).closest("details");
    if (!row || row.open) return;
    row.open = true;
    hoverOpened.current = row;
    openedAt.current = onPage(event);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && hoverOpened.current?.contains(event.target as Node))
      openedAt.current = onPage(event);
  }

  function onPointerOut(event: PointerEvent<HTMLDivElement>) {
    const row = hoverOpened.current;
    if (event.pointerType !== "mouse" || !row || stillPointer(event)) return;
    // pointerout also fires moving between children of the same row.
    if (row.contains(event.relatedTarget as Node | null)) return;
    row.open = false;
    hoverOpened.current = null;
    openedAt.current = null;
  }

  function onClick(event: MouseEvent<HTMLDivElement>) {
    const row = (event.target as Element).closest("summary")?.parentElement;
    if (!row || row !== hoverOpened.current) return;
    event.preventDefault();
    hoverOpened.current = null;
  }

  return (
    // Delegated listeners, not a control: the controls are the native
    // <summary> rows inside, which the keyboard already operates.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- delegation to native <summary>; see above
    <div
      className={className}
      onPointerOver={onPointerOver}
      onPointerMove={onPointerMove}
      onPointerOut={onPointerOut}
      onClick={onClick}
    >
      {children}
    </div>
  );
}
