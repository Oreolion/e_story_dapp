"use client";
import { useState } from "react";
import { Bell, CheckCheck, Trash2, Loader2, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useNotifications } from "@/app/hooks/useNotifications";
import { useAuth } from "@/components/AuthProvider";
import { AuthModal } from "@/components/AuthModal";
import { NotificationList } from "@/components/NotificationList";
import { Button } from "@/components/ui/button";
export default function NotificationsPageClient() {
  const { profile, isLoading } = useAuth();
  const [unread, setUnread] = useState(false);
  const [login, setLogin] = useState(false);
  const {
    notifications,
    unreadCount,
    loading,
    error,
    pending,
    hasMore,
    fetchNotifications,
    fetchUnreadCount,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    deleteAllNotifications,
  } = useNotifications(unread);
  if (isLoading)
    return (
      <p role="status" className="py-20 text-center">
        Loading your activity...
      </p>
    );
  if (!profile)
    return (
      <section className="mx-auto max-w-lg space-y-4 py-20 text-center">
        <Bell aria-hidden className="mx-auto size-10 text-primary" />
        <h1 className="text-3xl font-semibold">Your activity, in one place.</h1>
        <p className="text-muted-foreground">
          Log in to read replies, follows and updates from your community.
        </p>
        <Button onClick={() => setLogin(true)}>Log in</Button>
        <AuthModal
          isOpen={login}
          onClose={() => setLogin(false)}
          returnTo="/notifications"
        />
      </section>
    );
  return (
    <section className="mx-auto max-w-3xl space-y-6 pb-8">
      <Link
        href="/home"
        className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-primary"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Back to feed
      </Link>
      <header className="space-y-4 border-b pb-6">
        <p className="eyebrow">The conversation continues</p>
        <h1 className="font-display text-4xl font-semibold sm:text-5xl">
          Notifications
        </h1>
        <p className="text-muted-foreground">
          Replies, new connections and the stories that bring you together.
        </p>
        <p className="text-sm font-medium" role="status">
          {unreadCount
            ? `${unreadCount} unread notifications`
            : "Your latest community updates"}
        </p>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex gap-1 rounded-full border bg-muted/40 p-1"
          role="group"
          aria-label="Notification filter"
        >
          {[false, true].map((value) => (
            <Button
              key={String(value)}
              variant={unread === value ? "default" : "ghost"}
              className="rounded-full"
              disabled={pending}
              aria-pressed={unread === value}
              onClick={() => setUnread(value)}
            >
              {value ? "Unread" : "All activity"}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1">
          <Button
            variant="ghost"
            disabled={loading || pending}
            onClick={() => {
              void fetchNotifications();
              void fetchUnreadCount();
            }}
          >
            Refresh activity
          </Button>
          <Button
            variant="ghost"
            disabled={pending || !unreadCount}
            onClick={markAllAsRead}
          >
            <CheckCheck aria-hidden className="mr-2 size-4" />
            Mark all read
          </Button>
          <Button
            variant="ghost"
            disabled={pending || !notifications.length}
            onClick={() => {
              if (
                window.confirm(
                  "Delete all notifications... This cannot be undone.",
                )
              )
                void deleteAllNotifications();
            }}
          >
            <Trash2 aria-hidden className="mr-2 size-4" />
            Clear all
          </Button>
        </div>
      </div>
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 p-4 text-sm"
        >
          {error}
          <Button
            className="ml-2"
            variant="outline"
            disabled={loading}
            onClick={() => fetchNotifications()}
          >
            Retry notifications
          </Button>
        </div>
      )}
      <div
        className="overflow-hidden rounded-2xl border bg-card shadow-sm"
        aria-busy={loading}
      >
        {loading && !notifications.length ? (
          <p
            role="status"
            className="flex items-center justify-center gap-2 py-16"
          >
            <Loader2 aria-hidden className="size-5 animate-spin" />
            Loading notifications...
          </p>
        ) : !notifications.length && !error ? (
          <div className="space-y-3 px-6 py-16 text-center">
            <Bell aria-hidden className="mx-auto size-10 text-primary/60" />
            <h2 className="text-xl font-semibold">
              {unread ? "Nothing unread" : "Your next conversation starts here"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {unread
                ? "You've read your latest updates. View all activity to revisit them."
                : "When people follow you, reply or react to a story, you'll find it here."}
            </p>
            <Link
              href={unread ? "/notifications" : "/social"}
              onClick={(e) => {
                if (unread) {
                  e.preventDefault();
                  setUnread(false);
                }
              }}
              className="inline-flex min-h-11 items-center font-medium text-primary"
            >
              {unread ? "View all activity" : "Discover stories"}
            </Link>
          </div>
        ) : (
          <NotificationList
            items={notifications}
            pending={pending}
            onRead={markAsRead}
            onDelete={deleteNotification}
          />
        )}
      </div>
      {hasMore && (
        <div className="text-center">
          <Button
            variant="outline"
            disabled={loading || pending}
            onClick={() => fetchNotifications({ offset: notifications.length })}
          >
            {loading ? "Loading..." : "Load more notifications"}
          </Button>
        </div>
      )}
    </section>
  );
}
