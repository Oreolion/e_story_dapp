"use client";

import Link from "next/link";
import { ArrowUpRight, Headphones, Heart, LockKeyhole } from "lucide-react";
import { StoryShare } from "@/components/story/StoryShare";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

// The public feed owns access and filtering. This presentation never fetches
// media, verification metrics, wallet state or additional author records.
export interface FeedStory {
  id: string;
  title?: string | null;
  content?: string | null;
  teaser?: string | null;
  created_at?: string | null;
  story_date?: string | null;
  likes?: number | null;
  comments_count?: number | null;
  shares?: number | null;
  view_count?: number | null;
  has_audio?: boolean;
  tags?: string[] | null;
  paywall_amount?: number | null;
  author: {
    id?: string;
    name?: string | null;
    username?: string | null;
    avatar?: string | null;
    followers_count?: number | null;
    badges?: string[] | null;
  } | null;
}

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
function dateLabel(value?: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? dateFormat.format(date) : null;
}
function count(value?: number | null) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value.toLocaleString("en")
    : null;
}

interface Props {
  story: FeedStory;
  isLiked: boolean;
  isFollowing: boolean;
  canFollow: boolean;
  likePending: boolean;
  followPending: boolean;
  onLike: () => void;
  onFollow: () => void;
}

export function FeedStoryCard({
  story,
  isLiked,
  isFollowing,
  canFollow,
  likePending,
  followPending,
  onLike,
  onFollow,
}: Props) {
  const title = story.title?.trim() || "Untitled story";
  const author = story.author?.name?.trim() || "Anonymous writer";
  const initials = author
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("");
  const published = dateLabel(story.created_at);
  const remembered = dateLabel(story.story_date);
  const locked = (story.paywall_amount ?? 0) > 0;
  const excerpt = locked
    ? story.teaser?.trim() ||
      "This story has a premium excerpt. Unlocking is coming soon."
    : story.content?.trim() || "Open this story to read more.";
  const tags = (story.tags ?? []).filter(
    (tag) => typeof tag === "string" && tag.trim(),
  );
  const href = `/story/${encodeURIComponent(story.id)}`;
  const likes = count(story.likes);

  return (
    <article className="feed-story" aria-label={title}>
      <header className="feed-story-author">
        <Avatar className="feed-avatar" aria-hidden="true">
          {story.author?.avatar ? (
            <AvatarImage src={story.author.avatar} alt="" />
          ) : null}
          <AvatarFallback>{initials}</AvatarFallback>
        </Avatar>
        <div className="feed-author-copy">
          <p className="feed-author-name" dir="auto">
            {author}
          </p>
          <p className="feed-published">
            {published ? (
              <>
                <span>Published </span>
                <time dateTime={story.created_at!}>{published}</time>
              </>
            ) : (
              "Publication date unavailable"
            )}
          </p>
        </div>
        {canFollow ? (
          <button
            type="button"
            className="feed-follow"
            aria-pressed={isFollowing}
            disabled={followPending}
            onClick={onFollow}
          >
            {isFollowing ? "Following" : "Follow"}
          </button>
        ) : null}
      </header>

      <p className="feed-story-kind">
        {locked ? "Premium story" : "Published story"}
      </p>
      <h2 className="feed-story-title" dir="auto">
        <Link href={href} prefetch={false}>
          {title}
        </Link>
      </h2>
      {locked ? (
        <p className="feed-premium-note">
          <LockKeyhole aria-hidden="true" />
          Unlocking · Coming soon
        </p>
      ) : null}
      <p className="feed-story-excerpt" dir="auto">
        {excerpt}
      </p>

      <div className="feed-story-meta">
        {tags.slice(0, 2).map((tag, i) => (
          <span key={`${tag}-${i}`}>#{tag}</span>
        ))}
        {story.has_audio ? (
          <span className="feed-audio-label">
            <Headphones aria-hidden="true" />
            Audio included
          </span>
        ) : null}
        <details className="feed-details">
          <summary>Story details</summary>
          <dl>
            <div>
              <dt>Visibility</dt>
              <dd>Public</dd>
            </div>
            {story.author?.username ? (
              <div>
                <dt>Writer</dt>
                <dd>@{story.author.username.replace(/^@/, "")}</dd>
              </div>
            ) : null}
            {remembered ? (
              <div>
                <dt>Date of memory</dt>
                <dd>{remembered}</dd>
              </div>
            ) : null}
            {count(story.author?.followers_count) !== null ? (
              <div>
                <dt>Followers</dt>
                <dd>{count(story.author?.followers_count)}</dd>
              </div>
            ) : null}
            {count(story.view_count) !== null ? (
              <div>
                <dt>Views</dt>
                <dd>{count(story.view_count)}</dd>
              </div>
            ) : null}
            {count(story.comments_count) !== null ? (
              <div>
                <dt>Comments</dt>
                <dd>{count(story.comments_count)}</dd>
              </div>
            ) : null}
            {count(story.shares) !== null ? (
              <div>
                <dt>Shares</dt>
                <dd>{count(story.shares)}</dd>
              </div>
            ) : null}
            {story.author?.badges?.length ? (
              <div>
                <dt>Writer badges</dt>
                <dd>{story.author.badges.join(" · ")}</dd>
              </div>
            ) : null}
            {tags.length > 2 ? (
              <div>
                <dt>More tags</dt>
                <dd>
                  {tags
                    .slice(2)
                    .map((tag) => `#${tag}`)
                    .join(" ")}
                </dd>
              </div>
            ) : null}
          </dl>
        </details>
      </div>

      <footer className="feed-story-actions">
        <button
          type="button"
          className="feed-action"
          aria-label={isLiked ? "Unlike story" : "Like story"}
          aria-pressed={isLiked}
          disabled={likePending}
          onClick={onLike}
        >
          <Heart aria-hidden="true" />
          <span>
            {isLiked ? "Liked" : "Like"}
            {likes !== null ? ` · ${likes}` : ""}
          </span>
        </button>
        <StoryShare
          id={story.id}
          title={title}
          isPublic
          className="feed-action"
          label="Share story"
        />
        <Link href={href} prefetch={false} className="feed-read">
          {locked ? "View story" : "Read story"}
          <ArrowUpRight aria-hidden="true" />
        </Link>
      </footer>
    </article>
  );
}
