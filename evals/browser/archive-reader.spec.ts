import { test, expect, type Page } from "@playwright/test";

// Compiled application, synthetic API boundaries, no production accounts or providers.
// Production CSP remains covered by the separate public-journey suite.
test.use({ bypassCSP: true });
const userId = "11111111-1111-4111-8111-111111111111";
const storyId = "33333333-3333-4333-8333-333333333333";
const secondId = "44444444-4444-4444-8444-444444444444";
const collectionId = "55555555-5555-4555-8555-555555555555";
const user = {
  id: userId,
  name: "Synthetic Writer",
  username: "synthetic_writer",
  email: "writer@example.com",
  auth_provider: "google",
  is_onboarded: true,
  wallet_address: null,
  avatar: null,
  subscription_plan: "free",
};
const entry = {
  id: storyId,
  numeric_id: 1,
  author_id: userId,
  title: "The things my father fixed",
  content:
    "He kept a drawer of things that might be useful one day. A brass hinge. Half a spool of blue thread. A key to a door we no longer had.\n\nOn Sundays, we would sit at the kitchen table and make something work again. I thought we were fixing things. Now I think he was teaching me to pay attention.\n\nThis is a fictional story, used only to review the eStories interface.",
  story_date: "2020-05-04",
  created_at: "2026-11-27T10:00:00Z",
  is_public: false,
  likes: 0,
  shares: 0,
  view_count: 4,
  has_audio: true,
  audio_url: "/synthetic-recording.webm",
  mood: "reflective",
  tags: ["family", "everyday", "history"],
  paywall_amount: 0,
  author: {
    id: userId,
    name: user.name,
    username: user.username,
    avatar: null,
    followers_count: 0,
  },
  parentStory: { id: secondId, title: "A Sunday worth remembering" },
};
const book = {
  id: "66666666-6666-4666-8666-666666666666",
  title: "Small things, kept",
  description: "Two memories, one chapter.",
  story_ids: [storyId, secondId],
  created_at: entry.created_at,
  likes: 0,
  views: 0,
};

async function fixture(
  page: Page,
  baseURL: string,
  options: { author?: boolean; premium?: boolean; paid?: boolean } = {},
) {
  const origin = new URL(baseURL).origin;
  const own = options.author !== false;
  let liked = false;
  let following = false;
  let unavailable = false;
  let collections: {
    id: string;
    title: string;
    description: string;
    story_count: number;
    is_public: boolean;
    updated_at: string;
  }[] = [];
  const comments: {
    id: string;
    content: string;
    created_at: string;
    author: typeof user;
  }[] = [];
  const writes: string[] = [];
  const current = {
    ...entry,
    author_id: own ? userId : secondId,
    author: { ...entry.author, id: own ? userId : secondId },
    is_public: !own,
    paywall_amount: options.premium ? 5 : 0,
    teaser: "An allowed premium excerpt.",
    content: options.premium ? "PREMIUM BODY MUST NOT RENDER" : entry.content,
  };
  await page.context().route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (
      ["synthetic.invalid", "placeholder.supabase.co"].includes(url.hostname) &&
      url.pathname.startsWith("/rest/v1/")
    ) {
      if (!["GET", "HEAD"].includes(req.method())) return route.abort();
      return route.fulfill({
        json: url.pathname.endsWith("/books")
          ? [book]
          : url.pathname.endsWith("/stories")
            ? [entry]
            : [],
        headers: { "content-range": "0-0/1" },
      });
    }
    if (url.origin !== origin) return route.abort();
    if (!url.pathname.startsWith("/api/"))
      return url.pathname === "/synthetic-recording.webm"
        ? route.fulfill({ body: "", contentType: "audio/webm" })
        : route.continue();
    if (url.pathname === "/api/user/profile")
      return route.fulfill({
        json: {
          user: {
            ...user,
            subscription_plan: options.paid ? "storyteller" : "free",
            subscription_expires_at: options.paid
              ? "2099-01-01T00:00:00Z"
              : null,
          },
        },
      });
    if (url.pathname === "/api/auth/refresh")
      return route.fulfill({
        json: { access_token: "synthetic-post-auth-token" },
      });
    if (url.pathname === "/api/stories")
      return route.fulfill({
        json: {
          stories: [
            entry,
            {
              ...entry,
              id: secondId,
              title: "A Sunday worth remembering",
              story_date: "2020-04-12",
              has_audio: false,
            },
          ],
        },
      });
    if (url.pathname === `/api/stories/${storyId}`)
      return unavailable
        ? route.fulfill({ status: 503, json: { error: "Unavailable" } })
        : route.fulfill({
            json: { story: { ...current, likes: liked ? 1 : 0 }, comments },
          });
    if (
      url.pathname === "/api/stories/collections" &&
      req.method() === "POST"
    ) {
      writes.push(url.pathname);
      if (!options.paid)
        return route.fulfill({
          status: 403,
          json: {
            error: "Story collections require a Storyteller or Creator plan.",
            code: "PLAN_REQUIRED",
            required_plan: "storyteller",
          },
        });
      expect(req.postDataJSON()).toEqual({
        title: "Family Sundays",
        description: "Our little rituals",
      });
      const col = {
        id: collectionId,
        title: "Family Sundays",
        description: "Our little rituals",
        story_count: 0,
        is_public: false,
        updated_at: entry.created_at,
      };
      collections = [col];
      return route.fulfill({ json: { success: true, collection: col } });
    }
    if (
      url.pathname === `/api/stories/collections/${collectionId}` &&
      req.method() === "DELETE"
    ) {
      writes.push(url.pathname);
      collections = [];
      return route.fulfill({ json: { success: true } });
    }
    if (url.pathname === "/api/social/like" && req.method() === "POST") {
      expect(req.postDataJSON()).toEqual({ storyId });
      writes.push(url.pathname);
      liked = !liked;
      return route.fulfill({
        json: {
          success: true,
          data: { isLiked: liked, totalLikes: liked ? 1 : 0 },
        },
      });
    }
    if (url.pathname === "/api/social/follow" && req.method() === "POST") {
      expect(req.postDataJSON()).toEqual({ followed_id: secondId });
      writes.push(url.pathname);
      following = !following;
      return route.fulfill({
        json: { isFollowing: following, followers_count: following ? 1 : 0 },
      });
    }
    if (url.pathname === "/api/social/comment" && req.method() === "POST") {
      expect(req.postDataJSON()).toEqual({
        story_id: storyId,
        content: "A synthetic reply",
      });
      writes.push(url.pathname);
      const comment = {
        id: "synthetic-comment",
        content: "A synthetic reply",
        created_at: entry.created_at,
        author: user,
      };
      comments.unshift(comment);
      return route.fulfill({ json: { success: true, data: comment } });
    }
    if (req.method() !== "GET") {
      writes.push(`UNEXPECTED ${req.method()} ${url.pathname}`);
      return route.abort();
    }
    if (url.pathname === "/api/stories/collections")
      return route.fulfill({ json: { collections } });
    if (url.pathname === "/api/social/like/status")
      return route.fulfill({ json: { liked: { [storyId]: liked } } });
    if (url.pathname === "/api/social/follow")
      return route.fulfill({ json: { following: { [secondId]: following } } });
    return route.fulfill({
      json: {
        metadata: null,
        stories: [],
        collections: [],
        notifications: [],
        unreadCount: 0,
        habits: [],
      },
    });
  });
  return {
    writes,
    fail: (value: boolean) => {
      unavailable = value;
    },
  };
}

test("Archive retains every section, keyboard reader navigation, search and compile selection", async ({
  page,
  baseURL,
}) => {
  const state = await fixture(page, baseURL!);
  await page.goto("/library");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Your Archive",
  );
  for (const name of [
    "All",
    "Stories",
    "Collections",
    "Books",
    "Key Moments",
    "Themes",
    "Life Areas",
  ])
    await expect(page.getByRole("tab", { name, exact: true })).toBeVisible();
  const card = page.getByRole("article", { name: entry.title });
  await expect(card.getByText("Private", { exact: true })).toBeVisible();
  const month = page.getByRole("button", { name: "May 2020, 1 entries" });
  await month.click();
  await expect(card).toBeHidden();
  await month.click();
  await expect(card).toBeVisible();
  await page
    .getByRole("searchbox", { name: "Search your archive" })
    .fill("no matching memory");
  await expect(
    page.getByRole("heading", { name: "No stories found" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear archive search" }).click();
  await page
    .getByRole("button", { name: "Compile Book", exact: true })
    .first()
    .click();
  const select = card.getByRole("button", { name: "Select for book" });
  await select.focus();
  await page.keyboard.press("Space");
  await expect(
    card.getByRole("button", { name: "Selected for book" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: "Create Book (1)", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("article", { name: "A Sunday worth remembering" })
    .getByRole("button", { name: "Select for book" })
    .click();
  await page
    .getByRole("button", { name: "Create Book (2)", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await card.getByRole("link", { name: entry.title, exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/story/${storyId}$`));
  expect(state.writes).toEqual([]);
});

test("Archive collections keep create, navigate and delete controls separate; books retain routes", async ({
  page,
  baseURL,
}) => {
  const state = await fixture(page, baseURL!, { paid: true });
  await page.goto("/library");
  await page.getByRole("tab", { name: "Books", exact: true }).click();
  await expect(
    page.getByRole("link", { name: book.title, exact: true }),
  ).toHaveAttribute("href", `/books/${book.id}`);
  await page.getByRole("tab", { name: "Collections", exact: true }).click();
  await page
    .getByRole("button", { name: "New Collection", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Family Sundays");
  await dialog.getByLabel("Description").fill("Our little rituals");
  await dialog
    .getByRole("button", { name: "Create Collection", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: "Family Sundays" }),
  ).toHaveAttribute("href", `/library/collections/${collectionId}`);
  await page
    .getByRole("button", { name: "Delete collection: Family Sundays" })
    .click();
  await page
    .getByRole("button", { name: "Keep Collection", exact: true })
    .click();
  expect(state.writes).toEqual(["/api/stories/collections"]);
  await page
    .getByRole("button", { name: "Delete collection: Family Sundays" })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete Collection", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "No Collections Yet" }),
  ).toBeVisible();
  expect(state.writes).toEqual([
    "/api/stories/collections",
    `/api/stories/collections/${collectionId}`,
  ]);
});

test("Archive preserves a draft collection when its existing plan gate denies creation", async ({
  page,
  baseURL,
}) => {
  const state = await fixture(page, baseURL!);
  await page.goto("/library");
  await page.getByRole("tab", { name: "Collections", exact: true }).click();
  await page
    .getByRole("button", { name: "New Collection", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Family Sundays");
  await dialog
    .getByRole("button", { name: "Create Collection", exact: true })
    .click();
  await expect(
    page.getByText("Story collections require a Storyteller or Creator plan.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(dialog.getByLabel("Title")).toHaveValue("Family Sundays");
  await expect(
    page.getByRole("link", { name: "Family Sundays", exact: true }),
  ).toHaveCount(0);
  expect(state.writes).toEqual(["/api/stories/collections"]);
});

test("reader preserves author actions, audio privacy, text sizes, likes and comments", async ({
  page,
  baseURL,
}) => {
  const state = await fixture(page, baseURL!);
  await page.goto(`/story/${storyId}`);
  await expect(
    page.getByRole("heading", { level: 1, name: entry.title }),
  ).toBeVisible();
  await expect(page.getByText("Private story", { exact: true })).toBeVisible();
  const prose = page.getByRole("article", { name: "Story text" });
  await expect(prose).toHaveText(entry.content);
  const normal = await prose.evaluate((el) =>
    parseFloat(getComputedStyle(el).fontSize),
  );
  await page.getByRole("button", { name: "Larger text", exact: true }).click();
  expect(
    await prose.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
  ).toBeGreaterThan(normal);
  await expect(
    page.getByRole("button", { name: "Larger text", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("audio")).toHaveAttribute("preload", "none");
  await expect(page.locator("audio")).toHaveAttribute("src", entry.audio_url);
  await expect(
    page.getByRole("link", { name: /Continues from:/ }),
  ).toHaveAttribute("href", `/story/${secondId}`);
  await page.getByRole("button", { name: "Like", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Liked", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("textbox", { name: "Comment on this story" })
    .fill("A synthetic reply");
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(
    page.getByText("A synthetic reply", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Edit Story", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/record\\?id=${storyId}$`));
  await page.goto(`/story/${storyId}`);
  await page
    .getByRole("button", { name: "Continue Story", exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp(`/record\\?parentId=${storyId}$`));
  expect(state.writes).toEqual(["/api/social/like", "/api/social/comment"]);
});

test("reader hides author controls and private audio from other readers and preserves following", async ({
  page,
  baseURL,
}) => {
  const state = await fixture(page, baseURL!, { author: false });
  await page.goto(`/story/${storyId}`);
  await expect(page.getByRole("article", { name: "Story text" })).toBeVisible();
  await expect(page.locator("audio")).toHaveCount(0);
  await expect(
    page.getByText(
      "This story was voice-recorded. Audio is private to the author.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Edit Story", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Continue Story", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Follow", exact: true }).click();
  await expect.poll(() => state.writes).toEqual(["/api/social/follow"]);
  await expect(
    page.getByRole("button", { name: "Following", exact: true }),
  ).toBeEnabled();
  await expect(
    page.getByRole("button", { name: "Following", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(state.writes).toEqual(["/api/social/follow"]);
});

test("reader keeps premium content out of its DOM and retries a temporary failure", async ({
  page,
  baseURL,
}) => {
  const state = await fixture(page, baseURL!, { author: false, premium: true });
  state.fail(true);
  await page.goto(`/story/${storyId}`);
  await expect(
    page.getByRole("heading", { name: "Story temporarily unavailable" }),
  ).toBeVisible({ timeout: 30000 });
  state.fail(false);
  await page.getByRole("button", { name: "Retry story" }).click();
  await expect(
    page.getByRole("heading", { name: "Premium Story" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Unlock Story", exact: true }),
  ).toBeDisabled();
  await expect(page.getByText("PREMIUM BODY MUST NOT RENDER")).toHaveCount(0);
  await expect(page.locator("audio")).toHaveCount(0);
  expect(state.writes).toEqual([]);
});

test("reader sharing exposes a private-access warning, copying and quiet native cancellation", async ({
  page,
  baseURL,
}) => {
  const state = await fixture(page, baseURL!);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`/story/${storyId}`);
  await expect(
    page.getByRole("heading", { level: 1, name: entry.title }),
  ).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (value: string) => {
          (
            window as Window & { syntheticCopiedUrl?: string }
          ).syntheticCopiedUrl = value;
        },
      },
    });
  });
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await expect(
    page.getByText(/Sharing a link does not give anyone access/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Copy story link" }).click();
  expect(
    await page.evaluate(
      () =>
        (window as Window & { syntheticCopiedUrl?: string }).syntheticCopiedUrl,
    ),
  ).toBe(`${new URL(baseURL!).origin}/story/${storyId}`);
  await page.evaluate(() =>
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async () => {
        throw new DOMException("Cancelled", "AbortError");
      },
    }),
  );
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await page.getByRole("button", { name: "More sharing options" }).click();
  await expect(
    page.getByText(
      "Sharing is unavailable. Choose an option below or copy the link.",
    ),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
  expect(state.writes).toEqual([]);
});

test("captures compiled Archive and reader in both themes on desktop and mobile", async ({
  page,
  baseURL,
}) => {
  const state = await fixture(page, baseURL!);
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1100 });
    for (const [name, path] of [
      ["archive", "/library"],
      ["reader", `/story/${storyId}`],
    ]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      if (name === "archive")
        await expect(
          page.getByRole("article", { name: entry.title }),
        ).toBeVisible();
      else
        await expect(
          page.getByRole("article", { name: "Story text" }),
        ).toBeVisible();
      if (name === "archive") {
        for (const tab of await page.getByRole("tab").all()) {
          // Keep whole labels on usable rows, rather than squeezing seven
          // tabs into one line and breaking their words on small screens.
          const box = await tab.boundingBox();
          expect(box?.height).toBeGreaterThanOrEqual(44);
          expect(box?.height).toBeLessThan(60);
        }
      }
      for (const dark of [true, false]) {
        await page.evaluate(
          (value) => document.documentElement.classList.toggle("dark", value),
          dark,
        );
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(width);
        await page.screenshot({
          path: test
            .info()
            .outputPath(`${name}-${width}-${dark ? "dark" : "light"}.png`),
          animations: "disabled",
          fullPage: true,
        });
      }
    }
  }
  expect(state.writes).toEqual([]);
});
