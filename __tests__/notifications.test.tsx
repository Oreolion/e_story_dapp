import { renderHook, waitFor, act, cleanup } from "@testing-library/react";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { useNotifications } from "@/app/hooks/useNotifications";
import { notificationTarget } from "@/lib/notifications";
const mocks = vi.hoisted(() => ({
  owner: "owner",
  token: vi.fn(async () => "synthetic"),
  fetch: vi.fn(),
}));
vi.mock("@/components/AuthProvider", () => ({
  useAuth: () => ({
    profile: mocks.owner ? { id: mocks.owner } : null,
    getAccessToken: mocks.token,
    isLoading: false,
  }),
}));
vi.mock("react-hot-toast", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));
const item = {
  id: "n1",
  user_id: "owner",
  title: "A reply",
  type: "comment",
  message: "Fictional reply",
  read: false,
  created_at: "2026-12-04T12:00:00Z",
};
beforeEach(() => {
  mocks.owner = "owner";
  vi.clearAllMocks();
  mocks.token = vi.fn(async () => "synthetic");
  vi.stubGlobal("fetch", mocks.fetch);
  mocks.fetch.mockImplementation(async (url: string) =>
    Response.json(
      url.includes("count=true")
        ? { success: true, unreadCount: 1 }
        : { success: true, data: [item], pagination: { hasMore: true } },
    ),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it.each([
  "javascript:alert(1)",
  "//external.invalid",
  "https://external.invalid",
  "/api/auth/session",
  "/story/x?token=secret",
])("rejects notification link %s", (link) => {
  expect(notificationTarget({ link })).toBeNull();
});
it("preserves safe deep links and validates fallback identifiers", () => {
  expect(notificationTarget({ link: "/notifications" })).toBe("/notifications");
  expect(
    notificationTarget({ link: "javascript:bad", story_id: "synthetic" }),
  ).toBe("/story/synthetic");
  expect(notificationTarget({ story_id: "../../admin" })).toBeNull();
});
it("loads more once, deduplicates results and retains existing rows on failure", async () => {
  const { result } = renderHook(() => useNotifications());
  await waitFor(() => expect(result.current.notifications).toHaveLength(1));
  mocks.fetch.mockResolvedValueOnce(Response.json({}, { status: 503 }));
  await act(() => result.current.fetchNotifications({ offset: 1 }));
  expect(result.current.notifications).toHaveLength(1);
  expect(result.current.error).toContain("could not be loaded");
  mocks.fetch.mockResolvedValueOnce(
    Response.json({
      success: true,
      data: [item, { ...item, id: "n2" }],
      pagination: { hasMore: false },
    }),
  );
  await act(() => result.current.fetchNotifications({ offset: 1 }));
  expect(result.current.notifications.map((n) => n.id)).toEqual(["n1", "n2"]);
  expect(result.current.hasMore).toBe(false);
});
it("synchronizes successful reads between header and inbox but preserves failures", async () => {
  const { result } = renderHook(() => ({
    header: useNotifications(),
    inbox: useNotifications(),
  }));
  await waitFor(() =>
    expect(result.current.inbox.notifications).toHaveLength(1),
  );
  mocks.fetch.mockResolvedValueOnce(Response.json({}, { status: 503 }));
  await act(() => result.current.inbox.markAsRead("n1"));
  expect(result.current.header.notifications[0].read).toBe(false);
  mocks.fetch.mockImplementation(async (url: string, init?: RequestInit) =>
    Response.json(
      init?.method === "PUT"
        ? { success: true }
        : url.includes("count=true")
          ? { success: true, unreadCount: 0 }
          : { success: true, data: [item], pagination: { hasMore: true } },
    ),
  );
  await act(() => result.current.inbox.markAsRead("n1"));
  expect(result.current.header.notifications[0].read).toBe(true);
  expect(result.current.inbox.notifications[0].read).toBe(true);
});
it("hides previous account data immediately and ignores a late response", async () => {
  const { result, rerender } = renderHook(() => useNotifications());
  await waitFor(() => expect(result.current.notifications).toHaveLength(1));
  let release!: (res: Response) => void;
  mocks.fetch.mockImplementation((url: string) =>
    url.includes("count=true")
      ? Promise.resolve(Response.json({ success: true, unreadCount: 0 }))
      : new Promise<Response>((r) => {
          release = r;
        }),
  );
  let pending!: Promise<void>;
  act(() => {
    pending = result.current.fetchNotifications();
  });
  await waitFor(() => expect(release).toBeDefined());
  mocks.owner = "";
  rerender();
  expect(result.current.notifications).toEqual([]);
  await act(async () => {
    release(Response.json({ success: true, data: [item], pagination: {} }));
    await pending;
  });
  expect(result.current.notifications).toEqual([]);
});

it("keeps loaded inbox pages across a same-owner callback replacement and uses fresh credentials", async () => {
  const { result, rerender } = renderHook(() => useNotifications());
  await waitFor(() => expect(result.current.notifications).toHaveLength(1));
  mocks.fetch.mockResolvedValueOnce(
    Response.json({
      success: true,
      data: [{ ...item, id: "n2" }],
      pagination: { hasMore: false },
    }),
  );
  await act(() => result.current.fetchNotifications({ offset: 1 }));
  mocks.token = vi.fn(async () => "latest-token");
  rerender();
  await act(() => result.current.fetchUnreadCount());
  expect(result.current.notifications.map((n) => n.id)).toEqual(["n1", "n2"]);
  expect(
    mocks.fetch.mock.calls.filter(([url]) => !url.includes("count=true")),
  ).toHaveLength(2);
  expect(mocks.fetch.mock.calls.at(-1)![1].headers.Authorization).toBe(
    "Bearer latest-token",
  );
});
