import { ui } from "../../content/ui";

/**
 * The standards in the connectivity section, in drawn order. Each is confirmed
 * as installed (Shivanshu, 2026-11-16); a new one is asked first. Five are
 * certification marks, cleared by counsel (Shivanshu, 2026-12-18). Sizes are
 * each file's own, in CSS px.
 */
export interface Protocol {
  name: string;
  /** File name in public/landing/connectivity/. */
  logo: string;
  width: number;
  height: number;
}

export const PROTOCOLS: readonly Protocol[] = [
  { name: "CoSS", logo: "coss.svg", width: 121, height: 32 },
  { name: "Matter", logo: "matter.svg", width: 149, height: 32 },
  { name: "Zigbee", logo: "zigbee.svg", width: 134, height: 32 },
  { name: "Wi-Fi", logo: "wifi.svg", width: 54, height: 32 },
  { name: "Z-Wave", logo: "zwave.svg", width: 72, height: 32 },
  { name: "Bluetooth", logo: "bluetooth.svg", width: 130, height: 32 },
];

/** The row's English accessible name; pages use their own language's (ui.protocols). */
export const PROTOCOLS_LABEL = ui("en").protocols;
