"use client";
import Link from "next/link";
import {
  Heart,
  MessageCircle,
  Gift,
  Users,
  BookOpen,
  Bell,
  Check,
  Trash2,
} from "lucide-react";
import type { Notification } from "@/app/hooks/useNotifications";
import { notificationTarget } from "@/lib/notifications";
import { Button } from "@/components/ui/button";
const icons = {
  like: Heart,
  comment: MessageCircle,
  tip: Gift,
  follow: Users,
  book_published: BookOpen,
  story_mentioned: BookOpen,
  subscription: Gift,
};
export function NotificationList({
  items,
  pending,
  onRead,
  onDelete,
  onOpen,
}: {
  items: Notification[];
  pending: boolean;
  onRead: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onOpen?: () => void;
}) {
  return (
    <ul className="divide-y" aria-label="Notification list">
      {items.map((n) => {
        const Icon = icons[n.type] ?? Bell;
        const target = notificationTarget(n);
        const content = (
          <>
            <span className="flex items-start justify-between gap-2">
              <span className="font-semibold">{n.title}</span>
              {!n.read && (
                <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary">
                  <span className="sr-only">Unread</span>
                </span>
              )}
            </span>
            <span className="mt-1 block text-sm text-muted-foreground">
              {n.message}
            </span>
            <time
              dateTime={n.created_at}
              className="mt-2 block text-xs text-muted-foreground"
            >
              {new Date(n.created_at).toLocaleString(undefined, {
                month: "short",
                day: "numeric",
                year: "numeric",
                hour: "numeric",
                minute: "2-digit",
              })}
            </time>
          </>
        );
        return (
          <li
            key={n.id}
            className={`flex min-w-0 items-start gap-3 p-4 sm:p-5 ${!n.read ? "bg-primary/5" : ""}`}
          >
            <span className="mt-1 flex size-10 shrink-0 items-center justify-center rounded-full border bg-background text-primary">
              <Icon aria-hidden className="size-4" />
            </span>
            <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              {target ? (
                <Link
                  href={target}
                  onClick={() => {
                    if (!n.read) void onRead(n.id);
                    onOpen?.();
                  }}
                  className="block rounded-sm hover:text-primary"
                >
                  {content}
                </Link>
              ) : (
                <div>{content}</div>
              )}
              <div className="mt-2 flex flex-wrap gap-1">
                {!n.read && (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={pending}
                    onClick={() => onRead(n.id)}
                    aria-label={`Mark ${n.title} as read`}
                  >
                    <Check aria-hidden className="mr-1 size-4" />
                    Mark read
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={pending}
                  onClick={() => onDelete(n.id)}
                  aria-label={`Delete ${n.title}`}
                >
                  <Trash2 aria-hidden className="mr-1 size-4" />
                  Delete
                </Button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
