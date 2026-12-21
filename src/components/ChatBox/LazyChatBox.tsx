"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type { ChatBox as Box } from "./ChatBox";
import { ChatCorner } from "./ChatCorner";

const Full = dynamic(() => import("./ChatBox").then((m) => m.ChatBox));

/**
 * The chat box, fetched only while the chat is on (an alias is set): Turbopack
 * puts every client component a layout imports in one chunk, rendered or not.
 * Off, the corner is the WhatsApp link alone; on, the box is server-rendered.
 */
export function ChatBox(props: ComponentProps<typeof Box>) {
  return props.alias ? <Full {...props} /> : <ChatCorner whatsapp={props.whatsapp} />;
}
