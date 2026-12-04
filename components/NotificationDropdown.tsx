"use client";
import { useState } from "react";
import Link from "next/link";
import * as Popover from "@radix-ui/react-popover";
import { Bell, ArrowUpRight } from "lucide-react";
import { useNotifications } from "@/app/hooks/useNotifications";
import { NotificationList } from "@/components/NotificationList";
import { Button } from "@/components/ui/button";
export function NotificationDropdown() {
  const [open, setOpen] = useState(false);
  const {
    notifications,
    unreadCount,
    pending,
    loading,
    error,
    fetchNotifications,
    fetchUnreadCount,
    markAsRead,
    deleteNotification,
  } = useNotifications();
  return (
    <Popover.Root
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (value) {
          void fetchNotifications();
          void fetchUnreadCount();
        }
      }}
    >
      <Popover.Trigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative min-h-11 min-w-11"
          aria-label={
            unreadCount
              ? `Notifications, ${unreadCount} unread`
              : "Notifications"
          }
        >
          <Bell aria-hidden className="size-5" />
          {unreadCount > 0 && (
            <span
              aria-hidden
              className="absolute right-0 top-0 rounded-full bg-primary px-1.5 text-[10px] leading-5 text-primary-foreground"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={12}
          collisionPadding={12}
          aria-label="Recent notifications"
          className="z-[60] w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border bg-popover text-popover-foreground shadow-xl"
        >
          <div className="border-b px-5 py-4">
            <p className="eyebrow">Your community</p>
            <h2 className="mt-1 text-lg font-semibold">Notifications</h2>
          </div>
          <div className="max-h-[min(60dvh,28rem)] overflow-y-auto">
            {error && (
              <div role="alert" className="p-4 text-sm">
                {error}
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  onClick={() => fetchNotifications()}
                  disabled={loading}
                >
                  Retry notifications
                </Button>
              </div>
            )}
            {loading && !notifications.length ? (
              <p role="status" className="p-6 text-sm">
                Loading notifications...
              </p>
            ) : !error && !notifications.length ? (
              <p className="p-6 text-sm text-muted-foreground">
                No notifications yet. Your community activity will appear here.
              </p>
            ) : null}
            <NotificationList
              items={notifications.slice(0, 5)}
              pending={pending}
              onRead={markAsRead}
              onDelete={deleteNotification}
              onOpen={() => setOpen(false)}
            />
          </div>
          <Link
            href="/notifications"
            onClick={() => setOpen(false)}
            className="flex min-h-12 items-center justify-between border-t px-5 py-3 text-sm font-semibold text-primary hover:bg-accent"
          >
            View all notifications
            <ArrowUpRight aria-hidden className="size-4" />
          </Link>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
