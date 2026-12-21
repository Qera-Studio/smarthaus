/**
 * One JSON-LD block, as inner HTML since React would escape a text child. The
 * data is a build-time constant, never user input, and `<` is escaped so a
 * `</script>` inside a string cannot close the element.
 */
export function serializeJsonLd(data: object): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
