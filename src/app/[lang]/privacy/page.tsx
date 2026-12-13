import type { Metadata } from "next";
import { LegalDocumentPage } from "../../../components/LegalPage/LegalDocumentPage";
import { pageMetadata, seoInput } from "../../../lib/metadata";
import { getLegalDocument } from "../../../sanity/content";
import { requestLocale } from "../../../lib/request-locale";

// The wording is the "legal-privacy" document in Sanity, with its version and
// changelog there. An edit to it is a legal change: bump the version, add a
// changelog entry, and have Shivanshu confirm it before it is published. In
// effect since 1.0.0, on his confirmation of 2026-12-12, without counsel.
const PATH = "/privacy";

export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getLegalDocument("privacy");
  return pageMetadata(seoInput(PATH, seo, await requestLocale()));
}

export default async function PrivacyPolicy() {
  return <LegalDocumentPage name="privacy" path={PATH} />;
}
