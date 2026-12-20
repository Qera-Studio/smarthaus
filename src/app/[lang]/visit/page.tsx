import type { Metadata } from "next";

import { Process } from "../../../components/Process";
import { JsonLd, pageGraph } from "../../../components/Schema";
import { ui } from "../../../content/ui";
import { pageMetadata, seoInput } from "../../../lib/metadata";
import { requestLocale } from "../../../lib/request-locale";
import { getConsentCopy, getContactPage, getSettings, getVisitPage } from "../../../sanity/content";
import contact from "../contact/page.module.scss";
import { VisitForm } from "./VisitForm";

const PATH = "/visit";

export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getVisitPage();
  return pageMetadata(seoInput(PATH, seo, await requestLocale()));
}

/**
 * Where a site visit is asked for (checklist 40). Every "Book a site visit"
 * button leads here; /contact is for everything else. Its head is the contact
 * page's, so the two pages start alike. Under the form, what happens from the
 * visit on: the Process sheets (Shivanshu, 2026-12-20, from the homepage).
 */
export default async function SiteVisitPage() {
  const [page, { form }, { contact: details }, { form: consent }, locale] = await Promise.all([
    getVisitPage(),
    getContactPage(),
    getSettings(),
    getConsentCopy(),
    requestLocale(),
  ]);
  return (
    <>
      {page.seo.index ? (
        <JsonLd
          data={pageGraph(seoInput(PATH, page.seo, locale), page.updatedAt, {
            name: ui(locale).visit.service,
            description: page.standfirst,
          })}
        />
      ) : null}
      <div className={contact.page}>
        <header className={contact.header}>
          <h1 className={contact.title}>{page.title}</h1>
          <p className={contact.standfirst}>{page.standfirst}</p>
        </header>
        <VisitForm
          copy={page}
          contact={{ name: form.name, email: form.email, phone: form.phone }}
          privacy={consent.required}
          whatsapp={details.whatsapp}
        />
      </div>
      <Process />
    </>
  );
}
