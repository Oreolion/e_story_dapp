import { test, expect, type Page } from "@playwright/test";

// Isolated compiled app only. Every provider and API response is synthetic.
test.use({ bypassCSP: true });
const user = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Synthetic Writer",
  username: "synthetic_writer",
  auth_provider: "google",
  is_onboarded: true,
  wallet_address: null,
  subscription_plan: "free",
};
const id = "33333333-3333-4333-8333-333333333333";
async function fixture(page: Page, baseURL: string) {
  const writes: { path: string; body: unknown }[] = [];
  let failSave = true;
  const origin = new URL(baseURL).origin;
  await page.context().route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (!url.pathname.startsWith("/api/")) return route.continue();
    if (req.method() !== "GET")
      writes.push({
        path: url.pathname,
        body: req.headers()["content-type"]?.includes("application/json")
          ? req.postDataJSON()
          : null,
      });
    if (url.pathname === "/api/user/profile")
      return route.fulfill({ json: { user } });
    if (url.pathname === "/api/auth/refresh")
      return route.fulfill({
        json: { access_token: "synthetic-record-token" },
      });
    if (url.pathname === "/api/ai/interview")
      return route.fulfill({
        status: 503,
        json: { code: "AI_PROVIDER_SETUP_REQUIRED" },
      });
    if (url.pathname === "/api/ai/enhance")
      return route.fulfill({
        json: { text: "An edited version of this fictional memory." },
      });
    if (url.pathname === "/api/ai/transcribe")
      return route.fulfill({
        status: 503,
        json: { error: "Synthetic transcription unavailable" },
      });
    if (url.pathname === "/api/stories" && req.method() === "POST") {
      if (failSave)
        return route.fulfill({
          status: 503,
          json: { error: "Synthetic save unavailable" },
        });
      return route.fulfill({ json: { story: { id } } });
    }
    if (url.pathname === `/api/stories/${id}`)
      return route.fulfill({
        json: {
          story: {
            id,
            title: "A fictional morning",
            content: "Original words about a fictional morning.",
            author_id: user.id,
            author: user,
            is_public: false,
            story_date: "2026-11-28",
            created_at: "2026-11-28T10:00:00Z",
            tags: [],
            has_audio: false,
            paywall_amount: 0,
            likes: 0,
          },
          comments: [],
        },
      });
    if (req.method() !== "GET")
      throw new Error(`Unexpected operation: ${url.pathname}`);
    return route.fulfill({
      json: { notifications: [], unreadCount: 0, stories: [], metadata: null },
    });
  });
  return {
    writes,
    allowSave: () => {
      failSave = false;
    },
  };
}
async function openStudio(page: Page) {
  await page.goto("/record");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Record Your Story",
  );
  await expect(
    page.getByRole("button", { name: "Start recording", exact: true }),
  ).toBeVisible();
}

test("draft recovery, reversible AI editing and explicit private-save retry preserve the author's text", async ({
  page,
  baseURL,
}) => {
  const state = await fixture(page, baseURL!);
  await openStudio(page);
  await page.getByLabel("Title", { exact: true }).fill("A fictional morning");
  await page
    .getByLabel("Story text", { exact: true })
    .fill("Original words about a fictional morning.");
  await page.getByLabel("Date of Memory").fill("2026-11-28");
  await expect(
    page.getByText("Draft kept in this tab", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByText(/previous text draft was restored/),
  ).toBeVisible();
  await expect(page.getByLabel("Story text", { exact: true })).toHaveValue(
    "Original words about a fictional morning.",
  );
  await expect(
    page.getByRole("switch", { name: "Publish story publicly" }),
  ).toHaveAttribute("aria-checked", "false");
  await page.getByRole("button", { name: "Enhance with AI" }).click();
  await expect(page.getByLabel("Story text", { exact: true })).toHaveValue(
    "An edited version of this fictional memory.",
  );
  await page.getByRole("button", { name: "Revert", exact: true }).click();
  await expect(page.getByLabel("Story text", { exact: true })).toHaveValue(
    "Original words about a fictional morning.",
  );
  const failed = page.waitForResponse(
    (r) => r.url().endsWith("/api/stories") && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Save Privately" }).click();
  expect((await failed).status()).toBe(503);
  await expect(
    page.getByRole("button", { name: "Save Privately" }),
  ).toBeEnabled();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
    "A fictional morning",
  );
  expect(state.writes.filter((w) => w.path === "/api/stories")).toHaveLength(1);
  state.allowSave();
  await page.getByRole("button", { name: "Save Privately" }).click();
  await expect(page).toHaveURL(new RegExp(`/story/${id}$`));
  const saves = state.writes.filter((w) => w.path === "/api/stories");
  expect(saves).toHaveLength(2);
  expect(saves[1].body).toMatchObject({
    title: "A fictional morning",
    content: "Original words about a fictional morning.",
    is_public: false,
    ipfs_hash: null,
    audio_url: null,
    story_date: "2026-11-28T00:00:00.000Z",
  });
  expect(
    state.writes.every((w) =>
      ["/api/auth/refresh", "/api/ai/enhance", "/api/stories"].includes(w.path),
    ),
  ).toBe(true);
});

test("guided dialogue is optional, preserves answers through AI failure and adds them once to the editor", async ({
  page,
  baseURL,
}) => {
  const state = await fixture(page, baseURL!);
  await openStudio(page);
  await page.getByRole("radio", { name: /Guided interview/ }).check();
  await expect(
    page.getByRole("button", { name: "Start recording", exact: true }),
  ).toBeHidden();
  await expect(
    page.getByRole("heading", { name: "A little help finding the words." }),
  ).toBeVisible();
  expect(
    state.writes.filter((w) => w.path === "/api/ai/interview"),
  ).toHaveLength(0);
  await page.getByLabel("Topic (optional)").fill("A journey home");
  await page
    .getByLabel("Your answer", { exact: true })
    .fill("My fictional journey began at a small station.");
  await page.getByRole("radio", { name: /Monologue/ }).check();
  await page.getByRole("radio", { name: /Guided interview/ }).check();
  await expect(page.getByLabel("Your answer", { exact: true })).toHaveValue(
    "My fictional journey began at a small station.",
  );
  await page.getByRole("button", { name: "Next AI question" }).click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "AI assistance is temporarily unavailable" }),
  ).toBeVisible();
  await expect(
    page.getByText("My fictional journey began at a small station.", {
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add answers to story" }).click();
  await expect(page.getByLabel("Story text", { exact: true })).toHaveValue(
    /My fictional journey began at a small station\./,
  );
  await expect(
    page.getByRole("button", { name: "Added to story below" }),
  ).toBeDisabled();
  expect(
    state.writes.filter((w) => w.path === "/api/ai/interview"),
  ).toHaveLength(1);
  expect(state.writes.filter((w) => w.path === "/api/stories")).toHaveLength(0);
});

test("microphone denial keeps writing usable; captured audio has a local preview even when transcription fails", async ({
  page,
  baseURL,
}) => {
  const state = await fixture(page, baseURL!);
  await page.addInitScript(() => {
    let attempts = 0;
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => {
          if (++attempts === 1)
            throw new DOMException("Synthetic denial", "NotAllowedError");
          return { getTracks: () => [{ stop() {} }] };
        },
      },
    });
    Object.defineProperty(window, "MediaRecorder", {
      configurable: true,
      value: class {
        state = "inactive";
        stream: unknown;
        onstop: (() => void) | null = null;
        ondataavailable: ((e: { data: Blob }) => void) | null = null;
        constructor(stream: unknown) {
          this.stream = stream;
        }
        start() {
          this.state = "recording";
        }
        stop() {
          this.state = "inactive";
          this.ondataavailable?.({
            data: new Blob(["synthetic audio"], { type: "audio/webm" }),
          });
          this.onstop?.();
        }
      },
    });
  });
  await openStudio(page);
  await page
    .getByRole("button", { name: "Start recording", exact: true })
    .click();
  await expect(
    page.locator(".studio-workspace").getByRole("alert"),
  ).toContainText("Microphone access is unavailable");
  await page
    .getByLabel("Title", { exact: true })
    .fill("A recorded fictional memory");
  await page
    .getByLabel("Story text", { exact: true })
    .fill("Typed words remain when transcription is unavailable.");
  await page
    .getByRole("button", { name: "Start recording", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Save Privately" }),
  ).toBeDisabled();
  await expect(
    page.getByRole("radio", { name: /Guided interview/ }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Stop recording", exact: true })
    .click();
  await expect(page.getByLabel("Play your recorded audio")).toBeVisible();
  await expect(page.getByLabel("Play your recorded audio")).toHaveAttribute(
    "preload",
    "none",
  );
  await expect(
    page.getByRole("link", { name: "Download audio" }),
  ).toHaveAttribute("href", /^blob:/);
  await expect(
    page.getByRole("button", { name: "Save Privately" }),
  ).toBeEnabled();
  await expect(page.getByLabel("Story text", { exact: true })).toHaveValue(
    "Typed words remain when transcription is unavailable.",
  );
  expect(
    state.writes.filter((w) => w.path === "/api/ai/transcribe"),
  ).toHaveLength(1);
  expect(
    state.writes.filter(
      (w) => w.path === "/api/audio/upload" || w.path === "/api/stories",
    ),
  ).toHaveLength(0);
});

test("studio layouts retain both capture modes without horizontal overflow on desktop and mobile", async ({
  page,
  baseURL,
}, testInfo) => {
  await fixture(page, baseURL!);
  await openStudio(page);
  await page
    .getByLabel("Title", { exact: true })
    .fill("A memory with a small beginning");
  await page
    .getByLabel("Story text", { exact: true })
    .fill(
      "This fictional memory is only used to review the eStories studio.\n\nA quiet kitchen. A familiar voice. A story worth keeping.",
    );
  for (const width of [1440, 390])
    for (const theme of ["light", "dark"]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate((value) => {
        document.documentElement.classList.toggle("dark", value === "dark");
        document.documentElement.classList.toggle("light", value === "light");
      }, theme);
      for (const mode of ["Monologue", "Guided interview"]) {
        await page.getByRole("radio", { name: new RegExp(mode) }).check();
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({
          path: testInfo.outputPath(
            `studio-${mode === "Monologue" ? "voice" : "dialogue"}-${width}-${theme}.png`,
          ),
          fullPage: true,
          animations: "disabled",
        });
      }
    }
});
