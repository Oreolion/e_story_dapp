import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ArchiveEntryCard,
  type LibraryItem,
} from "@/components/archive/ArchiveEntryCard";

afterEach(cleanup);
const entry: LibraryItem = {
  type: "entry",
  id: "33333333-3333-4333-8333-333333333333",
  title: "A synthetic memory",
  content: "These are the author's original words.",
  created_at: "2026-11-27T10:00:00Z",
  story_date: "2020-05-04",
  likes: 0,
  views: 4,
  has_audio: true,
  audio_url: "https://synthetic.invalid/private-audio",
  is_public: false,
  tags: ["family"],
  mood: "reflective",
};

describe("Archive entry controls", () => {
  it("exposes real reader links, privacy and the memory date without fetching audio", () => {
    render(
      <ArchiveEntryCard
        entry={entry}
        isCompiling={false}
        isSelected={false}
        onSelect={vi.fn()}
      />,
    );
    expect(screen.getByRole("link", { name: entry.title })).toHaveAttribute(
      "href",
      `/story/${entry.id}`,
    );
    expect(
      screen.getByRole("link", { name: `Read story: ${entry.title}` }),
    ).toHaveAttribute("href", `/story/${entry.id}`);
    expect(screen.getByText("Private")).toBeVisible();
    expect(screen.getByText("4 May 2020")).toBeVisible();
    expect(screen.getByText("Voice recorded")).toBeVisible();
    expect(screen.getByText(entry.content)).toBeVisible();
    expect(document.querySelector("audio, img, a button, button a")).toBeNull();
  });
  it("supports keyboard selection without navigating while compiling", async () => {
    const onSelect = vi.fn();
    const props = { entry, isCompiling: true, isSelected: false, onSelect };
    const { rerender } = render(<ArchiveEntryCard {...props} />);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    const select = screen.getByRole("button", { name: "Select for book" });
    select.focus();
    await userEvent.keyboard(" ");
    expect(onSelect).toHaveBeenCalledOnce();
    rerender(<ArchiveEntryCard {...props} isSelected />);
    expect(
      screen.getByRole("button", { name: "Selected for book" }),
    ).toHaveAttribute("aria-pressed", "true");
  });
  it("preserves book destinations and never offers book selection as a story", () => {
    const book: LibraryItem = {
      type: "book",
      id: entry.id,
      title: "Collected moments",
      description: "A compilation",
      story_ids: ["a", "b"],
      created_at: entry.created_at,
      likes: 2,
      views: 3,
    };
    const props = {
      entry: book,
      isCompiling: false,
      isSelected: false,
      onSelect: vi.fn(),
    };
    const { rerender } = render(<ArchiveEntryCard {...props} />);
    expect(screen.getByRole("link", { name: book.title })).toHaveAttribute(
      "href",
      `/books/${book.id}`,
    );
    expect(screen.getByText("2 stories")).toBeVisible();
    rerender(<ArchiveEntryCard {...props} isCompiling />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
  it("keeps hostile-looking text inert and handles missing dates and titles", () => {
    render(
      <ArchiveEntryCard
        entry={{
          ...entry,
          title: " ",
          content: "<script>alert('x')</script>",
          story_date: "invalid",
        }}
        isCompiling={false}
        isSelected={false}
        onSelect={vi.fn()}
      />,
    );
    expect(
      screen.getByRole("heading", { name: "Untitled story" }),
    ).toBeVisible();
    expect(screen.getByText("Date unavailable")).toBeVisible();
    expect(screen.getByText("<script>alert('x')</script>")).toBeVisible();
    expect(document.querySelector("script")).toBeNull();
  });
});
