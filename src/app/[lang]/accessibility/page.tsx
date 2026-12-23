import type { Metadata } from "next";
import { LegalDocumentPage } from "../../../components/LegalPage/LegalDocumentPage";
import { pageMetadata, seoInput } from "../../../lib/metadata";
import { getLegalDocument } from "../../../sanity/content";
import { requestLocale } from "../../../lib/request-locale";

// The wording is the "legal-accessibility" document in Sanity, with its version and
// changelog there. An edit to it is a legal change: bump the version, add a
// changelog entry, and have Shivanshu confirm it before it is published. In
// effect on his confirmation of 2026-12-19.
const PATH = "/accessibility";

export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getLegalDocument("accessibility");
  return pageMetadata(seoInput(PATH, seo, await requestLocale()));
}

export default async function AccessibilityStatement() {
  return <LegalDocumentPage name="accessibility" path={PATH} />;
}
