import { test, expect, type Page } from "@playwright/test";
test.use({ bypassCSP: true });
const owner = "11111111-1111-4111-8111-111111111111";
async function fixture(page: Page, baseURL: string) {
  const origin = new URL(baseURL).origin;
  const writes: { path: string; body: Record<string, unknown> | null }[] = [];
  const notifications = Array.from({ length: 23 }, (_, i) => ({
    id: `n${i}`,
    user_id: owner,
    title: `Story reply ${i + 1}`,
    message: "A fictional response from the community.",
    created_at: "2026-12-04T10:00:00Z",
    type: "comment",
    read: i > 2,
    link: i === 0 ? "javascript:alert(1)" : "/home",
  }));
  let fail = false;
  await page.context().route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    if (!url.pathname.startsWith("/api/")) return route.continue();
    const path = url.pathname,
      method = req.method();
    if (path === "/api/user/profile")
      return route.fulfill({
        json: {
          user: {
            id: owner,
            name: "Synthetic Writer",
            username: "writer",
            auth_provider: "google",
            is_onboarded: true,
            wallet_address: null,
            subscription_plan: "free",
          },
        },
      });
    if (path === "/api/auth/refresh")
      return route.fulfill({ json: { access_token: "synthetic-token" } });
    if (method !== "GET") writes.push({ path, body: req.postDataJSON() });
    if (path === "/api/notifications") {
      if (method === "PUT") {
        const data = req.postDataJSON();
        for (const n of notifications)
          if (data.markAllAsRead || n.id === data.notificationId) n.read = true;
        return route.fulfill({ json: { success: true } });
      }
      if (url.searchParams.get("count") === "true")
        return route.fulfill({
          json: {
            success: true,
            unreadCount: notifications.filter((n) => !n.read).length,
          },
        });
      const offset = Number(url.searchParams.get("offset") || 0),
        limit = Number(url.searchParams.get("limit") || 20);
      const rows = notifications.filter(
        (n) => url.searchParams.get("unreadOnly") !== "true" || !n.read,
      );
      return route.fulfill({
        json: {
          success: true,
          data: rows.slice(offset, offset + limit),
          pagination: { hasMore: offset + limit < rows.length },
        },
      });
    }
    if (path === "/api/habits") {
      if (method === "PUT")
        return route.fulfill({
          status: fail ? 503 : 200,
          json: fail
            ? { error: "Synthetic failure" }
            : { dailyLog: req.postDataJSON() },
        });
      if (method !== "GET")
        throw new Error(`Unexpected tracker mutation ${method}`);
      return route.fulfill({
        json: {
          habits: [
            { id: "h1", title: "Read a page" },
            { id: "h2", title: "Take a walk" },
          ],
          dailyLog: {
            notes: "A small fictional moment worth keeping.",
            mood: "good",
            completed_habit_ids: [],
          },
        },
      });
    }
    if (path === "/api/ai/enhance")
      return route.fulfill({
        status: 503,
        json: { code: "AI_PROVIDER_SETUP_REQUIRED" },
      });
    if (method !== "GET") throw new Error(`Unexpected mutation: ${path}`);
    return route.fulfill({
      json: { stories: [], metadata: null, notifications: [] },
    });
  });
  return {
    writes,
    addNotification: () => {
      notifications.unshift({
        ...notifications[0],
        id: "n-new",
        title: "New community reply",
        read: false,
        link: "/home",
      });
    },
    fail: (value: boolean) => {
      fail = value;
    },
  };
}
test("inbox supports pagination, safe links, unread filtering and keyboard notification preview", async ({
  page,
  baseURL,
}) => {
  const state = await fixture(page, baseURL!);
  await page.goto("/notifications");
  await expect(
    page.getByRole("heading", { level: 1, name: "Notifications" }),
  ).toBeVisible();
  await expect(
    page.getByRole("list", { name: "Notification list" }).getByRole("listitem"),
  ).toHaveCount(20);
  await expect(page.locator('a[href^="javascript:"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Load more notifications" }).click();
  await expect(
    page.getByRole("list", { name: "Notification list" }).getByRole("listitem"),
  ).toHaveCount(23);
  await page.getByRole("button", { name: "Unread", exact: true }).click();
  await expect(
    page.getByRole("list", { name: "Notification list" }).getByRole("listitem"),
  ).toHaveCount(3);
  await page
    .getByRole("button", { name: "Mark Story reply 1 as read", exact: true })
    .click();
  await expect(
    page.getByRole("list", { name: "Notification list" }).getByRole("listitem"),
  ).toHaveCount(2);
  state.addNotification();
  const bell = page.getByRole("button", { name: /^Notifications/ });
  await bell.click();
  await expect(
    page.getByRole("dialog", { name: "Recent notifications" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("dialog", { name: "Recent notifications" })
      .getByText("New community reply", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "View all notifications" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(bell).toBeFocused();
  await page.getByRole("button", { name: "Refresh activity" }).click();
  await expect(
    page.getByRole("list", { name: "Notification list" }).getByRole("listitem"),
  ).toHaveCount(3);
  expect(state.writes).toEqual([
    { path: "/api/notifications", body: { notificationId: "n0" } },
  ]);
});
test("tracker keeps failed check-ins retryable and never generates AI on load", async ({
  page,
  baseURL,
}) => {
  const state = await fixture(page, baseURL!);
  state.fail(true);
  await page.goto("/tracker");
  await expect(
    page.getByRole("heading", { name: "Daily Tracker", exact: true }),
  ).toBeVisible();
  const habit = page.getByRole("checkbox", { name: "Read a page" });
  await expect(habit).toBeEnabled();
  await habit.click();
  await expect(
    page.locator(".tracker-workspace").getByRole("alert"),
  ).toContainText("Check your connection");
  await expect(habit).toBeChecked();
  state.fail(false);
  await page.getByRole("button", { name: "Save check-in" }).click();
  await expect(
    page.locator(".tracker-workspace").getByRole("alert"),
  ).toHaveCount(0);
  expect(state.writes.filter((w) => w.path.includes("/ai/"))).toEqual([]);
  await page.getByRole("button", { name: "Create journal draft" }).click();
  await expect(
    page.getByText(
      "AI assistance is temporarily unavailable while service setup is completed. You can still write and save entries.",
      { exact: true },
    ),
  ).toBeVisible();
  expect(state.writes.some((w) => w.path === "/api/journal/save")).toBe(false);
});
test("captures inbox, tracker and navigation at desktop and narrow mobile widths", async ({
  page,
  baseURL,
}, testInfo) => {
  await fixture(page, baseURL!);
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const path of ["tracker", "notifications"]) {
      await page.goto(`/${path}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      if (path === "tracker")
        await expect(page.getByRole("checkbox").first()).toBeEnabled();
      else
        await expect(
          page
            .getByRole("list", { name: "Notification list" })
            .getByRole("listitem")
            .first(),
        ).toBeVisible();
      await expect(
        page
          .getByRole("navigation", {
            name: width < 1024 ? "Mobile workspace" : "Main navigation",
          })
          .getByRole("link", { name: "Tracker" }),
      ).toBeVisible();
      for (const theme of ["light", "dark"]) {
        await page.evaluate((value) => {
          document.documentElement.classList.toggle("dark", value === "dark");
        }, theme);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        ).toBe(true);
        await page.screenshot({
          path: testInfo.outputPath(`${path}-${width}-${theme}.png`),
          fullPage: true,
          animations: "disabled",
        });
      }
    }
  }
});
