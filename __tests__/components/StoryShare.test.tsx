import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { StoryShare } from "@/components/story/StoryShare";
vi.mock("react-hot-toast", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it("offers explicit media links without sending content or callback parameters", () => {
  history.replaceState(null, "", "/story/fixture?code=do-not-share#private");
  render(<StoryShare id="fixture" title="A title & more" isPublic />);
  fireEvent.click(screen.getByRole("button", { name: "Share", exact: true }));
  expect(screen.getByRole("dialog")).toHaveAccessibleName("Share this story");
  expect(screen.getByRole("link", { name: /WhatsApp/ })).toHaveAttribute(
    "href",
    expect.stringContaining("A%20title%20%26%20more"),
  );
  for (const name of ["Facebook", "X", "LinkedIn"])
    expect(
      screen.getByRole("link", { name: new RegExp(`^${name}`) }),
    ).toHaveAttribute("rel", "noopener noreferrer");
  expect(screen.getByLabelText("Story link")).toHaveValue(
    `${location.origin}/story/fixture`,
  );
  expect(
    screen.getByRole("link", { name: "Email" }).getAttribute("href"),
  ).not.toContain("do-not-share");
});
it("explains private access and keeps private titles off external media links", () => {
  render(<StoryShare id="private" title="Private title" isPublic={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Share", exact: true }));
  expect(
    screen.getByText(/Sharing a link does not give anyone access/),
  ).toBeVisible();
  expect(screen.queryByRole("link")).toBeNull();
  expect(screen.getByLabelText("Copy story link")).toBeVisible();
});
