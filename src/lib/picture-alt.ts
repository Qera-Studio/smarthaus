import type { PROCESS_DRAWINGS } from "../components/Solution/SolutionPage";
import type { HARDWARE_ICONS } from "../sanity/schema/home-page";
import type { ABOUT_ICONS } from "../sanity/schema/pages";
import type { Locale } from "./locale";

type CodePicture =
  | (typeof ABOUT_ICONS)[number]
  | (typeof HARDWARE_ICONS)[number]
  | (typeof PROCESS_DRAWINGS)[number];

/**
 * What each picture kept in code shows, as its alt text: no picture on the
 * site is decoration (Shivanshu, 2026-12-03). The Studio picks icons from
 * these files by name, so their words live here, beside the lists, and
 * TypeScript fails when a file joins a list without them. In both languages
 * (2.1.0), each table typed by the same list.
 */
const EN: Record<CodePicture, string> = {
  "boundary.svg": "A floor plan with its outline marked",
  "visit.svg": "A shop front under a magnifying glass",
  "existing.svg": "A hammer crossed with a spanner",
  "people.svg": "A person beside lines of text",
  "document.svg": "A page of a document",
  "aftercare.svg": "A house with a plus sign inside it",
  "ac.svg": "An air conditioner blowing air",
  "cctv.svg": "A security camera on a wall bracket",
  "curtains.svg": "A pair of curtains on a rail",
  "garageDoor.svg": "A garage with its door closed",
  "lighting.svg": "A wall light shining downward",
  "smartLock.svg": "A door lock with a keypad",
  "smartScreen.svg": "A control screen on a wall",
  "tv.svg": "A television on a stand",
  "01-inspect.svg":
    "Line drawing of a house on its plot, its rooms measured and marked, with a floor plan lifted above it",
  "02-install.svg":
    "Line drawing of a house opened up, its upper floors lifted to show wiring run through the walls below",
  "03-maintain.svg": "Line drawing of a finished house inside a ring, with a check mark above it",
};

const AR: Record<CodePicture, string> = {
  "boundary.svg": "مخطط أرضي حُدّد محيطه",
  "visit.svg": "واجهة متجر تحت عدسة مكبّرة",
  "existing.svg": "مطرقة متقاطعة مع مفتاح ربط",
  "people.svg": "شخص بجانب أسطر من النص",
  "document.svg": "صفحة من مستند",
  "aftercare.svg": "منزل بداخله علامة زائد",
  "ac.svg": "مكيّف هواء يدفع الهواء",
  "cctv.svg": "كاميرا مراقبة على حامل جداري",
  "curtains.svg": "ستارتان على قضيب",
  "garageDoor.svg": "مرآب بابه مغلق",
  "lighting.svg": "مصباح جداري يضيء إلى الأسفل",
  "smartLock.svg": "قفل باب بلوحة مفاتيح",
  "smartScreen.svg": "شاشة تحكم على جدار",
  "tv.svg": "تلفاز على حامل",
  "01-inspect.svg": "رسم خطي لمنزل على أرضه، غرفه مقيسة ومعلّمة، ومخطط أرضي مرفوع فوقه",
  "02-install.svg":
    "رسم خطي لمنزل مفتوح، طوابقه العليا مرفوعة لتظهر الأسلاك الممدودة في الجدران تحتها",
  "03-maintain.svg": "رسم خطي لمنزل مكتمل داخل حلقة، وفوقه علامة صح",
};

const ALT: Readonly<Record<Locale, Record<CodePicture, string>>> = { en: EN, ar: AR };

/** A code-held picture's alt. Throws on a file with none, so the build fails rather than ship one. */
export function altFor(file: string, locale: Locale = "en"): string {
  const table = ALT[locale] as Record<string, string>;
  const alt = Object.hasOwn(table, file) ? table[file] : undefined;
  if (!alt) throw new Error(`No alt text for "${file}": add it to src/lib/picture-alt.ts`);
  return alt;
}
