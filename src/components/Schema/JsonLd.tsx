/**
 * One JSON-LD block, as inner HTML since React would escape a text child. The
 * data is a build-time constant, never user input, and `<` is escaped so a
 * `</script>` inside a string cannot close the element.
 */
export function serializeJsonLd(data: object): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/**
 * A block's size as sent, in UTF-8 bytes, as SEO System §9's 4 KB counts it:
 * an Arabic letter takes two (row 237). encodeURIComponent, since jsdom has no
 * TextEncoder and the Studio's browser no Buffer.
 */
export function jsonLdBytes(data: object): number {
  return encodeURIComponent(serializeJsonLd(data)).replace(/%[0-9A-F]{2}/g, "-").length;
}

export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
