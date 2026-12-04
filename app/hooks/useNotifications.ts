import { useEffect, useState, useCallback, useRef } from "react";
import { toast } from "react-hot-toast";
import { useAuth } from "@/components/AuthProvider";

export interface Notification {
  id: string;
  user_id: string;
  type:
    | "like"
    | "comment"
    | "tip"
    | "follow"
    | "book_published"
    | "story_mentioned"
    | "subscription";
  title: string;
  message: string;
  related_user_id?: string;
  story_id?: string;
  link?: string;
  read: boolean;
  created_at: string;
  metadata?: Record<string, unknown>;
}
interface FetchNotificationsParams {
  limit?: number;
  offset?: number;
  unreadOnly?: boolean;
}
type Change = {
  owner: string;
  action: "read" | "readAll" | "delete" | "deleteAll";
  id?: string;
};
const CHANGE = "estories-notifications-change";

export function useNotifications(onlyUnread = false) {
  const { getAccessToken, profile, isLoading: isAuthLoading } = useAuth();
  // Use fresh credentials without resetting pagination on same-owner refresh.
  const tokenRef = useRef(getAccessToken);
  tokenRef.current = getAccessToken;
  const owner = isAuthLoading ? null : (profile?.id ?? null);
  const ownerRef = useRef(owner);
  ownerRef.current = owner;
  const [state, setState] = useState<{
    owner: string | null;
    items: Notification[];
    unread: number;
    hasMore: boolean;
  }>({ owner, items: [], unread: 0, hasMore: false });
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);

  const fetchUnreadCount = useCallback(async () => {
    if (!owner) return;
    const generation = requestRef.current;
    try {
      const token = await tokenRef.current();
      if (!token || ownerRef.current !== owner) return;
      const res = await fetch("/api/notifications?count=true", {
        credentials: "same-origin",
        cache: "no-store",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (
        data.success &&
        ownerRef.current === owner &&
        generation === requestRef.current
      )
        setState((prev) =>
          prev.owner === owner ? { ...prev, unread: data.unreadCount } : prev,
        );
    } catch {
      /* The list has its own retryable error state. */
    }
  }, [owner]);

  const fetchNotifications = useCallback(
    async ({
      limit = 20,
      offset = 0,
      unreadOnly = onlyUnread,
    }: FetchNotificationsParams = {}) => {
      if (!owner) return;
      const request = ++requestRef.current;
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      setLoading(true);
      setError(null);
      try {
        const token = await tokenRef.current();
        if (!token)
          throw new Error("Please sign in again to load notifications.");
        if (controller.signal.aborted || ownerRef.current !== owner) return;
        const query = new URLSearchParams({
          limit: String(limit),
          offset: String(offset),
          unreadOnly: String(unreadOnly),
        });
        const res = await fetch(`/api/notifications?${query}`, {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok)
          throw new Error(
            "Notifications could not be loaded. Please try again.",
          );
        const data = await res.json();
        if (!data.success || !Array.isArray(data.data))
          throw new Error(
            "Notifications could not be loaded. Please try again.",
          );
        if (request !== requestRef.current || ownerRef.current !== owner)
          return;
        setState((prev) => {
          const items =
            offset === 0 || prev.owner !== owner
              ? data.data
              : [...prev.items, ...data.data];
          return {
            owner,
            unread: prev.owner === owner ? prev.unread : 0,
            items: [
              ...new Map<string, Notification>(
                items.map((n: Notification) => [n.id, n]),
              ).values(),
            ],
            hasMore: !!data.pagination?.hasMore,
          };
        });
      } catch {
        if (
          !controller.signal.aborted &&
          request === requestRef.current &&
          ownerRef.current === owner
        )
          setError("Notifications could not be loaded. Please try again.");
      } finally {
        if (request === requestRef.current && ownerRef.current === owner)
          setLoading(false);
      }
    },
    [owner, onlyUnread],
  );

  const mutate = useCallback(
    async (action: Change["action"], id?: string) => {
      if (!owner || pendingRef.current) return;
      pendingRef.current = true;
      setPending(true);
      setError(null);
      try {
        const token = await tokenRef.current();
        if (!token) throw new Error();
        if (ownerRef.current !== owner) return;
        const res = await fetch("/api/notifications", {
          method: action.startsWith("delete") ? "DELETE" : "PUT",
          credentials: "same-origin",
          cache: "no-store",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(
            action === "readAll"
              ? { markAllAsRead: true }
              : action === "deleteAll"
                ? { deleteAll: true }
                : { notificationId: id },
          ),
        });
        if (!res.ok || !(await res.json()).success) throw new Error();
        if (ownerRef.current === owner)
          window.dispatchEvent(
            new CustomEvent<Change>(CHANGE, { detail: { owner, action, id } }),
          );
      } catch {
        if (ownerRef.current === owner) {
          setError("That change could not be saved. Please try again.");
          toast.error("Notification update failed. Please try again.");
        }
      } finally {
        pendingRef.current = false;
        setPending(false);
      }
    },
    [owner],
  );

  useEffect(() => {
    setState({ owner, items: [], unread: 0, hasMore: false });
    setError(null);
    setLoading(!!owner);
    if (!owner) return;
    void fetchNotifications();
    void fetchUnreadCount();
    const change = (event: Event) => {
      const update = (event as CustomEvent<Change>).detail;
      if (update.owner !== owner) return;
      // Invalidate a list response taken before the mutation.
      ++requestRef.current;
      controllerRef.current?.abort();
      setLoading(false);
      setState((prev) => {
        if (prev.owner !== owner) return prev;
        const items =
          update.action === "deleteAll"
            ? []
            : update.action === "delete"
              ? prev.items.filter((n) => n.id !== update.id)
              : prev.items.map((n) =>
                  update.action === "readAll" || n.id === update.id
                    ? { ...n, read: true }
                    : n,
                );
        return {
          ...prev,
          items: onlyUnread ? items.filter((n) => !n.read) : items,
          unread: update.action.endsWith("All") ? 0 : prev.unread,
          hasMore: update.action === "deleteAll" ? false : prev.hasMore,
        };
      });
      void fetchUnreadCount();
    };
    window.addEventListener(CHANGE, change);
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") void fetchUnreadCount();
    }, 30000);
    return () => {
      ++requestRef.current;
      controllerRef.current?.abort();
      clearInterval(poll);
      window.removeEventListener(CHANGE, change);
    };
  }, [owner, fetchNotifications, fetchUnreadCount, onlyUnread]);

  return {
    notifications: state.owner === owner ? state.items : [],
    unreadCount: state.owner === owner ? state.unread : 0,
    hasMore: state.owner === owner && state.hasMore,
    loading,
    pending,
    error,
    fetchNotifications,
    fetchUnreadCount,
    markAsRead: (id: string) => mutate("read", id),
    markAllAsRead: () => mutate("readAll"),
    deleteNotification: (id: string) => mutate("delete", id),
    deleteAllNotifications: () => mutate("deleteAll"),
  };
}
