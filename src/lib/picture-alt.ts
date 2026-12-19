import type { PROCESS_DRAWINGS, PROCESS_LAYERS } from "../components/Solution/SolutionPage";
import type { HARDWARE_ICONS } from "../sanity/schema/home-page";
import type { ABOUT_ICONS } from "../sanity/schema/pages";
import type { Locale } from "./locale";

type CodePicture =
  | (typeof ABOUT_ICONS)[number]
  | (typeof HARDWARE_ICONS)[number]
  | (typeof PROCESS_DRAWINGS)[number]
  | (typeof PROCESS_LAYERS)[keyof typeof PROCESS_LAYERS][number];

/**
 * What each picture kept in code shows, as its alt text: no picture on the
 * site is decoration (Shivanshu, 2026-12-03). The about and hardware icons
 * are Lucide's drawings since 2026-12-12, the solution pages' family, so
 * these say what Lucide draws (each file names its icon). The Studio picks icons from
 * these files by name, so their words live here, beside the lists, and
 * TypeScript fails when a file joins a list without them. In both languages
 * (2.1.0), each table typed by the same list.
 */
const EN: Record<CodePicture, string> = {
  "boundary.svg": "A stretch of fence",
  "visit.svg": "A magnifying glass inside a frame",
  "existing.svg": "A spanner set diagonally",
  "people.svg": "Two people side by side",
  "document.svg": "A page of text",
  "aftercare.svg": "A house with a plus sign inside it",
  "ac.svg": "An air conditioner blowing air",
  "cctv.svg": "A security camera on a wall bracket",
  "curtains.svg": "A window blind with its cord",
  "garageDoor.svg": "A garage with its door closed",
  "lighting.svg": "A wall light shining downward",
  "smartLock.svg": "A padlock with a keyhole",
  "smartScreen.svg": "A touch screen",
  "tv.svg": "A television on a stand",
  "01-inspect.svg":
    "Line drawing of a house on its plot, its rooms measured and marked, with a floor plan lifted above it",
  "02-install.svg":
    "Line drawing of a house opened up, its upper floors lifted to show wiring run through the walls below",
  "03-maintain.svg": "Line drawing of a finished house inside a ring, with a check mark above it",
  "01-inspect-plane.svg": "The plane the house is measured on, with its survey markers",
  "01-inspect-upper.svg": "The house's upper walls, in outline",
  "01-inspect-plan.svg": "The floor plan lifted above the house",
  "02-install-floors.svg": "The upper floors, lifted above the walls",
  "03-maintain-badge.svg": "The check mark above the house",
};

const AR: Record<CodePicture, string> = {
  "boundary.svg": "جزء من سياج",
  "visit.svg": "عدسة مكبّرة داخل إطار",
  "existing.svg": "مفتاح ربط مائل",
  "people.svg": "شخصان جنبًا إلى جنب",
  "document.svg": "صفحة من نص",
  "aftercare.svg": "منزل بداخله علامة زائد",
  "ac.svg": "مكيّف هواء يدفع الهواء",
  "cctv.svg": "كاميرا مراقبة على حامل جداري",
  "curtains.svg": "ستارة نافذة بحبلها",
  "garageDoor.svg": "مرآب بابه مغلق",
  "lighting.svg": "مصباح جداري يضيء إلى الأسفل",
  "smartLock.svg": "قفل بفتحة مفتاح",
  "smartScreen.svg": "شاشة لمس",
  "tv.svg": "تلفاز على حامل",
  "01-inspect.svg": "رسم خطي لمنزل على أرضه، غرفه مقيسة ومعلّمة، ومخطط أرضي مرفوع فوقه",
  "02-install.svg":
    "رسم خطي لمنزل مفتوح، طوابقه العليا مرفوعة لتظهر الأسلاك الممدودة في الجدران تحتها",
  "03-maintain.svg": "رسم خطي لمنزل مكتمل داخل حلقة، وفوقه علامة صح",
  "01-inspect-plane.svg": "المستوى الذي يُقاس عليه المنزل، وعليه علامات المسح",
  "01-inspect-upper.svg": "جدران المنزل العليا، بخطها الخارجي",
  "01-inspect-plan.svg": "المخطط الأرضي مرفوعًا فوق المنزل",
  "02-install-floors.svg": "الطوابق العليا مرفوعة فوق الجدران",
  "03-maintain-badge.svg": "علامة الصح فوق المنزل",
};

const ALT: Readonly<Record<Locale, Record<CodePicture, string>>> = { en: EN, ar: AR };

/** A code-held picture's alt. Throws on a file with none, so the build fails rather than ship one. */
export function altFor(file: string, locale: Locale = "en"): string {
  const table = ALT[locale] as Record<string, string>;
  const alt = Object.hasOwn(table, file) ? table[file] : undefined;
  if (!alt) throw new Error(`No alt text for "${file}": add it to src/lib/picture-alt.ts`);
  return alt;
}
