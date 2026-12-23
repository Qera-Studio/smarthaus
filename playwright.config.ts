import { defineConfig, devices } from "@playwright/test";
import { MAIL_SINK } from "./e2e/mail-sink";

// Not 3000: another project's server there would be tested instead of this one.
const PORT = Number(process.env["PLAYWRIGHT_PORT"] ?? 3210);

// 127.0.0.1, not localhost: WebKit upgrades http://localhost to https, the page
// never hydrates, and every client test silently checks a dead page.
const BASE_URL = `http://127.0.0.1:${PORT}`;

const CI = Boolean(process.env["CI"]);

// Specs for the two extra projects carry a tag in their title. The device
// projects skip them; the extra projects run nothing else.
const EXTRA_TAGS = /@forced-colors|@zoom|@delivery|@live/;

// Every form test's email goes to the sink instead of Resend
// (src/app/[lang]/contact/actions.ts), except with E2E_REAL_MAIL=1, for the
// delivery project below.
const REAL_MAIL = process.env.E2E_REAL_MAIL === "1";
const SINK_ENV = REAL_MAIL ? "" : `E2E_MAIL_SINK=${MAIL_SINK} `;

// Fake chat settings: e2e/chat.spec.ts fakes the box's server in the browser,
// so nothing reaches Meta, and without KV the store is in memory.
const CHAT_ENV = [
  "WHATSAPP_TOKEN=e2e",
  "WHATSAPP_PHONE_NUMBER_ID=e2e",
  "WHATSAPP_APP_SECRET=e2e",
  "WHATSAPP_VERIFY_TOKEN=e2e",
  "CHAT_STAFF_NUMBER=971500000001",
  "CHAT_ALIAS=Sara",
  "CHAT_ALIAS_AR=سارة",
].join(" ");

// Production keeps the chat off (docs/runbooks/chat-box.md): E2E_CHAT=off
// builds the same for the chat-off projects below.
const CHAT_OFF = process.env.E2E_CHAT === "off";

const config = defineConfig({
  testDir: "./e2e",
  // macOS Finder's duplicates ("home.spec 2.ts", "e2e 2/"), which would run twice.
  testIgnore: / \d+[./]/,
  fullyParallel: true,
  forbidOnly: CI,
  // Retries only show whether a failure reproduces: a flaky pass is a failure.
  retries: CI ? 2 : 0,
  failOnFlakyTests: CI,
  // At the default count WebKit timed out under load locally; CI's smaller
  // runner timed out at three.
  workers: CI ? 2 : 3,
  reporter: CI
    ? [
        ["list"],
        ["github"],
        ["html", { open: "never" }],
        ["json", { outputFile: "test-results/results.json" }],
      ]
    : [["list"], ["html", { open: "never" }]],
  expect: { timeout: 7_000 },
  use: {
    baseURL: BASE_URL,
    // The first failed attempt, since a flake's retry passes. No screencast: it
    // loaded CI's GPU-less WebKit runner until the 404's touch test failed.
    trace: { mode: "retain-on-first-failure", screenshots: false },
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "Desktop Chrome",
      use: { ...devices["Desktop Chrome"] },
      grepInvert: EXTRA_TAGS,
    },
    // The base iPhone (402 CSS px, WebKit) and the narrow Android width (360 CSS
    // px, Chromium). Renaming a project renames its required CI check: change
    // the "protect latest and main" ruleset in the same sitting.
    {
      name: "iPhone 17",
      use: { ...devices["iPhone 17"] },
      grepInvert: EXTRA_TAGS,
    },
    {
      name: "Galaxy S24",
      use: { ...devices["Galaxy S24"] },
      grepInvert: EXTRA_TAGS,
    },
    // Windows High Contrast and its successors. Launch-gate Security item and
    // Accessibility §4: nothing may disappear when the OS takes over colour.
    {
      name: "forced-colors",
      use: { ...devices["Desktop Chrome"], forcedColors: "active" },
      grep: /@forced-colors/,
    },
    // One real email through Resend per run, only with E2E_REAL_MAIL=1 (the CI
    // delivery job): in sink mode this test would rightly fail.
    ...(REAL_MAIL
      ? [
          {
            name: "delivery",
            use: { ...devices["Desktop Chrome"] },
            grep: /@delivery/,
          },
        ]
      : []),
    // The footer under the banner with the WhatsApp square, on a chat-off build only.
    ...(CHAT_OFF
      ? ["Desktop Chrome", "Galaxy S24"].map((device) => ({
          name: `chat-off ${device}`,
          use: { ...devices[device] },
          testMatch: /footer-banner\.spec\.ts/,
        }))
      : []),
    // 200% browser zoom on a 1440px laptop: a 720 CSS px layout viewport at
    // twice the pixel density. Architecture spec §8.3.
    {
      name: "zoom-200",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 720, height: 900 },
        deviceScaleFactor: 2,
      },
      grep: /@zoom/,
    },
  ],
  webServer: {
    // PLAYWRIGHT drops HSTS and upgrade-insecure-requests (next.config.ts).
    // The ci dataset, since the suite pins wording that editors change in production.
    command: `rm -rf ${MAIL_SINK} && export NEXT_PUBLIC_SANITY_DATASET=ci ${CHAT_OFF ? "" : CHAT_ENV} && PLAYWRIGHT=1 pnpm build && PLAYWRIGHT=1 ${SINK_ENV}pnpm start --port ${PORT}`,
    port: PORT,
    reuseExistingServer: false,
    // A cold `next build` takes well over Playwright's 60s default.
    timeout: 240_000,
  },
});

// The live site, read only (e2e/live.spec.ts, .github/workflows/production-check.yml).
// With E2E_LIVE set to its address, the live projects are the only ones, so no
// form test can reach it, and nothing is built or served here.
const LIVE = process.env.E2E_LIVE;

export default LIVE
  ? defineConfig({
      ...config,
      use: { ...config.use, baseURL: LIVE },
      projects: ["Desktop Chrome", "iPhone 17"].map((device) => ({
        name: `live ${device}`,
        use: { ...devices[device] },
        grep: /@live/,
      })),
      webServer: undefined,
    })
  : config;
