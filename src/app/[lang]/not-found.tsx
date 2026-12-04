import type { Metadata } from "next";
import { ui } from "../../content/ui";
import { requestLocale } from "../../lib/request-locale";
import { Button } from "../../components/Button";
import { ParticleText } from "../../components/ParticleText";

// No `robots` here on purpose. Next.js already emits
// <meta name="robots" content="noindex"> for not-found, so declaring it again
// produced TWO robots tags in the head — verified in the built output. One
// directive, from the framework.
export async function generateMetadata(): Promise<Metadata> {
  return { title: ui(await requestLocale()).notFoundTitle };
}

export default async function NotFound() {
  const t = ui(await requestLocale());
  return (
    <section data-not-found="page">
      {/*
        The <h1> lives inside ParticleText as real text — the canvas is
        decorative and aria-hidden, so the heading is the span underneath it.
        That keeps the document outline valid whether or not the effect runs.
      */}
      <div data-not-found="stage">
        <ParticleText text="404" label="404" as="h1" />
      </div>

      <p data-not-found="body">{t.notFoundBody}</p>

      {/* The wrapper owns the spacing, not the button: see Button.tsx. */}
      <div data-not-found="cta">
        <Button href="/">{t.backHome}</Button>
      </div>
    </section>
  );
}
