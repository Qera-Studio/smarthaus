import { searchText } from "../lib/search-text";

// The claims audit (AGENTS.md), enforced where the copy is now written: in
// the Studio. Every copy field runs this on publish, so a phrase the brand may
// not use cannot reach the site, whoever types it.
//
// Narrow on purpose. A word like "best" is fine in "the best system is the one
// you stop noticing"; what is listed here has no honest use on this site. Legal
// text is not checked: it says "unauthorised access" and "we cannot guarantee"
// because it must. Widening the list means asking first, like any claim.
const BANNED: readonly [RegExp, string][] = [
  [/\bcertified\b/i, 'a tier ("certified") that has not been confirmed'],
  [
    /\bauthori[sz]ed (dealer|partner|installer|reseller)\b/i,
    'a tier ("authorised") that has not been confirmed',
  ],
  [/\b(platinum|gold|premier) partner\b/i, "a partner tier that has not been confirmed"],
  [/\baward[- ]winning\b/i, "an award with no source"],
  [/\byears of experience\b/i, "a track record in years; state the founding year, 2019, instead"],
  [/\btrusted by\b/i, '"trusted by", a claim with no source'],
  [/\b(industry|market)[- ]leading\b/i, "a superlative"],
  [/\b(world|best)[- ]in[- ]class\b|\bworld[- ]class\b/i, "a superlative"],
  [/\bcutting[- ]edge\b/i, '"cutting-edge", which the tone of voice rules out'],
  [/\brevolutionary\b/i, '"revolutionary", which the tone of voice rules out'],
  [/\bstate[- ]of[- ]the[- ]art\b/i, "a superlative"],
  [/\b(number one|no\. ?1)\b|#1\b/i, "a ranking with no source"],
  [/\bunmatched\b|\bunrivall?ed\b/i, "a superlative"],
  [/!/, "an exclamation mark, which the tone of voice rules out"],
  [/—/, "an em dash, which the site never uses"],
];

// The same claims in Arabic (2.1.0), matched in the folded form the blog's
// search uses (`searchText`): no short vowels, one alef, ta marbuta as ha, so
// "ثوريًا" and "ثوريا", "مركّب" and "مركب" are one word to the audit. \b knows
// only Latin letters, so each phrase is bounded by anything that is not a
// letter, and may take the joined "and", "with", "for" Arabic writes as one
// word with it. Where the article changes nothing ("the revolutionary
// approach", "our authorised partners") the phrase takes it too.
const BANNED_AR: readonly [RegExp, string][] = (
  [
    [
      "(?:ال)?(?:وكيل|وكلاء|وكلاؤ|وكلائ|موزع|شريك|شركاء|شركاؤ|شركائ|مركب|مثبت|بائع)(?:ون|ين)?(?:نا|ها|ه)? (?:ال)?معتمد(?:ة|ون|ين)?",
      'a tier ("authorised") that has not been confirmed',
    ],
    [
      "معتمد(?:ة|ون|ين)? من|شهادة اعتماد|حاصل(?:ة|ون|ين)? على شهادة",
      'a tier ("certified") that has not been confirmed',
    ],
    [
      "(?:ال)?شريك(?:نا)? (?:ال)?(?:بلاتيني|ذهبي|مميز)",
      "a partner tier that has not been confirmed",
    ],
    ["(?:ال)?حائز(?:ة)? على (?:جائزة|جوائز)", "an award with no source"],
    [
      "(?:سنوات|سنة|عام(?:ًا|ا)?|أعوام) (?:من )?(?:ال)?خبرة",
      "a track record in years; state the founding year, 2019, instead",
    ],
    ["موثوق(?: به| بها)? من قبل|(?:ي|ت)ثق بنا", '"trusted by", a claim with no source'],
    ["(?:رائد|رائدة|الرائد|الرائدة) في (?:ال)?(?:صناعة|سوق|مجال)", "a superlative"],
    ["(?:عالمي|عالمية) المستوى|من الطراز العالمي|الأفضل في فئت(?:ه|ها)", "a superlative"],
    ["(?:ال)?ثوري(?:ة|ا|ون|ين)?", '"revolutionary", which the tone of voice rules out'],
    ["أحدث ما توصل(?:ت)? إليه|أحدث التقنيات", "a superlative"],
    // "رقم واحد" is also "one number", which the About page promises: a
    // ranking only with a digit, a place, or a choice.
    [
      "رقم 1|رقم واحد (?:في|بين|على)|(?:ال)?(?:خيار|اختيار) رقم واحد|الأول(?:ى)? في (?:ال)?(?:إمارات|دبي|سوق|منطقة)",
      "a ranking with no source",
    ],
    ["لا مثيل (?:له|لها)|لا يضاهى|لا تضاهى|منقطع(?:ة)? النظير", "a superlative"],
  ] as const
).map(([phrase, reason]) => [
  new RegExp(
    `(?:^|[^\\p{L}\\p{M}])(?:و|ف)?(?:ب|ل|ك)?(?:${searchText(phrase)})(?=$|[^\\p{L}\\p{M}])`,
    "u",
  ),
  reason,
]);

/** The reason a piece of copy breaks the claims audit, or null when it does not. */
export function claimProblem(text: string): string | null {
  const folded = searchText(text);
  const hit =
    BANNED.find(([pattern]) => pattern.test(text)) ??
    BANNED_AR.find(([pattern]) => pattern.test(folded));
  return hit ? `This makes ${hit[1]}. See the claims audit before publishing it.` : null;
}

/** As a Sanity custom validator: true passes, a string is the error shown. */
export function claimsRule(value: unknown): true | string {
  return typeof value === "string" ? (claimProblem(value) ?? true) : true;
}
