import type { BENTO_DRAWINGS } from "../components/Bento/Bento";
import type { PROCESS_DRAWINGS } from "../components/ProcessCards/ProcessCards";
import type { ABOUT_ICONS } from "../sanity/schema/pages";
import type { Locale } from "./locale";

type CodePicture =
  | (typeof ABOUT_ICONS)[number]
  | (typeof PROCESS_DRAWINGS)[number]
  | (typeof BENTO_DRAWINGS)[number];

/**
 * What each picture kept in code shows, as its alt text: no picture on the site
 * is decoration (Shivanshu, 2026-12-03). The icons are Lucide's drawings, so
 * these say what Lucide draws (each file names its icon). Both languages' tables
 * are typed by the same list, so a file without words fails TypeScript.
 */
const EN: Record<CodePicture, string> = {
  "boundary.svg": "A stretch of fence",
  "visit.svg": "A magnifying glass inside a frame",
  "existing.svg": "A spanner set diagonally",
  "people.svg": "Two people side by side",
  "document.svg": "A page of text",
  "aftercare.svg": "A house with a plus sign inside it",
  "01-inspect.svg":
    "Line drawing of a house on its plot, its rooms measured and marked, with a floor plan lifted above it",
  "02-install.svg":
    "Line drawing of a house opened up, its upper floors lifted to show wiring run through the walls below",
  "03-maintain.svg": "Line drawing of a finished house inside a ring, with a check mark above it",
  "privacy.svg":
    "Line drawing of a villa on its plot, with walls that rise all round it and close over its roof",
  "encrypted-link.svg":
    "Line drawing of two computers joined by one cable that runs through a padlock",
};

const AR: Record<CodePicture, string> = {
  "boundary.svg": "جزء من سياج",
  "visit.svg": "عدسة مكبّرة داخل إطار",
  "existing.svg": "مفتاح ربط مائل",
  "people.svg": "شخصان جنبًا إلى جنب",
  "document.svg": "صفحة من نص",
  "aftercare.svg": "منزل بداخله علامة زائد",
  "01-inspect.svg": "رسم خطي لمنزل على أرضه، غرفه مقيسة ومعلّمة، ومخطط أرضي مرفوع فوقه",
  "02-install.svg":
    "رسم خطي لمنزل مفتوح، طوابقه العليا مرفوعة لتظهر الأسلاك الممدودة في الجدران تحتها",
  "03-maintain.svg": "رسم خطي لمنزل مكتمل داخل حلقة، وفوقه علامة صح",
  "privacy.svg": "رسم خطي لفيلا على أرضها، ترتفع حولها جدران من كل جانب وتُغلق فوق سطحها",
  "encrypted-link.svg": "رسم خطي لجهازي كمبيوتر يصل بينهما كابل واحد يمرّ عبر قفل",
};

const ALT: Readonly<Record<Locale, Record<CodePicture, string>>> = { en: EN, ar: AR };

/** A code-held picture's alt. Throws on a file with none, so the build fails rather than ship one. */
export function altFor(file: string, locale: Locale = "en"): string {
  const table = ALT[locale] as Record<string, string>;
  const alt = Object.hasOwn(table, file) ? table[file] : undefined;
  if (!alt) throw new Error(`No alt text for "${file}": add it to src/lib/picture-alt.ts`);
  return alt;
}
