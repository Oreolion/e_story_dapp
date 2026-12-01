"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  Check,
  Eye,
  Headphones,
  Heart,
  LockKeyhole,
  Globe,
} from "lucide-react";

interface BaseEntry {
  id: string;
  title: string;
  created_at: string;
  likes: number;
  views: number;
  mood?: string;
  tags?: string[];
}
export interface StoryEntry extends BaseEntry {
  type: "entry";
  content: string;
  has_audio: boolean;
  audio_url: string | null;
  is_public: boolean;
  story_date: string;
}
export interface BookEntry extends BaseEntry {
  type: "book";
  description: string;
  story_ids: string[];
  ipfs_hash?: string;
}
export type LibraryItem = StoryEntry | BookEntry;

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** Archive presentation only: no media, wallet, verification or model requests. */
export function ArchiveEntryCard({
  entry,
  isCompiling,
  isSelected,
  onSelect,
}: {
  entry: LibraryItem;
  isCompiling: boolean;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const book = entry.type === "book";
  const dateValue = book ? entry.created_at : entry.story_date;
  const date = new Date(dateValue);
  const title =
    entry.title.trim() || (book ? "Untitled book" : "Untitled story");
  const href = `/${book ? "books" : "story"}/${encodeURIComponent(entry.id)}`;
  const selecting = isCompiling && !book;

  return (
    <article
      className={`archive-entry${book ? " archive-entry--book" : ""}${isSelected ? " archive-entry--selected" : ""}`}
      aria-label={title}
    >
      <div className="archive-entry-top">
        <span className="archive-entry-kind">
          {book ? <BookOpen aria-hidden="true" /> : null}
          {book ? "Compiled book" : "Story entry"}
        </span>
        <span className="archive-entry-visibility">
          {!book ? (
            entry.is_public ? (
              <>
                <Globe aria-hidden="true" />
                Public
              </>
            ) : (
              <>
                <LockKeyhole aria-hidden="true" />
                Private
              </>
            )
          ) : (
            `${entry.story_ids.length} stories`
          )}
        </span>
      </div>
      <h3 className="archive-entry-title" dir="auto">
        {isCompiling ? (
          title
        ) : (
          <Link href={href} prefetch={false}>
            {title}
          </Link>
        )}
      </h3>
      <p className="archive-entry-excerpt" dir="auto">
        {book ? entry.description : entry.content}
      </p>
      <div className="archive-entry-notes">
        {Number.isFinite(date.getTime()) ? (
          <time dateTime={dateValue}>{dateFormat.format(date)}</time>
        ) : (
          <span>Date unavailable</span>
        )}
        {!book && entry.has_audio ? (
          <span>
            <Headphones aria-hidden="true" />
            Voice recorded
          </span>
        ) : null}
        {entry.mood && entry.mood !== "neutral" ? (
          <span className="capitalize">{entry.mood}</span>
        ) : null}
      </div>
      {entry.tags?.some((tag) => tag !== "compilation") ? (
        <div className="archive-entry-tags">
          {entry.tags
            .filter((tag) => tag !== "compilation")
            .slice(0, 3)
            .map((tag, i) => (
              <span key={`${tag}-${i}`}>#{tag}</span>
            ))}
        </div>
      ) : null}
      <footer className="archive-entry-footer">
        {selecting ? (
          <button
            type="button"
            className="archive-select"
            aria-pressed={isSelected}
            onClick={onSelect}
          >
            <span className="archive-checkbox" aria-hidden="true">
              {isSelected ? <Check /> : null}
            </span>
            {isSelected ? "Selected for book" : "Select for book"}
          </button>
        ) : (
          <>
            <span className="archive-entry-counts">
              <span>
                <Eye aria-hidden="true" />
                {entry.views} views
              </span>
              <span>
                <Heart aria-hidden="true" />
                {entry.likes} likes
              </span>
            </span>
            {!isCompiling ? (
              <Link
                href={href}
                prefetch={false}
                aria-label={`${book ? "Open book" : "Read story"}: ${title}`}
              >
                {book ? "Open book" : "Read story"}
                <ArrowUpRight aria-hidden="true" />
              </Link>
            ) : null}
          </>
        )}
      </footer>
    </article>
  );
}
