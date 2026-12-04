import { getLegalDocument, getSettings, type LegalName } from "../../sanity/content";
import { JsonLd, pageGraph } from "../Schema";
import { formatDate } from "../../lib/date";
import { seoInput } from "../../lib/metadata";
import { LegalBody } from "./LegalBody";
import { LegalPage, LegalSectionBlock } from "./LegalPage";
import { requestLocale } from "../../lib/request-locale";

// Kept as this module's export: the legal pages' tests read it from here.
export { formatDate };

/**
 * One legal document from Sanity, in the legal shell: header, contents rail,
 * sections. The privacy policy, the terms and the accessibility statement are
 * all this, with their own wording.
 */
export async function LegalDocumentPage({ name, path }: { name: LegalName; path: string }) {
  const [doc, { contact }, locale] = await Promise.all([
    getLegalDocument(name),
    getSettings(),
    requestLocale(),
  ]);
  const date = doc.updated ? formatDate(doc.updated, locale) : "";
  const seo = seoInput(path, doc.seo, locale);
  return (
    <>
      {seo.index ? <JsonLd data={pageGraph(seo, doc.updatedAt)} /> : null}
      <LegalPage
        title={doc.title}
        standfirst={doc.standfirst}
        lastUpdated={date ? `${doc.updatedLabel} ${date}` : doc.updatedLabel}
        version={doc.version}
        sections={doc.sections}
      >
        {doc.intro ? (
          <LegalBody blocks={doc.intro} contact={contact} date={date} locale={locale} />
        ) : null}
        {doc.sections.map((section) => (
          <LegalSectionBlock key={section.id} section={section}>
            <LegalBody blocks={section.body} contact={contact} date={date} locale={locale} />
          </LegalSectionBlock>
        ))}
      </LegalPage>
    </>
  );
}
