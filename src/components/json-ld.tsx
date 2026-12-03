/**
 * JSON-LD block. The `<` escape keeps a string in page data from closing the
 * script element early (JSON.stringify alone is not HTML-safe).
 */
export function JsonLd({ data }: { data: unknown }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
