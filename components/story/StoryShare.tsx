"use client";

import { useState } from "react";
import { Share2, Copy, Mail, ExternalLink } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

export function StoryShare({
  id,
  title,
  isPublic,
  className,
  label = "Share",
}: {
  id: string;
  title: string;
  isPublic: boolean;
  className?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const show = () => {
    // Share only the canonical path, never callback parameters or fragments.
    setUrl(`${window.location.origin}/story/${encodeURIComponent(id)}`);
    setOpen(true);
  };
  const nativeShare = async () => {
    setBusy(true);
    try {
      await navigator.share({
        title: isPublic ? title : "A story on eStories",
        url,
      });
    } catch (error) {
      if (
        !(
          error &&
          typeof error === "object" &&
          "name" in error &&
          error.name === "AbortError"
        )
      )
        toast.error(
          "Sharing is unavailable. Choose an option below or copy the link.",
        );
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Story link copied");
    } catch {
      toast.error("Select and copy the link below.");
    }
  };
  const text = encodeURIComponent(title);
  const link = encodeURIComponent(url);
  const destinations = [
    { name: "WhatsApp", href: `https://wa.me/?text=${text}%20${link}` },
    {
      name: "Facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${link}`,
    },
    {
      name: "X",
      href: `https://twitter.com/intent/tweet?text=${text}&url=${link}`,
    },
    {
      name: "LinkedIn",
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${link}`,
    },
  ];
  return (
    <>
      <Button
        variant="ghost"
        className={className}
        aria-label={label}
        onClick={show}
      >
        <Share2 aria-hidden className="mr-2 size-4" />
        Share
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <p className="eyebrow">Pass a story on</p>
            <DialogTitle>Share this story</DialogTitle>
            <DialogDescription>
              {isPublic
                ? "Choose where to share a link. The story stays on eStories."
                : "This story is private. Sharing a link does not give anyone access. Social sharing is available for public stories."}
            </DialogDescription>
          </DialogHeader>
          {isPublic && (
            <div className="grid grid-cols-2 gap-2">
              {destinations.map((item) => (
                <a
                  className="flex min-h-12 items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm font-medium hover:bg-accent"
                  key={item.name}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  referrerPolicy="no-referrer"
                >
                  {item.name}
                  <ExternalLink aria-hidden className="size-4" />
                  <span className="sr-only"> (opens a new tab)</span>
                </a>
              ))}
              <a
                className="col-span-2 flex min-h-12 items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium hover:bg-accent"
                href={`mailto:?subject=${text}&body=${link}`}
              >
                <Mail aria-hidden className="size-4" />
                Email
              </a>
            </div>
          )}
          {typeof navigator !== "undefined" &&
            typeof navigator.share === "function" && (
              <Button variant="outline" disabled={busy} onClick={nativeShare}>
                <Share2 aria-hidden className="mr-2 size-4" />
                More sharing options
              </Button>
            )}
          <div className="flex min-w-0 gap-2">
            <input
              aria-label="Story link"
              className="min-w-0 flex-1 rounded-lg border bg-muted px-3 text-sm"
              readOnly
              value={url}
              onFocus={(e) => e.target.select()}
            />
            <Button onClick={copy} aria-label="Copy story link">
              <Copy aria-hidden className="size-4" />
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
