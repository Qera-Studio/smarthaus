/**
 * Text as the blog's search compares it: lower case, and in Arabic without
 * what one writer types and another leaves out (2.1.0). The short vowels and
 * the tatweel go, the alef forms are one alef, ta marbuta is ha and alef
 * maqsura is ya, so "مكتبة" finds "مكتبه" and "إضاءة" finds "اضاءه". Arabic
 * digits are read as Western ones, which are the site's.
 */
export function searchText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[آأإٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660));
}
