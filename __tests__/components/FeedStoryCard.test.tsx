import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FeedStoryCard, type FeedStory } from "@/components/feed/FeedStoryCard";
import { RecordingInvitation } from "@/components/feed/RecordingInvitation";

afterEach(cleanup);
const story: FeedStory = {
  id: "33333333-3333-4333-8333-333333333333",
  title: "A synthetic Sunday",
  content: "The author's actual words.",
  created_at: "2026-11-27T10:00:00Z",
  story_date: "2020-05-04T00:00:00Z",
  likes: 7,
  shares: 2,
  view_count: 12,
  comments_count: 3,
  tags: ["family", "everyday", "history"],
  has_audio: true,
  author: {
    id: "22222222-2222-4222-8222-222222222222",
    name: "Synthetic Writer",
    username: "writer",
    followers_count: 4,
    badges: ["Storyteller"],
  },
};
function props(overrides: Partial<Parameters<typeof FeedStoryCard>[0]> = {}) {
  return {
    story,
    isLiked: false,
    isFollowing: false,
    canFollow: true,
    likePending: false,
    followPending: false,
    onLike: vi.fn(),
    onFollow: vi.fn(),
    ...overrides,
  };
}

describe("Feed story presentation", () => {
  it("keeps reader links separate from social controls and preserves author text", async () => {
    const actions = props();
    render(<FeedStoryCard {...actions} />);
    for (const name of ["A synthetic Sunday", "Read story"])
      expect(screen.getByRole("link", { name })).toHaveAttribute(
        "href",
        `/story/${story.id}`,
      );
    expect(screen.getByText(story.content!)).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Like story" }));
    await userEvent.click(screen.getByRole("button", { name: "Follow" }));
    await userEvent.click(screen.getByRole("button", { name: "Share story" }));
    expect(actions.onLike).toHaveBeenCalledOnce();
    expect(actions.onFollow).toHaveBeenCalledOnce();
    expect(
      screen.getByRole("dialog", { name: "Share this story" }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: /WhatsApp/ })).toBeVisible();
    expect(document.querySelector("a button, button a, a a")).toBeNull();
    expect(screen.getByText("Audio included")).toBeVisible();
    expect(document.querySelector("audio")).toBeNull();
  });
  it("renders only the teaser for premium stories", () => {
    render(
      <FeedStoryCard
        {...props({
          story: {
            ...story,
            paywall_amount: 5,
            teaser: "Permitted teaser",
            content: "PRIVATE PREMIUM BODY",
          },
        })}
      />,
    );
    expect(screen.getByText("Permitted teaser")).toBeVisible();
    expect(screen.queryByText("PRIVATE PREMIUM BODY")).not.toBeInTheDocument();
    expect(screen.getByText("Unlocking · Coming soon")).toBeVisible();
    expect(screen.getByRole("link", { name: "View story" })).toHaveAttribute(
      "href",
      `/story/${story.id}`,
    );
  });
  it("handles absent authors, invalid dates and missing counts without inventing metadata", () => {
    render(
      <FeedStoryCard
        {...props({
          canFollow: false,
          story: {
            id: story.id,
            title: " ",
            content: "",
            created_at: "invalid",
            story_date: "invalid",
            author: null,
          },
        })}
      />,
    );
    expect(
      screen.getByRole("heading", { name: "Untitled story" }),
    ).toBeVisible();
    expect(screen.getByText("Anonymous writer")).toBeVisible();
    expect(screen.getByText("Publication date unavailable")).toBeVisible();
    expect(screen.queryByText(/Invalid Date/)).not.toBeInTheDocument();
    expect(screen.queryByText("Followers")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Follow" }),
    ).not.toBeInTheDocument();
  });
  it("retains extra tags, badges, dates and counters in story details", async () => {
    render(<FeedStoryCard {...props()} />);
    await userEvent.click(screen.getByText("Story details"));
    expect(screen.getByText("#history")).toBeVisible();
    expect(screen.getByText("Storyteller")).toBeVisible();
    expect(screen.getByText("4 May 2020")).toBeVisible();
    expect(screen.getByText("@writer")).toBeVisible();
  });
  it("reflects real reaction state and prevents overlapping pending mutations", async () => {
    const actions = props({
      isLiked: true,
      isFollowing: true,
      likePending: true,
      followPending: true,
    });
    render(<FeedStoryCard {...actions} />);
    const like = screen.getByRole("button", { name: "Unlike story" });
    const follow = screen.getByRole("button", { name: "Following" });
    expect(like).toHaveAttribute("aria-pressed", "true");
    expect(follow).toHaveAttribute("aria-pressed", "true");
    expect(like).toBeDisabled();
    expect(follow).toBeDisabled();
    await userEvent.click(like);
    await userEvent.click(follow);
    expect(actions.onLike).not.toHaveBeenCalled();
    expect(actions.onFollow).not.toHaveBeenCalled();
  });
});

it("cycles authored recording prompts and retains existing destinations", async () => {
  render(<RecordingInvitation />);
  const next = screen.getByRole("button", { name: "Another prompt" });
  await userEvent.click(next);
  expect(
    screen.getByRole("heading", { name: "A conversation worth keeping." }),
  ).toBeVisible();
  await userEvent.click(next);
  await userEvent.click(next);
  expect(
    screen.getByRole("heading", { name: "Some places stay with us." }),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "Create a story" })).toHaveAttribute(
    "href",
    "/record",
  );
  expect(
    screen.getByRole("link", { name: "Revisit your archive" }),
  ).toHaveAttribute("href", "/library");
});
