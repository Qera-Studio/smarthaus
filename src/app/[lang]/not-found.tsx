import type { Metadata } from "next";
import { ui } from "../../content/ui";
import { requestLocale } from "../../lib/request-locale";
import { NotFoundWays } from "../../components/NotFoundWays";
import { ParticleText } from "../../components/ParticleText";

// No `robots` on purpose: Next already emits noindex for not-found, and a second
// declaration gave TWO robots tags.
export async function generateMetadata(): Promise<Metadata> {
  return { title: ui(await requestLocale()).notFoundTitle };
}

export default async function NotFound() {
  const locale = await requestLocale();
  return (
    <section data-not-found="page">
      {/* The <h1> is ParticleText's real text under its aria-hidden canvas. */}
      <div data-not-found="stage">
        <ParticleText text="404" label="404" as="h1" />
      </div>

      <NotFoundWays locale={locale} />
    </section>
  );
}
