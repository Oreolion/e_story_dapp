import { safeDestination } from "@/lib/auth/navigation";

export function notificationTarget(item: {
  link?: string;
  story_id?: string;
}): string | null {
  const target = safeDestination(item.link);
  if (target) return target;
  return item.story_id && /^[a-zA-Z0-9_-]{1,80}$/.test(item.story_id)
    ? `/story/${item.story_id}`
    : null;
}
