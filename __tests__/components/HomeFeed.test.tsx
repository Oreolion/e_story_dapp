import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import SocialPage from "@/app/social/SocialPageClient";

const mocks = vi.hoisted(() => ({
  profile: {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Synthetic Reader",
  } as { id: string; name: string } | null,
  get: vi.fn(),
  post: vi.fn(),
  token: vi.fn(async () => "cookie"),
  error: vi.fn(),
}));
vi.mock("@/components/AuthProvider", () => ({
  useAuth: () => ({
    profile: mocks.profile,
    getAccessToken: mocks.token,
    isLoading: false,
  }),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/home",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: vi.fn() }),
}));
vi.mock("@/contexts/BackgroundContext", () => ({
  useBackgroundMode: () => {},
}));
vi.mock("@/lib/api", () => ({ apiGet: mocks.get, apiPost: mocks.post }));
vi.mock("react-hot-toast", () => ({
  toast: { error: mocks.error, success: vi.fn() },
}));
vi.mock("@/components/AuthModal", () => ({
  AuthModal: ({ isOpen }: { isOpen: boolean }) =>
    isOpen ? <div role="dialog" aria-label="Log in" /> : null,
}));

const id = "33333333-3333-4333-8333-333333333333",
  author = "22222222-2222-4222-8222-222222222222";
let client: QueryClient;
beforeEach(() => {
  vi.clearAllMocks();
  mocks.profile = {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Synthetic Reader",
  };
  mocks.get.mockImplementation(async (_token, url: string) => {
    if (url.startsWith("/api/stories/feed"))
      return {
        stories: [
          {
            id,
            title: "A real feed fixture",
            content: "Author text.",
            author: { id: author, name: "Writer" },
          },
        ],
        nextCursor: null,
      };
    if (url.startsWith("/api/social/follow"))
      return { following: { [author]: false } };
    return { liked: { [id]: false } };
  });
  mocks.post.mockResolvedValue({ success: true });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
});
afterEach(() => {
  cleanup();
  client.clear();
  vi.unstubAllGlobals();
});
function mount() {
  return render(
    <QueryClientProvider client={client}>
      <SocialPage home />
    </QueryClientProvider>,
  );
}

it("uses existing batch queries and canonical UUIDs for likes and follows", async () => {
  mount();
  expect(
    await screen.findByRole("heading", { name: "A real feed fixture" }),
  ).toBeVisible();
  expect(
    screen.getByRole("heading", { name: "Welcome back, Synthetic Reader." }),
  ).toBeVisible();
  await waitFor(() =>
    expect(mocks.get).toHaveBeenCalledWith(
      "cookie",
      expect.stringContaining("/api/social/like/status"),
    ),
  );
  await userEvent.click(screen.getByRole("button", { name: "Like story" }));
  await waitFor(() =>
    expect(mocks.post).toHaveBeenCalledWith("cookie", "/api/social/like", {
      storyId: id,
    }),
  );
  await userEvent.click(screen.getByRole("button", { name: "Follow" }));
  await waitFor(() =>
    expect(mocks.post).toHaveBeenCalledWith("cookie", "/api/social/follow", {
      followed_id: author,
    }),
  );
  expect(
    mocks.get.mock.calls.some(([, url]) =>
      String(url).includes("pagination=cursor&limit=20"),
    ),
  ).toBe(true);
  expect(
    mocks.get.mock.calls.every(([, url]) =>
      /^(\/api\/stories\/feed|\/api\/social\/follow|\/api\/social\/like\/status)/.test(
        String(url),
      ),
    ),
  ).toBe(true);
});
it("changes reading density without fetching another feed page", async () => {
  mount();
  await screen.findByRole("heading", { name: "A real feed fixture" });
  const before = mocks.get.mock.calls.filter(([, url]) =>
    String(url).startsWith("/api/stories/feed"),
  ).length;
  await userEvent.click(
    screen.getByRole("button", { name: "Use compact cards" }),
  );
  expect(
    screen.getByRole("button", { name: "Use comfortable cards" }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(document.querySelector(".anthology")).toHaveAttribute(
    "data-density",
    "compact",
  );
  expect(
    mocks.get.mock.calls.filter(([, url]) =>
      String(url).startsWith("/api/stories/feed"),
    ),
  ).toHaveLength(before);
});
it("opens login for an anonymous reaction without sending an authenticated mutation", async () => {
  mocks.profile = null;
  mount();
  await userEvent.click(
    await screen.findByRole("button", { name: "Like story" }),
  );
  expect(screen.getByRole("dialog", { name: "Log in" })).toBeVisible();
  expect(mocks.post).not.toHaveBeenCalled();
});
it("restores reaction state and reports a failed mutation", async () => {
  mocks.post.mockRejectedValue(new Error("Synthetic failure"));
  mount();
  await screen.findByRole("heading", { name: "A real feed fixture" });
  await waitFor(() =>
    expect(mocks.get).toHaveBeenCalledWith(
      "cookie",
      expect.stringContaining("/api/social/like/status"),
    ),
  );
  await userEvent.click(screen.getByRole("button", { name: "Like story" }));
  await waitFor(() =>
    expect(mocks.error).toHaveBeenCalledWith("Like action failed"),
  );
  expect(
    await screen.findByRole("button", { name: "Like story" }),
  ).toHaveAttribute("aria-pressed", "false");
});
it("treats cancelled native sharing as cancellation rather than an error", async () => {
  const share = vi
    .fn()
    .mockRejectedValue(new DOMException("Cancelled", "AbortError"));
  Object.defineProperty(navigator, "share", {
    value: share,
    configurable: true,
  });
  try {
    mount();
    await userEvent.click(
      await screen.findByRole("button", { name: "Share story" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "More sharing options" }),
    );
    await waitFor(() => expect(share).toHaveBeenCalledOnce());
    await waitFor(() => expect(mocks.error).not.toHaveBeenCalled());
  } finally {
    Reflect.deleteProperty(navigator, "share");
  }
});
