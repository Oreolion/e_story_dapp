import {
  render,
  screen,
  waitFor,
  cleanup,
  fireEvent,
} from "@testing-library/react";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import Tracker from "@/app/tracker/TrackerPageClient";
import {
  localDay,
  completedHabits,
  emptyLog,
  normalizeDailyLog,
} from "@/lib/tracker";
const mocks = vi.hoisted(() => ({
  token: vi.fn(async () => "synthetic"),
  fetch: vi.fn(),
}));
vi.mock("@/components/AuthProvider", () => ({
  useAuth: () => ({
    profile: { id: "owner" },
    getAccessToken: mocks.token,
    isLoading: false,
  }),
}));
vi.mock("@/components/AuthModal", () => ({ AuthModal: () => null }));
vi.mock("@/contexts/BackgroundContext", () => ({
  useBackgroundMode: () => {},
}));
vi.mock("react-hot-toast", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));
const habit = { id: "habit", title: "Read a page" };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.token = vi.fn(async () => "synthetic");
  vi.stubGlobal("fetch", mocks.fetch);
  mocks.fetch.mockImplementation(async (_url: string, init?: RequestInit) =>
    Response.json(
      init?.method === "PUT"
        ? { dailyLog: {} }
        : {
            habits: [habit],
            dailyLog: { ...emptyLog(), notes: "Existing note" },
          },
    ),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
it("counts only current habits and uses calendar date rather than UTC truncation", () => {
  expect(
    completedHabits([habit], {
      ...emptyLog(),
      completed_habit_ids: ["habit", "removed", "habit"],
    }),
  ).toBe(1);
  const date = new Date(2026, 0, 2, 23, 55);
  expect(localDay(date)).toBe("2026-01-02");
});
it("retains a failed check-in visibly and retries the complete snapshot", async () => {
  render(<Tracker />);
  const check = await screen.findByRole("checkbox", { name: "Read a page" });
  mocks.fetch.mockResolvedValueOnce(Response.json({}, { status: 503 }));
  fireEvent.click(check);
  await screen.findByRole("alert");
  expect(check).toHaveAttribute("aria-checked", "true");
  expect(screen.getByLabelText(/What stood out/)).toHaveValue("Existing note");
  fireEvent.click(screen.getByRole("button", { name: "Save check-in" }));
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  const writes = mocks.fetch.mock.calls.filter(
    ([, init]) => init?.method === "PUT",
  );
  expect(JSON.parse(writes[1][1].body)).toMatchObject({
    user_id: "owner",
    completed_habit_ids: ["habit"],
    notes: "Existing note",
    mood: "good",
  });
});
it("does not remove a habit when deletion fails", async () => {
  render(<Tracker />);
  await screen.findByRole("checkbox");
  vi.spyOn(window, "confirm").mockReturnValue(true);
  mocks.fetch.mockResolvedValueOnce(Response.json({}, { status: 503 }));
  fireEvent.click(screen.getByLabelText("Remove Read a page"));
  await waitFor(() =>
    expect(screen.getByLabelText("Remove Read a page")).toBeEnabled(),
  );
  expect(screen.getByRole("checkbox", { name: "Read a page" })).toBeVisible();
});
it("requires a successful check-in and draft review before private journal save", async () => {
  render(<Tracker />);
  await screen.findByRole("checkbox");
  expect(
    mocks.fetch.mock.calls.every(([url]) => !String(url).includes("/ai/")),
  ).toBe(true);
  mocks.fetch.mockImplementation(async (url: string) =>
    Response.json(
      url.includes("/ai/")
        ? { text: "A synthetic day." }
        : url.includes("/journal/")
          ? { data: { id: "journal" } }
          : { dailyLog: {} },
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "Create journal draft" }));
  await screen.findByLabelText("Journal draft");
  expect(
    mocks.fetch.mock.calls.some(([url]) => String(url).includes("/journal/")),
  ).toBe(false);
  fireEvent.change(screen.getByLabelText("Journal draft"), {
    target: { value: "My corrected day." },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save private journal" }));
  await screen.findByRole("link", { name: "Read your saved journal" });
  const write = mocks.fetch.mock.calls.find(([url]) =>
    String(url).includes("/journal/"),
  );
  expect(JSON.parse(write![1].body)).toMatchObject({
    content: "My corrected day.",
    is_public: false,
    story_type: "personal_journal",
  });
});

it("preserves unsaved text across a same-account token callback refresh and saves using the latest credentials", async () => {
  const { rerender } = render(<Tracker />);
  await screen.findByRole("checkbox");
  fireEvent.change(screen.getByLabelText(/What stood out/), {
    target: { value: "Unsaved words that must survive a profile refresh." },
  });
  mocks.token = vi.fn(async () => "latest-token");
  rerender(<Tracker />);
  fireEvent.click(screen.getByRole("button", { name: "Save check-in" }));
  await waitFor(() =>
    expect(
      mocks.fetch.mock.calls.some(([, init]) => init?.method === "PUT"),
    ).toBe(true),
  );
  const write = mocks.fetch.mock.calls.find(
    ([, init]) => init?.method === "PUT",
  )!;
  expect(JSON.parse(write[1].body).notes).toBe(
    "Unsaved words that must survive a profile refresh.",
  );
  expect(write[1].headers.Authorization).toBe("Bearer latest-token");
  expect(
    mocks.fetch.mock.calls.filter(([, init]) => !init?.method),
  ).toHaveLength(1);
  expect(screen.getByLabelText(/What stood out/)).toHaveValue(
    "Unsaved words that must survive a profile refresh.",
  );
});

it("loads nullable historical check-ins without writing defaults or crashing", async () => {
  mocks.fetch.mockResolvedValueOnce(
    Response.json({
      habits: [habit],
      dailyLog: { completed_habit_ids: null, notes: null, mood: null },
    }),
  );
  render(<Tracker />);
  expect(
    await screen.findByRole("checkbox", { name: "Read a page" }),
  ).toHaveAttribute("aria-checked", "false");
  expect(screen.getByLabelText(/What stood out/)).toHaveValue("");
  expect(screen.getByRole("button", { name: "Good" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(mocks.fetch.mock.calls.every(([, init]) => !init?.method)).toBe(true);
});
it("normalizes legacy nullable fields while preserving real notes, mood and completion IDs", () => {
  expect(normalizeDailyLog(null)).toEqual(emptyLog());
  expect(
    normalizeDailyLog({
      completed_habit_ids: ["habit", null, 7],
      notes: "Keep every original word.\nAnd this line.",
      mood: "reflective",
      id: "do-not-serialize",
      user_id: "server-only",
    }),
  ).toEqual({
    completed_habit_ids: ["habit"],
    notes: "Keep every original word.\nAnd this line.",
    mood: "reflective",
  });
});
