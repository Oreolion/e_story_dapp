"use client";

import { useState, useMemo, useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../components/AuthProvider";
import { useBackgroundMode } from "@/contexts/BackgroundContext";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { BookOpen, LayoutList, Mic, Search } from "lucide-react";
import { BrandedLoader } from "@/components/ui/branded-loader";
import { toast } from "react-hot-toast";
import { FeedStoryCard, type FeedStory } from "@/components/feed/FeedStoryCard";
import { RecordingInvitation } from "@/components/feed/RecordingInvitation";
import { AuthModal } from "@/components/AuthModal";
import Link from "next/link";
import { apiGet, apiPost } from "@/lib/api";

export default function SocialPage({ home = false }: { home?: boolean }) {
  const { profile, getAccessToken, isLoading: isAuthLoading } = useAuth();
  const viewerKey = profile?.id ?? "anonymous";
  const pathname = usePathname();
  const router = useRouter();
  const params = useSearchParams();
  const qc = useQueryClient();

  // Set background mode for this page
  useBackgroundMode("social");

  // State
  const activeTab = ["feed", "trending", "following"].includes(
    params.get("tab") ?? "",
  )
    ? params.get("tab")!
    : "feed";
  const setActiveTab = (tab: string) =>
    router.replace(`${pathname}?tab=${tab}`, { scroll: false });
  const [authOpen, setAuthOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchQuery.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);
  const filter = `${viewerKey}:${activeTab}:${search}`;
  const [paging, setPaging] = useState<{
    filter: string;
    cursors: (string | null)[];
  }>({ filter: "", cursors: [null] });
  const cursors = paging.filter === filter ? paging.cursors : [null];
  const cursor = cursors[cursors.length - 1];

  // ==============================
  // React Query Data Fetching
  // ==============================

  // 1. Fetch stories feed
  const {
    data: feedData,
    isLoading: isFeedLoading,
    isError: feedError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["stories", "feed", viewerKey, activeTab, search, cursor],
    queryFn: async () => {
      const token = await getAccessToken();
      const query = new URLSearchParams({
        pagination: "cursor",
        limit: "20",
        scope: activeTab === "feed" ? "latest" : activeTab,
        q: search,
      });
      if (cursor) query.set("cursor", cursor);
      return apiGet<{ stories: FeedStory[]; nextCursor: string | null }>(
        token,
        `/api/stories/feed?${query}`,
      );
    },
    enabled: !isAuthLoading && (activeTab !== "following" || !!profile),
    staleTime: 30_000,
  });

  const rawStories = feedData?.stories || [];

  // 2. Batch follow status (dependent on stories)
  const authorIds = useMemo(
    () =>
      [
        ...new Set(rawStories.map((s) => s.author?.id).filter(Boolean)),
      ] as string[],
    [rawStories],
  );

  const { data: followData } = useQuery({
    queryKey: ["social", "follow", "batch", viewerKey, authorIds],
    queryFn: async () => {
      if (authorIds.length === 0) return { following: {} };
      const token = await getAccessToken();
      return apiGet<{ following: Record<string, boolean> }>(
        token,
        `/api/social/follow?followed_ids=${authorIds.join(",")}`,
      );
    },
    enabled: authorIds.length > 0 && !isAuthLoading && !!profile,
    staleTime: 10_000,
  });

  // 3. Batch like status (dependent on stories)
  const storyIds = useMemo(() => rawStories.map((s) => s.id), [rawStories]);

  const { data: likeData } = useQuery({
    queryKey: ["social", "like", "batch", viewerKey, storyIds],
    queryFn: async () => {
      if (storyIds.length === 0) return { liked: {} };
      const token = await getAccessToken();
      return apiGet<{ liked: Record<string, boolean> }>(
        token,
        `/api/social/like/status?story_ids=${storyIds.join(",")}`,
      );
    },
    enabled: storyIds.length > 0 && !isAuthLoading && !!profile,
    staleTime: 10_000,
  });

  const stories = rawStories.filter((story) => story.author);

  // ==============================
  // Mutations (Like / Follow)
  // ==============================

  const likeMutation = useMutation({
    mutationFn: async (storyId: string) => {
      const token = await getAccessToken();
      return apiPost<{
        success: boolean;
        data: { isLiked: boolean; totalLikes: number };
      }>(token, "/api/social/like", { storyId });
    },
    onMutate: async (storyId) => {
      await qc.cancelQueries({ queryKey: ["social", "like", "batch"] });
      const previous = qc.getQueryData<{ liked: Record<string, boolean> }>([
        "social",
        "like",
        "batch",
        viewerKey,
        storyIds,
      ]);

      qc.setQueryData(
        ["social", "like", "batch", viewerKey, storyIds],
        (old: any) => {
          if (!old) return old;
          return {
            ...old,
            liked: { ...old.liked, [storyId]: !old.liked?.[storyId] },
          };
        },
      );

      return { previous };
    },
    onError: (_err, _storyId, context) => {
      if (context?.previous) {
        qc.setQueryData(
          ["social", "like", "batch", viewerKey, storyIds],
          context.previous,
        );
      }
      toast.error("Like action failed");
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["social", "like", "batch"] });
      qc.invalidateQueries({ queryKey: ["stories", "feed"] });
    },
  });

  const followMutation = useMutation({
    mutationFn: async (authorId: string) => {
      const token = await getAccessToken();
      return apiPost<{
        isFollowing: boolean;
        followers_count: number;
      }>(token, "/api/social/follow", { followed_id: authorId });
    },
    onMutate: async (authorId) => {
      await qc.cancelQueries({ queryKey: ["social", "follow", "batch"] });
      const previous = qc.getQueryData<{
        following: Record<string, boolean>;
      }>(["social", "follow", "batch", viewerKey, authorIds]);

      qc.setQueryData(
        ["social", "follow", "batch", viewerKey, authorIds],
        (old: any) => {
          if (!old) return old;
          return {
            ...old,
            following: {
              ...old.following,
              [authorId]: !old.following?.[authorId],
            },
          };
        },
      );

      return { previous };
    },
    onError: (_err, _authorId, context) => {
      if (context?.previous) {
        qc.setQueryData(
          ["social", "follow", "batch", viewerKey, authorIds],
          context.previous,
        );
      }
      toast.error("Follow action failed");
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["social", "follow", "batch"] });
      qc.invalidateQueries({
        queryKey: ["stories", "feed", viewerKey, "following"],
      });
    },
  });

  // ==============================
  // Event Handlers
  // ==============================

  const handleLike = (id: string) => {
    if (!profile) return setAuthOpen(true);
    likeMutation.mutate(id);
  };
  const handleFollow = (id: string) => {
    if (!profile) return setAuthOpen(true);
    if (id) followMutation.mutate(id);
  };
  const isLoading = isFeedLoading || isAuthLoading;
  return (
    <div
      className="anthology"
      data-density={compact ? "compact" : "comfortable"}
    >
      <header className="feed-masthead">
        <div className="feed-masthead-copy">
          <p className="eyebrow">
            {home ? "Your storytelling space" : "The eStories community"}
          </p>
          <h1>
            {home
              ? profile?.name
                ? `Welcome back, ${profile.name}.`
                : "Welcome back."
              : "Discover Stories"}
          </h1>
          <p>
            {home
              ? "Find a new perspective, or put your own into words."
              : "Explore narratives from storytellers preserving what matters."}
          </p>
        </div>
        <div className="feed-masthead-actions">
          <Button asChild>
            <Link href="/record">
              <Mic aria-hidden="true" />
              Create a story
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/library">Open archive</Link>
          </Button>
        </div>
      </header>
      <div className="feed-layout">
        <section
          className="feed-reading-column"
          aria-label={home ? "Your story feed" : "Discover stories"}
        >
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <div className="feed-toolbar">
              <TabsList className="feed-tabs">
                <TabsTrigger value="feed">Latest</TabsTrigger>
                <TabsTrigger value="trending">Trending</TabsTrigger>
                <TabsTrigger value="following">Following</TabsTrigger>
              </TabsList>
              <div className="feed-tools">
                <div className="feed-search">
                  <Search aria-hidden="true" />
                  <Input
                    type="search"
                    aria-label="Search stories"
                    maxLength={80}
                    placeholder="Find a story…"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className="feed-density"
                  aria-pressed={compact}
                  aria-label={
                    compact ? "Use comfortable cards" : "Use compact cards"
                  }
                  title={
                    compact ? "Use comfortable cards" : "Use compact cards"
                  }
                  onClick={() => setCompact((current) => !current)}
                >
                  <LayoutList aria-hidden="true" />
                </button>
              </div>
            </div>
            <TabsContent
              value={activeTab}
              className="feed-panel"
              aria-busy={isFetching}
            >
              {isLoading ? (
                <div className="feed-loading">
                  <BrandedLoader size="sm" message="Loading stories…" />
                  <div className="feed-skeleton" aria-hidden="true" />
                  <div className="feed-skeleton" aria-hidden="true" />
                </div>
              ) : feedError ? (
                <div role="alert" className="feed-empty">
                  <h2>Stories are temporarily unavailable</h2>
                  <p>
                    Try loading the feed again. Your archive is available
                    separately.
                  </p>
                  <Button variant="outline" onClick={() => refetch()}>
                    Retry feed
                  </Button>
                </div>
              ) : activeTab === "following" && !profile ? (
                <div className="feed-empty">
                  <h2>Stories from people you follow</h2>
                  <p>Log in to see stories from people you follow.</p>
                  <Button onClick={() => setAuthOpen(true)}>Log in</Button>
                </div>
              ) : stories.length ? (
                <div className="feed-story-list">
                  {stories.map((story) => (
                    <FeedStoryCard
                      key={story.id}
                      story={story}
                      isLiked={likeData?.liked[story.id] ?? false}
                      isFollowing={
                        followData?.following[story.author?.id ?? ""] ?? false
                      }
                      canFollow={
                        !!story.author?.id && story.author.id !== profile?.id
                      }
                      likePending={likeMutation.isPending}
                      followPending={followMutation.isPending}
                      onLike={() => handleLike(story.id)}
                      onFollow={() => handleFollow(story.author?.id ?? "")}
                    />
                  ))}
                </div>
              ) : (
                <div className="feed-empty">
                  <BookOpen aria-hidden="true" />
                  <h2>No stories found</h2>
                  <p>
                    {search
                      ? "Try different words from the title or story."
                      : activeTab === "following"
                        ? "Follow a writer in Discover to find their next story here."
                        : "A quiet moment is a good place to begin."}
                  </p>
                  {search ? (
                    <Button
                      variant="outline"
                      onClick={() => setSearchQuery("")}
                    >
                      Clear search
                    </Button>
                  ) : (
                    <Button asChild variant="outline">
                      <Link
                        href={activeTab === "following" ? "/social" : "/record"}
                      >
                        {activeTab === "following"
                          ? "Discover writers"
                          : "Create a story"}
                      </Link>
                    </Button>
                  )}
                </div>
              )}
              <nav aria-label="Feed pages" className="feed-pagination">
                <Button
                  variant="outline"
                  disabled={cursors.length < 2 || isFetching}
                  onClick={() =>
                    setPaging({ filter, cursors: cursors.slice(0, -1) })
                  }
                >
                  Previous stories
                </Button>
                <span role="status" className="feed-page-status">
                  Page {cursors.length}
                  {isFetching ? " · Loading…" : ""}
                </span>
                <Button
                  variant="outline"
                  disabled={!feedData?.nextCursor || isFetching || feedError}
                  onClick={() =>
                    setPaging({
                      filter,
                      cursors: [...cursors, feedData!.nextCursor],
                    })
                  }
                >
                  Next stories
                </Button>
              </nav>
            </TabsContent>
          </Tabs>
        </section>
        <RecordingInvitation />
      </div>
      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        returnTo={`${pathname}?tab=${activeTab}`}
      />
    </div>
  );
}
