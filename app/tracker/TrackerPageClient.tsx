"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import { toast } from "react-hot-toast";
import Link from "next/link";
import {
  CalendarCheck,
  Plus,
  Check,
  Trash2,
  Loader2,
  Sparkles,
  PenLine,
  ArrowUpRight,
  Lock,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { AuthModal } from "@/components/AuthModal";
import { useBackgroundMode } from "@/contexts/BackgroundContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { aiActionErrorMessage } from "@/lib/ai/messages";
import {
  emptyLog,
  normalizeDailyLog,
  completedHabits,
  localDay,
  type Habit,
  type DailyLog,
} from "@/lib/tracker";
const moods = [
  { value: "great", label: "Great", face: "\u2600" },
  { value: "good", label: "Good", face: "\u25e1" },
  { value: "okay", label: "Okay", face: "\u2014" },
  { value: "tough", label: "Tough", face: "\u2602" },
];

export default function TrackerPage() {
  const { profile, getAccessToken, isLoading } = useAuth();
  const [login, setLogin] = useState(false);
  useBackgroundMode("tracker");
  if (isLoading)
    return (
      <p role="status" className="py-20 text-center">
        Loading your tracker...
      </p>
    );
  if (!profile)
    return (
      <section className="mx-auto max-w-lg space-y-4 py-20 text-center">
        <CalendarCheck aria-hidden className="mx-auto size-12 text-primary" />
        <h1 className="font-display text-4xl font-semibold">
          Make room for the everyday.
        </h1>
        <p className="text-muted-foreground">
          Track small habits, check in with yourself and keep the details worth
          remembering.
        </p>
        <Button onClick={() => setLogin(true)}>Log in</Button>
        <AuthModal
          isOpen={login}
          onClose={() => setLogin(false)}
          returnTo="/tracker"
        />
      </section>
    );
  return (
    <TrackerWorkspace
      key={profile.id}
      owner={profile.id}
      token={getAccessToken}
    />
  );
}
function TrackerWorkspace({
  owner,
  token,
}: {
  owner: string;
  token: () => Promise<string | null>;
}) {
  // Profile refreshes replace the auth callback; keep loaded work and drafts.
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const [day] = useState(() => localDay());
  const [habits, setHabits] = useState<Habit[]>([]);
  const [log, setLog] = useState<DailyLog>(emptyLog);
  const logRef = useRef(log);
  const [title, setTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [operation, setOperation] = useState<string | null>(null);
  const operationRef = useRef(false);
  const [dirty, setDirty] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [draft, setDraft] = useState("");
  const [savedId, setSavedId] = useState<string | null>(null);
  const alive = useRef(true);
  const loadController = useRef<AbortController | null>(null);
  const headers = useCallback(async () => {
    const access = await tokenRef.current();
    if (!access) throw new Error("Please sign in again.");
    if (!alive.current) throw new Error("Page closed");
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${access}`,
    };
  }, []);
  const load = useCallback(async () => {
    loadController.current?.abort();
    const controller = new AbortController();
    loadController.current = controller;
    setLoading(true);
    setLoadError(false);
    try {
      const res = await fetch(
        `/api/habits?${new URLSearchParams({ user_id: owner, date: day })}`,
        {
          credentials: "same-origin",
          cache: "no-store",
          headers: await headers(),
          signal: controller.signal,
        },
      );
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (!alive.current || controller.signal.aborted) return;
      const next = normalizeDailyLog(data.dailyLog);
      setHabits(data.habits ?? []);
      logRef.current = next;
      setLog(next);
      setDirty(false);
    } catch {
      if (alive.current && !controller.signal.aborted) setLoadError(true);
    } finally {
      if (alive.current && !controller.signal.aborted) setLoading(false);
    }
  }, [headers, owner, day]);
  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
      loadController.current?.abort();
    };
  }, [load]);
  useEffect(() => {
    if (!dirty && (!draft || savedId)) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, draft, savedId]);
  const change = (updates: Partial<DailyLog>) => {
    const next = { ...logRef.current, ...updates };
    logRef.current = next;
    setLog(next);
    setDirty(true);
    return next;
  };
  const save = async (updates: Partial<DailyLog> = {}) => {
    if (loading || loadError || savingRef.current) return false;
    const next = change(updates);
    savingRef.current = true;
    setSaving(true);
    setSaveError(false);
    try {
      const res = await fetch("/api/habits", {
        method: "PUT",
        credentials: "same-origin",
        cache: "no-store",
        headers: await headers(),
        body: JSON.stringify({ user_id: owner, date: day, ...next }),
      });
      if (!res.ok) throw new Error();
      if (alive.current) {
        setDirty(false);
        setSaveError(false);
      }
      return true;
    } catch {
      if (alive.current) setSaveError(true);
      return false;
    } finally {
      savingRef.current = false;
      if (alive.current) setSaving(false);
    }
  };
  const run = async (name: string, action: () => Promise<void>) => {
    if (operationRef.current || savingRef.current || loading || loadError)
      return;
    operationRef.current = true;
    setOperation(name);
    try {
      await action();
    } catch (error) {
      if (alive.current)
        toast.error(
          error instanceof Error
            ? error.message
            : "That change could not be saved. Please try again.",
        );
    } finally {
      operationRef.current = false;
      if (alive.current) setOperation(null);
    }
  };
  const addHabit = () =>
    run("add", async () => {
      if (!title.trim()) return;
      const res = await fetch("/api/habits", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: await headers(),
        body: JSON.stringify({ user_id: owner, title: title.trim() }),
      });
      if (!res.ok)
        throw new Error("Habit could not be added. Please try again.");
      const data = await res.json();
      if (alive.current) {
        setHabits((prev) => [...prev, data.habit]);
        setTitle("");
      }
    });
  const remove = (habit: Habit) =>
    run("delete", async () => {
      if (!window.confirm(`Remove "${habit.title}" from your habits?`)) return;
      const res = await fetch(
        `/api/habits?id=${encodeURIComponent(habit.id)}`,
        {
          method: "DELETE",
          credentials: "same-origin",
          cache: "no-store",
          headers: await headers(),
        },
      );
      if (!res.ok)
        throw new Error("Habit could not be removed. Your list is unchanged.");
      if (alive.current)
        setHabits((prev) => prev.filter((h) => h.id !== habit.id));
    });
  const generate = () =>
    run("generate", async () => {
      if (!(await save()))
        throw new Error(
          "Save your check-in successfully before creating a journal draft.",
        );
      const snapshot = logRef.current;
      const completed = habits
        .filter((h) => snapshot.completed_habit_ids.includes(h.id))
        .map((h) => h.title);
      const remaining = habits
        .filter((h) => !snapshot.completed_habit_ids.includes(h.id))
        .map((h) => h.title);
      const prompt = `Write a short personal journal entry for ${day}, using only these facts. Mood: ${snapshot.mood}. Completed habits: ${completed.join(", ") || "None recorded"}. Remaining habits: ${remaining.join(", ") || "None"}. Notes: ${snapshot.notes}. Use first person, no invented details, maximum 150 words.`;
      const res = await fetch("/api/ai/enhance", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: await headers(),
        body: JSON.stringify({ text: prompt, task: "tracker" }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(
          aiActionErrorMessage(
            data,
            "Journal assistance is temporarily unavailable. Your check-in is saved.",
          ),
        );
      if (typeof data.text !== "string" || !data.text.trim())
        throw new Error("No draft was returned. Your check-in is saved.");
      if (alive.current) {
        setDraft(data.text);
        setSavedId(null);
      }
    });
  const saveJournal = () =>
    run("journal", async () => {
      const res = await fetch("/api/journal/save", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: await headers(),
        body: JSON.stringify({
          title: `Daily Log: ${day}`,
          content: draft,
          mood: log.mood,
          story_date: day,
          story_type: "personal_journal",
          is_public: false,
          tags: ["auto-generated", "daily-tracker"],
        }),
      });
      if (!res.ok)
        throw new Error(
          "Journal could not be saved. Your draft is still here; please retry.",
        );
      const data = await res.json();
      if (alive.current) {
        setSavedId(data.data.id);
        toast.success("Private journal saved");
      }
    });
  const busy = loading || !!operation || saving || loadError;
  const count = completedHabits(habits, log);
  const progress = habits.length
    ? Math.round((count / habits.length) * 100)
    : 0;
  return (
    <section className="tracker-workspace">
      <header className="tracker-masthead">
        <div>
          <p className="eyebrow">A little progress, a lasting story</p>
          <h1>Daily Tracker</h1>
          <p>Small habits. Honest check-ins. Your day, remembered.</p>
        </div>
        <div className="tracker-date">
          <CalendarCheck aria-hidden />
          <time dateTime={day}>
            {new Date(`${day}T12:00:00`).toLocaleDateString(undefined, {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
          </time>
        </div>
      </header>
      {loadError && (
        <div role="alert" className="tracker-alert">
          Your tracker could not be loaded. Your existing data has not been
          changed.
          <Button variant="outline" onClick={load}>
            Retry tracker
          </Button>
        </div>
      )}
      <div className="tracker-grid">
        <div className="space-y-6">
          <section className="tracker-panel">
            <header className="tracker-panel-heading">
              <div>
                <p className="eyebrow">One step at a time</p>
                <h2>Daily habits</h2>
              </div>
              <span className="tracker-count">
                {count}
                <span> / {habits.length}</span>
              </span>
            </header>
            <div
              className="tracker-progress"
              role="progressbar"
              aria-label="Daily habit progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
            >
              <span style={{ width: `${progress}%` }} />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {habits.length
                ? `${progress}% complete · Every small step counts.`
                : "Start with one small habit you want to keep."}
            </p>
            {loading ? (
              <p role="status" className="py-10 text-center">
                Loading your day...
              </p>
            ) : !habits.length && !loadError ? (
              <div className="tracker-empty">
                <CalendarCheck aria-hidden />
                <h3>A rhythm that&apos;s yours.</h3>
                <p>
                  Add your first habit below. A walk, a page, a moment to pause.
                </p>
              </div>
            ) : (
              <ul className="tracker-habits">
                {habits.map((h) => (
                  <li key={h.id}>
                    <button
                      type="button"
                      className="tracker-habit"
                      role="checkbox"
                      aria-checked={log.completed_habit_ids.includes(h.id)}
                      disabled={busy}
                      onClick={() => {
                        if (savingRef.current || operationRef.current) return;
                        const completed = new Set(
                          logRef.current.completed_habit_ids,
                        );
                        if (completed.has(h.id)) completed.delete(h.id);
                        else completed.add(h.id);
                        void save({ completed_habit_ids: [...completed] });
                      }}
                    >
                      <span className="tracker-checkbox">
                        {log.completed_habit_ids.includes(h.id) && (
                          <Check aria-hidden />
                        )}
                      </span>
                      <span>{h.title}</span>
                    </button>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={busy}
                      onClick={() => remove(h)}
                      aria-label={`Remove ${h.title}`}
                    >
                      <Trash2 aria-hidden className="size-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <form
              className="mt-5 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void addHabit();
              }}
            >
              <label className="sr-only" htmlFor="new-habit">
                New habit
              </label>
              <Input
                id="new-habit"
                maxLength={200}
                disabled={busy}
                placeholder="A small habit to keep..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <Button
                type="submit"
                disabled={busy || !title.trim()}
                aria-label="Add habit"
              >
                {operation === "add" ? (
                  <Loader2 aria-hidden className="size-4 animate-spin" />
                ) : (
                  <Plus aria-hidden className="size-4" />
                )}
              </Button>
            </form>
          </section>
          <section className="tracker-panel">
            <header className="tracker-panel-heading">
              <div>
                <p className="eyebrow">The details worth keeping</p>
                <h2>A note to yourself</h2>
              </div>
              <PenLine aria-hidden className="size-5 text-primary" />
            </header>
            <label
              htmlFor="daily-notes"
              className="mb-3 block text-sm text-muted-foreground"
            >
              What stood out? What would you like to remember?
            </label>
            <Textarea
              id="daily-notes"
              maxLength={6000}
              rows={7}
              disabled={busy}
              value={log.notes}
              onChange={(e) => change({ notes: e.target.value })}
              onBlur={() => {
                if (dirty && !savingRef.current && !operationRef.current)
                  void save();
              }}
              placeholder="A conversation, a small win, something you're working through..."
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p role="status" className="text-xs text-muted-foreground">
                {saving
                  ? "Saving check-in..."
                  : saveError
                    ? "Not saved. Your changes are still here."
                    : dirty
                      ? "Unsaved changes"
                      : "All changes saved"}
              </p>
              <Button
                variant="outline"
                disabled={busy || !dirty}
                onClick={() => save()}
              >
                Save check-in
              </Button>
            </div>
            {saveError && (
              <p role="alert" className="mt-2 text-sm text-destructive">
                Check your connection and select Save check-in to retry.
              </p>
            )}
          </section>
        </div>
        <aside className="space-y-6">
          <section className="tracker-panel">
            <p className="eyebrow">Pause & check in</p>
            <h2 className="mt-2">How are you feeling?</h2>
            <div className="tracker-moods" role="group" aria-label="Daily mood">
              {moods.map((m) => (
                <button
                  type="button"
                  key={m.value}
                  aria-pressed={log.mood === m.value}
                  disabled={busy}
                  onClick={() => {
                    if (!savingRef.current && !operationRef.current)
                      void save({ mood: m.value });
                  }}
                >
                  <span aria-hidden>{m.face}</span>
                  {m.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              There&apos;s no right answer. This space is for you.
            </p>
          </section>
          <section className="tracker-panel tracker-journal">
            <Sparkles aria-hidden className="size-6 text-primary" />
            <h2>From your day to your story.</h2>
            <p>
              Turn this check-in into a journal draft. Read it, make it yours,
              then choose whether to save.
            </p>
            <Button
              className="mt-4 w-full"
              disabled={busy || !!draft}
              onClick={generate}
            >
              {operation === "generate" ? (
                <>
                  <Loader2 aria-hidden className="mr-2 size-4 animate-spin" />
                  Preparing draft...
                </>
              ) : (
                "Create journal draft"
              )}
            </Button>
            <p className="mt-3 flex items-start gap-2 text-xs">
              <Lock aria-hidden className="mt-0.5 size-3 shrink-0" />
              Optional AI assistance sends this check-in to the configured
              provider only when you ask.
            </p>
            <Link
              href="/record"
              className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary"
            >
              Prefer to write your own?
              <ArrowUpRight aria-hidden className="size-4" />
            </Link>
          </section>
        </aside>
      </div>
      {draft && (
        <section className="tracker-panel space-y-4">
          <p className="eyebrow">Your words, your choice</p>
          <h2>Review your journal draft</h2>
          <p className="text-sm text-muted-foreground">
            AI can miss details. Edit this draft before saving it as a private
            journal.
          </p>
          <label htmlFor="journal-draft" className="sr-only">
            Journal draft
          </label>
          <Textarea
            id="journal-draft"
            rows={8}
            maxLength={20000}
            value={draft}
            disabled={!!operation || !!savedId}
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            {savedId ? (
              <Link
                className="inline-flex min-h-11 items-center gap-2 font-medium text-primary"
                href={`/story/${savedId}`}
              >
                Read your saved journal
                <ArrowUpRight aria-hidden className="size-4" />
              </Link>
            ) : (
              <>
                <Button
                  disabled={!!operation || !draft.trim()}
                  onClick={saveJournal}
                >
                  {operation === "journal"
                    ? "Saving..."
                    : "Save private journal"}
                </Button>
                <Button
                  variant="ghost"
                  disabled={!!operation}
                  onClick={() => {
                    if (window.confirm("Discard this unsaved journal draft..."))
                      setDraft("");
                  }}
                >
                  Discard draft
                </Button>
              </>
            )}
          </div>
        </section>
      )}
    </section>
  );
}
