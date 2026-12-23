/**
 * @jest-environment node
 */

// The pages' head and structured data as the server renders them, no effects and no browser.
// e2e/metadata.spec.ts and e2e/consent-boot.spec.ts check the same in a real browser.
import { renderToStaticMarkup } from "react-dom/server";
import { lang } from "next/root-params";
import { FAQ_PAGE } from "../../../sanity/seed/faq-page";
import { renderMarkup } from "../../__tests__/helpers/server";
import { ui } from "../../content/ui";

// The real notFound, so a 404 is the error Next turns into the 404 page.
jest.mock("next/navigation", () => ({
  notFound: jest.requireActual("next/navigation").notFound,
  usePathname: () => "/",
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), prefetch: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

type Node = { "@type": string; url?: string; description?: string };
type Graph = Partial<Node> & { "@graph"?: Node[] };

/** Every JSON-LD block in a chunk of HTML, parsed. */
function jsonLd(html: string): Graph[] {
  return [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(
    (m) => JSON.parse(m[1]!) as Graph,
  );
}
const nodes = (html: string): Node[] =>
  jsonLd(html).flatMap((block): Node[] => block["@graph"] ?? [block as Node]);

describe("the homepage", () => {
  it("carries its own WebPage node at the bare host, and one h1", async () => {
    const { default: Home } = await import("../[lang]/page");
    const html = await renderMarkup(<Home />);
    const pages = nodes(html).filter((node) => node["@type"] === "WebPage");
    expect(pages).toEqual([expect.objectContaining({ url: "https://smarthaus.ae" })]);
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    // The hero has no poster: the h1 is the LCP element, and it is in the server HTML.
    expect(html).toMatch(/<h1[^>]*id="hero-title"/);
  });
});

// Checklist 40: every "Book a site visit" button lands here.
describe("the site-visit page", () => {
  const render = async () => {
    const { default: VisitPage } = await import("../[lang]/visit/page");
    return renderMarkup(<VisitPage />);
  };

  it("invites the visit, names itself in its schema, and says the visit is the service", async () => {
    const html = await render();
    expect(html).toMatch(/<h1[^>]*>Let us visit you<\/h1>/);
    const found = nodes(html) as (Node & Record<string, unknown>)[];
    const page = found.find((node) => node["@type"] === "WebPage")!;
    expect(page).toMatchObject({ url: "https://smarthaus.ae/visit", inLanguage: "en" });
    const service = found.find((node) => node["@type"] === "Service")!;
    expect(service).toMatchObject({ name: "Smart home site visit" });
    // No price, no offer and no rating: none of them is on the page.
    expect(Object.keys(service)).not.toEqual(
      expect.arrayContaining([expect.stringMatching(/offer|price|rating/i)]),
    );
    expect(JSON.stringify(found.find((node) => node["@type"] === "BreadcrumbList"))).toContain(
      "https://smarthaus.ae/visit",
    );
  });

  // Nobody is asked twice, and nobody is asked for more than the visit needs.
  // The phone and the email share a line that says one of them is enough.
  it("marks the one field that can be left, and neither the phone nor the email", async () => {
    const html = await render();
    expect(html).toContain(ui("en").visit.reachHint);
    const labels = [...html.matchAll(/<label for="(\w+)"[^>]*>(.*?)<\/label>/g)].map((m) => [
      m[1]!,
      /\(optional\)/.test(m[2]!),
    ]);
    expect(Object.fromEntries(labels)).toMatchObject({
      name: false,
      phone: false,
      community: false,
      email: false,
      organisation: true,
      unit: false,
      street: false,
    });
  });

  it("carries a form that posts as it stands, its days and its send included", async () => {
    const plain = [...(await render()).matchAll(/<noscript>(.*?)<\/noscript>/g)].map((m) => m[1]!);
    expect(plain.join()).toMatch(/<input id="date" type="date"[^>]*name="date"/);
    expect(plain.join()).toMatch(/<button[^>]*type="submit"[^>]*>.*Book my site visit/);
  });
});

describe("the contact page", () => {
  it("says whose page it is, and names itself in its schema", async () => {
    const { default: ContactPage } = await import("../[lang]/contact/page");
    const html = await renderMarkup(<ContactPage />);
    expect(html).toMatch(/<h1[^>]*>Contact our team in Dubai<\/h1>/);
    const page = nodes(html).find((node) => node["@type"] === "WebPage");
    expect(page).toMatchObject({ url: "https://smarthaus.ae/contact" });
    const crumbs = nodes(html).find((node) => node["@type"] === "BreadcrumbList");
    expect(crumbs).toBeDefined();
  });

  // Withheld until every answer was confirmed (2026-11-19); now every question
  // the page shows is in its FAQPage, and nothing else is. All five fit the
  // budget in English; in Arabic the first three do (row 237).
  it("carries its questions as one FAQPage, exactly as the page shows them", async () => {
    const { default: ContactPage } = await import("../[lang]/contact/page");
    const { CONTACT_PAGE } = await import("../../../sanity/seed/contact-page");
    const html = await renderMarkup(<ContactPage />);
    const faqs = jsonLd(html).filter((block) => block["@type"] === "FAQPage");
    expect(faqs).toHaveLength(1);
    const questions = (
      faqs[0] as unknown as {
        mainEntity: { name: string; acceptedAnswer: { text: string } }[];
      }
    ).mainEntity;
    expect(questions).toEqual(
      CONTACT_PAGE.faqs.map(({ question, answer }) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    );
  });

  it("answers that the visit is no obligation, and says nothing of its cost", async () => {
    const { default: ContactPage } = await import("../[lang]/contact/page");
    const html = await renderMarkup(<ContactPage />);
    expect(html).toContain("No. If you decide not to go ahead, you keep the report.");
    expect(html).not.toMatch(/\bfree\b|\bowe\b|paid visit|credited in full/i);
  });
});

// Shivanshu, 2026-12-21: the enquiry form no longer asks where the home is; the
// site visit, which cannot happen without it, still does.
describe("the community, in both languages", () => {
  const named = (html: string) =>
    [...html.matchAll(/<(?:input|select|textarea|label)\b[^>]*\b(?:name|id|for)="(\w+)"/g)].map(
      (m) => m[1]!,
    );

  afterEach(() => jest.mocked(lang).mockResolvedValue("en"));

  it.each(["en", "ar"])("is asked for on /visit and not on /contact, in %s", async (locale) => {
    jest.mocked(lang).mockResolvedValue(locale);
    const { default: ContactPage } = await import("../[lang]/contact/page");
    const { default: VisitPage } = await import("../[lang]/visit/page");
    const contact = await renderMarkup(<ContactPage />);
    expect(named(contact)).toContain("interest");
    expect(named(contact)).not.toContain("community");
    expect(contact).not.toMatch(/community|المنطقة السكنية/i);
    expect(named(await renderMarkup(<VisitPage />))).toContain("community");
  });
});

// Before the root layout's suite, whose module resets would give each page a
// React of its own, apart from renderMarkup's.
describe("a page with 'Show in search' off", () => {
  afterEach(async () => {
    const { getDoc } = await import("../../sanity/fetch");
    const { seedDoc } = jest.requireActual("../../../sanity/seed");
    jest.mocked(getDoc).mockImplementation(async (id, locale) => seedDoc(id, locale));
  });

  it.each([
    ["the homepage", "homePage", () => import("../[lang]/page")],
    ["/about", "aboutPage", () => import("../[lang]/about/page")],
    ["/blog", "blogPage", () => import("../[lang]/blog/page")],
    ["/contact", "contactPage", () => import("../[lang]/contact/page")],
    ["/visit", "visitPage", () => import("../[lang]/visit/page")],
    ["/packages", "pricingPage", () => import("../[lang]/packages/page")],
  ])("gives %s no structured data to be quoted from", async (_page, id, load) => {
    const { getDoc } = await import("../../sanity/fetch");
    const { seedDoc } = jest.requireActual("../../../sanity/seed");
    jest.mocked(getDoc).mockImplementation(async (wanted, locale) => {
      const doc = seedDoc(wanted, locale);
      return wanted === id ? { ...doc, seo: { ...doc.seo, index: false } } : doc;
    });
    const { default: Page } = await load();
    const html = await renderMarkup(<Page />);
    expect(jsonLd(html)).toEqual([]);
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
  });
});

describe("the root layout", () => {
  const env = process.env;
  afterEach(() => {
    process.env = env;
    jest.resetModules();
  });

  async function renderLayout(
    nodeEnv: "development" | "production",
    extra: Record<string, string> = {},
    lang = "en",
  ) {
    jest.resetModules();
    process.env = { ...env, NODE_ENV: nodeEnv, ...extra };
    // The renderer from the same fresh registry as the layout, or the two hold
    // different copies of React and every hook sees no dispatcher.
    const { renderToStaticMarkup: render } = await import("react-dom/server");
    const { resolve } = await import("../../__tests__/helpers/resolve");
    const { default: RootLayout } = await import("../[lang]/layout");
    return render(
      <>
        {await resolve(
          <RootLayout params={Promise.resolve({ lang })}>
            <p>page</p>
          </RootLayout>,
        )}
      </>,
    );
  }

  it("runs the consent boot script in <head>, before the body paints", async () => {
    const { CONSENT_BOOT_SCRIPT } = await import("../../lib/consent-boot");
    const html = await renderLayout("production");
    const head = html.slice(html.indexOf("<head>"), html.indexOf("</head>"));
    expect(head).toContain(CONSENT_BOOT_SCRIPT);
    expect(html.indexOf(CONSENT_BOOT_SCRIPT)).toBeLessThan(html.indexOf("<body"));
  });

  it("leaves it out of development, where the banner is forced open", async () => {
    const { CONSENT_BOOT_SCRIPT } = await import("../../lib/consent-boot");
    const html = await renderLayout("development");
    expect(html).not.toContain(CONSENT_BOOT_SCRIPT);
    expect(html).toContain('aria-label="Cookie preferences"');
  });

  it.each(["production", "development"] as const)(
    "runs the splash boot script in <head> in %s, before the body paints",
    async (nodeEnv) => {
      const { SPLASH_BOOT_SCRIPT } = await import("../../lib/splash-boot");
      const html = await renderLayout(nodeEnv);
      const head = html.slice(html.indexOf("<head>"), html.indexOf("</head>"));
      expect(head).toContain(SPLASH_BOOT_SCRIPT);
    },
  );

  it("draws the logo's paths once, for every <use> of them in the nav and the footer", async () => {
    const html = await renderLayout("production");
    expect(html.match(/id="smarthaus-lockup"/g)).toHaveLength(1);
    // The nav's four lockups and the footer's two.
    expect(html.match(/<use href="#smarthaus-lockup">/g)).toHaveLength(6);
  });

  it("renders the splash as the first thing in <body>, hidden until the boot script shows it", async () => {
    const html = await renderLayout("production");
    const body = html.slice(html.indexOf("<body"));
    expect(body).toMatch(/^<body[^>]*><div id="splash"[^>]*aria-hidden="true"/);
    // The script string lives in <head> only; the splash renders none of its own.
    expect(body.slice(0, body.indexOf("Skip to main content"))).not.toContain("<script");
  });

  it("is built once for each language, English and Arabic, and for no other", async () => {
    const { generateStaticParams } = await import("../[lang]/layout");
    expect(generateStaticParams()).toEqual([{ lang: "en" }, { lang: "ar" }]);
  });

  // The rewrite leaves /api/ alone, so /api/about reaches [lang]/about as "api".
  it("answers any other language with a 404, its metadata as well as its page", async () => {
    const { default: RootLayout, generateMetadata } = await import("../[lang]/layout");
    const props = { params: Promise.resolve({ lang: "api" }), children: null };
    const notFound = { digest: "NEXT_HTTP_ERROR_FALLBACK;404" };
    await expect(RootLayout(props)).rejects.toMatchObject(notFound);
    await expect(generateMetadata(props)).rejects.toMatchObject(notFound);
  });

  it("hands the chat box the on-duty name in the page's language, and none while it is off", async () => {
    jest.doMock("../../components/ChatBox", () => ({
      ChatBox: ({ alias }: { alias?: string }) => <i data-alias={alias ?? "none"} />,
    }));
    const chat = {
      WHATSAPP_TOKEN: "token",
      WHATSAPP_PHONE_NUMBER_ID: "1",
      WHATSAPP_APP_SECRET: "secret",
      CHAT_STAFF_NUMBER: "971500000000",
      CHAT_ALIAS: "Sara",
      CHAT_ALIAS_AR: "سارة",
      DEPLOY_ENV: "",
    };
    expect(await renderLayout("production", chat, "ar")).toContain('data-alias="سارة"');
    expect(await renderLayout("production", chat, "en")).toContain('data-alias="Sara"');
    expect(await renderLayout("production")).toContain('data-alias="none"');
    jest.dontMock("../../components/ChatBox");
  });

  it("mounts the Studio's click-to-edit overlay in draft mode, and never for a visitor", async () => {
    jest.doMock("next-sanity/visual-editing", () => ({
      VisualEditing: () => <i data-visual-editing />,
    }));
    jest.doMock("../../sanity/draft", () => ({ inDraftMode: async () => false }));
    expect(await renderLayout("production")).not.toContain("data-visual-editing");
    jest.doMock("../../sanity/draft", () => ({ inDraftMode: async () => true }));
    expect(await renderLayout("production")).toContain("data-visual-editing");
    // A doMock outlives the module reset: put both back for the tests after.
    jest.dontMock("../../sanity/draft");
    jest.doMock("next-sanity/visual-editing", () => ({ VisualEditing: () => null }));
  });

  it("preloads the faces each language's first screen is drawn with through React, and no other", async () => {
    // React's preload() writes each once, first in <head>; a <link rel="preload">
    // rendered as well was written twice (e2e/headers.spec.ts reads the HTML).
    // The helper renders outside React's request, where preload() does nothing,
    // so its calls are read here.
    const preload = jest.fn();
    jest.doMock("react-dom", () => ({ ...jest.requireActual("react-dom"), preload }));
    const font = { as: "font", type: "font/woff2", crossOrigin: "" };
    try {
      const en = await renderLayout("production", {}, "en");
      expect(preload.mock.calls).toEqual([["/fonts/manrope-latin.8bd97e6b.woff2", font]]);
      preload.mockClear();
      // Readex Pro, found only through the stylesheet, swapped in late and moved /ar's text.
      const ar = await renderLayout("production", {}, "ar");
      expect(preload.mock.calls).toEqual([
        ["/fonts/readex-pro-arabic.1a432d26.woff2", font],
        ["/fonts/readex-pro-latin.87022255.woff2", font],
      ]);
      for (const html of [en, ar]) expect(html).not.toContain('as="font"');
    } finally {
      jest.dontMock("react-dom");
    }
  });

  it("looks up each analytics host early only on a build with its id, and never connects", async () => {
    const hints = (html: string) =>
      html.match(/<link rel="(?:dns-prefetch|preconnect)"[^>]*>/g) ?? [];
    // CI's and Lighthouse's builds: no id, so no hint at all.
    expect(hints(await renderLayout("production"))).toEqual([]);
    const withIds = await renderLayout("production", {
      NEXT_PUBLIC_CLARITY_ID: "abc123",
      NEXT_PUBLIC_GA_ID: "G-TEST",
    });
    expect(hints(withIds)).toEqual([
      '<link rel="dns-prefetch" href="https://www.clarity.ms"/>',
      '<link rel="dns-prefetch" href="https://scripts.clarity.ms"/>',
      '<link rel="dns-prefetch" href="https://www.googletagmanager.com"/>',
    ]);
    expect(hints(await renderLayout("production", { NEXT_PUBLIC_GA_ID: "G-TEST" }))).toEqual([
      '<link rel="dns-prefetch" href="https://www.googletagmanager.com"/>',
    ]);
  });

  it("puts the cookie banner in the server HTML, where the boot script can gate it", async () => {
    const html = await renderLayout("production");
    expect(html).toContain('aria-label="Cookie preferences"');
  });

  it("describes the business in the page's language", async () => {
    const { BUSINESS_DESCRIPTION } = await import("../../components/Schema/schema");
    const business = (html: string) => nodes(html).find((n) => n["@type"] === "LocalBusiness")!;
    expect(business(await renderLayout("production", {}, "ar")).description).toBe(
      BUSINESS_DESCRIPTION.ar,
    );
    expect(business(await renderLayout("production")).description).toBe(BUSINESS_DESCRIPTION.en);
  });

  it("describes the business once, after the page, keeping the skip link first", async () => {
    const html = await renderLayout("production");
    const business = nodes(html).filter((node) => node["@type"] === "LocalBusiness");
    expect(business).toHaveLength(1);
    const body = html.slice(html.indexOf("<body"));
    expect(body.indexOf("Skip to main content")).toBeLessThan(body.indexOf("application/ld+json"));
  });
});

describe("FaqSchema", () => {
  it("renders the FAQPage through the shared, escaped JSON-LD block", async () => {
    const { FaqSchema } = await import("../../components/Faq/FaqSchema");
    const html = renderToStaticMarkup(<FaqSchema categories={FAQ_PAGE.categories} locale="en" />);
    const [schema] = jsonLd(html) as { "@type": string; mainEntity: unknown[] }[];
    expect(schema!["@type"]).toBe("FAQPage");
    expect(schema!.mainEntity.length).toBeGreaterThan(0);
    // No raw "<" can reach the script body.
    expect(html.replace(/^<script[^>]*>|<\/script>$/g, "")).not.toContain("<");
  });

  it("carries the questions in order up to the budget's bytes, and none after the first that would not fit", async () => {
    const { FaqSchema } = await import("../../components/Faq/FaqSchema");
    const { FAQ_DATA_BUDGET, faqDataSize } = await import("../../lib/faq-data");
    // All forty are about 11.5 KB.
    const all = FAQ_PAGE.categories.flatMap((category) => category.entries);
    const [schema] = jsonLd(
      renderToStaticMarkup(<FaqSchema categories={FAQ_PAGE.categories} locale="en" />),
    ) as {
      mainEntity: { name: string }[];
    }[];
    const names = schema!.mainEntity.map((question) => question.name);
    expect(names).toEqual(all.slice(0, names.length).map((entry) => entry.question));
    expect(faqDataSize(all.slice(0, names.length))).toBeLessThanOrEqual(FAQ_DATA_BUDGET.en);
    expect(faqDataSize(all.slice(0, names.length + 1))).toBeGreaterThan(FAQ_DATA_BUDGET.en);
  });

  it("never carries a question still pending, whose figures are unconfirmed", async () => {
    const { FaqSchema } = await import("../../components/Faq/FaqSchema");
    const entry = (id: string, pending?: string) => ({
      id,
      question: `${id}?`,
      answer: ["A."],
      ...(pending ? { pending } : {}),
    });
    const html = renderToStaticMarkup(
      <FaqSchema
        locale="en"
        categories={[
          { id: "c", title: "C", entries: [entry("kept"), entry("held", "unconfirmed")] },
        ]}
      />,
    );
    const [schema] = jsonLd(html) as { mainEntity: { name: string }[] }[];
    expect(schema!.mainEntity.map((q) => q.name)).toEqual(["kept?"]);
  });

  it("renders no block at all when not one question fits", async () => {
    const { FaqSchema } = await import("../../components/Faq/FaqSchema");
    const { FAQ_DATA_BUDGET } = await import("../../lib/faq-data");
    const long = { id: "long", question: "Q?", answer: ["x".repeat(FAQ_DATA_BUDGET.en)] };
    expect(
      renderToStaticMarkup(
        <FaqSchema categories={[{ id: "c", title: "C", entries: [long] }]} locale="en" />,
      ),
    ).toBe("");
  });
});
