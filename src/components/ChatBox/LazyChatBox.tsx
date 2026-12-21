"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type { ChatBox as Box } from "./ChatBox";
import { ChatCorner } from "./ChatCorner";

const Full = dynamic(() => import("./ChatBox").then((m) => m.ChatBox));

/**
 * The chat box, fetched only while the chat is on (an alias is set). The
 * layout puts it on every page, and Turbopack bundles every client component a
 * layout imports into one chunk whether it renders or not, so a plain import
 * shipped all of the chat to every visitor while the chat was off (row 60).
 * Off, the corner is the WhatsApp link alone; on, the box is still rendered on
 * the server, as before.
 */
export function ChatBox(props: ComponentProps<typeof Box>) {
  return props.alias ? <Full {...props} /> : <ChatCorner whatsapp={props.whatsapp} />;
}
