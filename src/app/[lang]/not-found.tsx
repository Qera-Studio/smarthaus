import type { Metadata } from "next";
import { Button } from "../../components/Button";
import { ParticleText } from "../../components/ParticleText";

export const metadata: Metadata = {
  title: "Page not found",
  // No `robots` here on purpose. Next.js already emits
  // <meta name="robots" content="noindex"> for not-found, so declaring it again
  // produced TWO robots tags in the head — verified in the built output. One
  // directive, from the framework.
};

export default function NotFound() {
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

      <p data-not-found="body">Oops, looks like this page does not exist.</p>

      {/* The wrapper owns the spacing, not the button: see Button.tsx. */}
      <div data-not-found="cta">
        <Button href="/">Back to home</Button>
      </div>
    </section>
  );
}
