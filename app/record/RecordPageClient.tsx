"use client";
import { RecorderControl } from "@/components/record/RecorderControl";
import { RecordedAudioPreview } from "@/components/record/RecordedAudioPreview";
import { GuidedInterview } from "@/components/story/GuidedInterview";
import { AuthModal } from "@/components/AuthModal";
import { z } from "zod";
import { appendInterviewTurns } from "@/lib/story/interview";
import { AI_SETUP_MESSAGE, aiActionErrorMessage } from "@/lib/ai/messages";

import { useState, useRef, useEffect, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";

// Relative paths (Preserving your working structure)
import { useApp } from "../../components/Provider";
import { useAuth } from "../../components/AuthProvider";
import { useParentStory } from "@/lib/queries/hooks";
import { ipfsService } from "../../app/utils/ipfsService";
import { useBackgroundMode } from "@/contexts/BackgroundContext";
import { STORY_TYPES, type StoryType } from "@/app/types";
import { trackCustomEvent } from "@/lib/meta-pixel";

// Vault — local encrypted storage (optional, non-blocking)
import {
  isVaultSetup as checkVaultSetup,
  isVaultUnlocked as checkVaultUnlocked,
  getDEK,
  encryptString,
  getVaultDb,
  type LocalStoryRecord,
} from "@/lib/vault";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label"; // Added Label for better UX
import {
  Mic,
  Save,
  Wand2,
  FileText,
  Loader2,
  PlayCircle,
  StopCircle,
  Globe,
  Calendar as CalendarIcon, // Renamed to avoid conflict
  Lock, // NEW: For Private icon
  Unlock, // NEW: For Public icon
  Undo2,
  BookOpen,
  Landmark,
  Globe2,
  Users,
  Feather,
  CheckCircle2,
  MessagesSquare,
  ArrowDown,
} from "lucide-react";

const STORY_TYPE_ICONS: Record<
  string,
  React.ComponentType<{ className?: string }>
> = {
  BookOpen,
  Landmark,
  Globe2,
  Users,
  Feather,
};

const STORY_TYPE_COLORS: Record<
  string,
  { bg: string; border: string; text: string }
> = {
  memory: {
    bg: "bg-[hsl(var(--memory-500)/0.12)]",
    border: "border-[hsl(var(--memory-500)/0.4)]",
    text: "text-[hsl(var(--memory-600))] dark:text-[hsl(var(--memory-400))]",
  },
  story: {
    bg: "bg-[hsl(var(--story-500)/0.12)]",
    border: "border-[hsl(var(--story-500)/0.4)]",
    text: "text-[hsl(var(--story-600))] dark:text-[hsl(var(--story-400))]",
  },
  insight: {
    bg: "bg-[hsl(var(--insight-500)/0.12)]",
    border: "border-[hsl(var(--insight-500)/0.4)]",
    text: "text-[hsl(var(--insight-600))] dark:text-[hsl(var(--insight-400))]",
  },
  growth: {
    bg: "bg-[hsl(var(--growth-500)/0.12)]",
    border: "border-[hsl(var(--growth-500)/0.4)]",
    text: "text-[hsl(var(--growth-600))] dark:text-[hsl(var(--growth-400))]",
  },
  rose: {
    bg: "bg-rose-500/12",
    border: "border-rose-500/40",
    text: "text-rose-600 dark:text-rose-400",
  },
};

export default function RecordPage() {
  const { profile } = useAuth();
  const params = useSearchParams();
  return (
    <RecordStudio
      key={`${profile?.id ?? "anonymous"}:${params.get("parentId") ?? "new"}`}
    />
  );
}
function RecordStudio() {
  const { isConnected } = useApp();
  const { profile: authInfo } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const parentStoryId = searchParams.get("parentId");

  // Set background mode for this page
  useBackgroundMode("record");

  const [captureMode, setCaptureMode] = useState<"monologue" | "interview">(
    "monologue",
  );
  const [showLogin, setShowLogin] = useState(false);
  const [interviewBusy, setInterviewBusy] = useState(false);
  const [captureError, setCaptureError] = useState("");
  const [draftStatus, setDraftStatus] = useState<
    "empty" | "pending" | "saved" | "unavailable"
  >("empty");
  const [draftRecovered, setDraftRecovered] = useState(false);
  const [requestingMicrophone, setRequestingMicrophone] = useState(false);
  // State Management
  const [isRecording, setIsRecording] = useState(false);
  const [transcribedText, setTranscribedText] = useState("");
  const [entryTitle, setEntryTitle] = useState("");
  // Story Type
  const [storyType, setStoryType] = useState<StoryType>("personal_journal");

  // Visibility State
  const [isPublic, setIsPublic] = useState(false); // Default to Private

  // NEW: Date Selection for Backdating (Defaults to Today)
  const [storyDate, setStoryDate] = useState(
    new Date().toISOString().split("T")[0],
  );

  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isPlayingTTS, setIsPlayingTTS] = useState(false);
  const [preEnhanceText, setPreEnhanceText] = useState<string | null>(null);

  // Derived: anything in-flight blocks the mic button
  const isBusy =
    isTranscribing || isEnhancing || isSaving || requestingMicrophone;
  const editorBusy = isBusy || isRecording || interviewBusy;

  // Refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const durationIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const mountedRef = useRef(true);
  const startingRecordingRef = useRef(false);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const savingRef = useRef(false);
  const speechRef = useRef<SpeechSynthesisUtterance | null>(null);

  // Use centralized auth token from AuthProvider
  const { getAccessToken } = useAuth();

  // Account-scoped drafts prevent sharing text between accounts on one device.
  // Retain the old unassigned key for manual recovery, never auto-import it.
  const DRAFT_KEY = authInfo
    ? `estories_record_v2:${authInfo.id}:${parentStoryId ?? "new"}`
    : null;
  const [draftReady, setDraftReady] = useState(false);
  const draftLoadFailed = useRef(false);
  useEffect(() => {
    try {
      const raw = DRAFT_KEY && sessionStorage.getItem(DRAFT_KEY);
      if (raw) {
        const draft = z
          .object({
            transcribedText: z.string().max(50000),
            entryTitle: z.string().max(500),
            storyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            isPublic: z.boolean(),
            storyType: z
              .string()
              .refine((value) =>
                STORY_TYPES.some((type) => type.value === value),
              ),
          })
          .parse(JSON.parse(raw));
        setTranscribedText(draft.transcribedText);
        setEntryTitle(draft.entryTitle);
        setStoryDate(draft.storyDate);
        setIsPublic(draft.isPublic);
        setStoryType(draft.storyType as StoryType);
        setDraftRecovered(
          !!draft.transcribedText.trim() || !!draft.entryTitle.trim(),
        );
      }
    } catch {
      draftLoadFailed.current = true;
      setDraftStatus("unavailable");
    }
    setDraftReady(true);
  }, [DRAFT_KEY]);
  const saveDraft = useCallback(
    (report = true) => {
      if (!DRAFT_KEY || !draftReady) return;
      if (
        draftLoadFailed.current &&
        !transcribedText.trim() &&
        !entryTitle.trim()
      )
        return;
      try {
        if (!transcribedText.trim() && !entryTitle.trim())
          sessionStorage.removeItem(DRAFT_KEY);
        else
          sessionStorage.setItem(
            DRAFT_KEY,
            JSON.stringify({
              transcribedText,
              entryTitle,
              storyDate,
              isPublic,
              storyType,
            }),
          );
        draftLoadFailed.current = false;
        if (report)
          setDraftStatus(
            transcribedText.trim() || entryTitle.trim() ? "saved" : "empty",
          );
      } catch {
        if (report) setDraftStatus("unavailable");
      }
    },
    [
      DRAFT_KEY,
      draftReady,
      transcribedText,
      entryTitle,
      storyDate,
      isPublic,
      storyType,
    ],
  );
  useEffect(() => {
    if (
      draftReady &&
      DRAFT_KEY &&
      (transcribedText.trim() || entryTitle.trim())
    )
      setDraftStatus("pending");
    const timer = setTimeout(() => saveDraft(), 500);
    return () => clearTimeout(timer);
  }, [saveDraft, draftReady, DRAFT_KEY, transcribedText, entryTitle]);
  const flushDraft = useRef(() => {});
  flushDraft.current = () => saveDraft(false);
  useEffect(() => {
    const flush = () => flushDraft.current();
    const onVisibility = () => {
      if (document.hidden) flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
      flush();
    };
  }, []);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const capture = mediaRecorderRef.current;
      if (capture) {
        capture.onstop = null;
        if (capture.state === "recording") capture.stop();
        capture.stream?.getTracks().forEach((track) => track.stop());
      }
      if (durationIntervalRef.current)
        clearInterval(durationIntervalRef.current);
      recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
      if (speechRef.current) window.speechSynthesis?.cancel();
    };
  }, []);

  // Fetch parent story title when continuing a story
  const { data: parentStory } = useParentStory(parentStoryId);
  const parentStoryTitle = parentStory?.title || null;

  // Helper to build auth headers from centralized token
  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    const token = await getAccessToken();
    if (!mountedRef.current) throw new Error("Account or page changed");
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  // --- 1. Recording Logic ---
  const startRecording = async () => {
    if (startingRecordingRef.current || isRecording || isBusy) return;
    startingRecordingRef.current = true;
    setRequestingMicrophone(true);
    setCaptureError("");
    try {
      if (
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
      )
        throw new Error("Recording unavailable");
      if (speechRef.current) {
        window.speechSynthesis?.cancel();
        setIsPlayingTTS(false);
        speechRef.current = null;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 16000,
        },
      });

      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      recordingStreamRef.current = stream;

      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      const chunks: Blob[] = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };

      mediaRecorder.onstop = async () => {
        const blob = new Blob(chunks, { type: "audio/webm" });
        setAudioBlob(blob);
        stream.getTracks().forEach((track) => track.stop());
        if (mountedRef.current) handleTranscribe(blob);
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingDuration(0);
      durationIntervalRef.current = setInterval(
        () => setRecordingDuration((prev) => prev + 1),
        1000,
      );
      toast.success("Recording started");
    } catch (error) {
      recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
      recordingStreamRef.current = null;
      if (mountedRef.current)
        setCaptureError(
          "Microphone access is unavailable. Check your browser permission, or type your story below.",
        );
      console.error("Error starting recording:", error);
      toast.error("Failed to access microphone.");
    } finally {
      startingRecordingRef.current = false;
      if (mountedRef.current) setRequestingMicrophone(false);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (durationIntervalRef.current)
        clearInterval(durationIntervalRef.current);
      durationIntervalRef.current = null;
      toast.success("Recording stopped. Processing...");
    }
  };

  // --- 2. AI Transcription ---
  const handleTranscribe = async (blob: Blob) => {
    setIsTranscribing(true);
    try {
      const authHeaders = await getAuthHeaders();
      if (!authHeaders.Authorization) {
        setIsTranscribing(false);
        toast.error("Please sign in to transcribe audio.");
        return;
      }

      const formData = new FormData();
      formData.append("file", blob);

      const promise = fetch("/api/ai/transcribe", {
        method: "POST",
        headers: { ...authHeaders },
        body: formData,
      }).then(async (res) => {
        const data = await res
          .json()
          .catch(() => ({ error: "Invalid server response" }));
        if (!res.ok) {
          throw new Error(data.error || `Transcription failed (${res.status})`);
        }
        if (!data.text) {
          throw new Error(
            "Transcription returned empty text. Please try again.",
          );
        }
        return data.text as string;
      });

      toast.promise(promise, {
        loading: "AI is transcribing...",
        success: (text) => {
          setTranscribedText((prev) => (prev ? prev + " " + text : text));
          if (!entryTitle) {
            const dateObj = new Date(storyDate);
            setEntryTitle(`Story Entry - ${dateObj.toLocaleDateString()}`);
          }
          setIsTranscribing(false);
          return "Transcription complete!";
        },
        error: (err) => {
          setIsTranscribing(false);
          console.error("[RECORD] Transcription error:", err);
          return err?.message || "Failed to transcribe audio.";
        },
      });
    } catch (err) {
      setIsTranscribing(false);
      console.error("[RECORD] Transcription setup error:", err);
      toast.error("Failed to start transcription.");
    }
  };

  // --- 3. AI Enhancement ---
  const enhanceText = async () => {
    if (!transcribedText.trim()) return;
    setIsEnhancing(true);
    setPreEnhanceText(transcribedText); // Save original for revert

    try {
      const authHeaders = await getAuthHeaders();
      const promise = fetch("/api/ai/enhance", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({ text: transcribedText }),
      }).then(async (res) => {
        if (!res.ok) {
          const err = await res.json();
          throw new Error(aiActionErrorMessage(err, "Enhancement failed"));
        }
        const data = await res.json();
        return data.text;
      });

      toast.promise(promise, {
        loading: "Polishing story...",
        success: (enhanced) => {
          setTranscribedText(enhanced);
          setIsEnhancing(false);
          return "Story enhanced! You can revert if you prefer the original.";
        },
        error: (err) => {
          setPreEnhanceText(null);
          setIsEnhancing(false);
          return err instanceof Error && err.message === AI_SETUP_MESSAGE
            ? AI_SETUP_MESSAGE
            : "Failed to enhance text.";
        },
      });
    } catch (err) {
      setPreEnhanceText(null);
      setIsEnhancing(false);
      console.error("Enhancement setup error:", err);
      toast.error("Failed to start enhancement.");
    }
  };

  const revertEnhancement = () => {
    if (preEnhanceText) {
      setTranscribedText(preEnhanceText);
      setPreEnhanceText(null);
      toast.success("Reverted to original text.");
    }
  };

  // --- 4. Text-to-Speech ---
  const toggleTTS = () => {
    if (
      !window.speechSynthesis ||
      typeof SpeechSynthesisUtterance === "undefined"
    ) {
      toast.error("Read aloud is unavailable in this browser.");
      return;
    }
    if (isPlayingTTS) {
      window.speechSynthesis.cancel();
      setIsPlayingTTS(false);
    } else {
      if (!transcribedText.trim()) return;
      const utterance = new SpeechSynthesisUtterance(transcribedText);
      speechRef.current = utterance;
      utterance.onend = utterance.onerror = () => {
        speechRef.current = null;
        if (mountedRef.current) setIsPlayingTTS(false);
      };
      window.speechSynthesis.speak(utterance);
      setIsPlayingTTS(true);
    }
  };

  // --- 5. Save Logic (IPFS + Supabase + Backdating) ---
  const saveEntry = async () => {
    if (savingRef.current || editorBusy) return;
    if (!authInfo) return toast.error("Please sign in.");
    if (!authInfo.id) return toast.error("User ID missing.");
    if (!transcribedText.trim() || !entryTitle.trim())
      return toast.error("Story is empty.");

    savingRef.current = true;
    setIsSaving(true);

    const promiseToSave = async () => {
      let audioUrl = null;
      let ipfsHash = null;
      const userId = authInfo.id;

      // Capture timestamps exactly when save is clicked
      const actualCreatedDate = new Date().toISOString(); // Real system time
      const backdatedStoryDate = new Date(storyDate).toISOString(); // User selected time

      try {
        if (audioBlob && !isPublic)
          toast(
            "Private entry saves text only. Cloud audio is currently available for public stories.",
          );
        // A. Upload Audio via API route (bypasses RLS, works for wallet & OAuth users)
        if (audioBlob && isPublic) {
          const uploadForm = new FormData();
          uploadForm.append("file", audioBlob, "recording.webm");
          uploadForm.append("userId", userId);
          uploadForm.append("visibility", "public");
          const uploadHeaders = await getAuthHeaders();
          const uploadRes = await fetch("/api/audio/upload", {
            method: "POST",
            headers: { ...uploadHeaders },
            body: uploadForm,
          });
          if (uploadRes.ok) {
            const uploadJson = await uploadRes.json();
            audioUrl = uploadJson.url;
          }
        }

        if (isPublic) {
          // B. Upload Content to IPFS (Immutable Record)
          // NEW: We include the custom 'storyDate', 'isPublic' and real timestamp in metadata
          const ipfsMetadata = {
            title: entryTitle,
            content: transcribedText,
            author: authInfo.wallet_address,
            audio: audioUrl,
            date: storyDate, // User-selected date
            timestamp: actualCreatedDate, // System upload time
            is_public: isPublic, // Visibility state
            story_type: storyType,
            app: "EStories DApp",
          };

          const token = await getAccessToken();
          const ipfsResult = await ipfsService.uploadMetadata(
            ipfsMetadata,
            token,
            { visibility: "public" },
          );
          ipfsHash = ipfsResult.hash;
          console.log("Story pinned to IPFS:", ipfsHash);
        }

        // C. Save to Supabase via API route (bypasses RLS, works for both wallet & OAuth users)
        const storyData: Record<string, unknown> = {
          author_id: userId,
          author_wallet: authInfo.wallet_address,
          title: entryTitle,
          content: transcribedText,
          has_audio: !!audioBlob && !!audioUrl,
          audio_url: audioUrl,
          tags: [],
          mood: "neutral",
          ipfs_hash: ipfsHash,
          is_public: isPublic,
          created_at: actualCreatedDate,
          story_date: backdatedStoryDate,
          story_type: storyType,
          ...(parentStoryId ? { parent_story_id: parentStoryId } : {}),
        };

        const saveHeaders = await getAuthHeaders();
        const saveRes = await fetch("/api/stories", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...saveHeaders },
          body: JSON.stringify(storyData),
        });

        if (!saveRes.ok) {
          const errBody = await saveRes.json().catch(() => ({}));
          throw new Error(errBody.error || "Failed to save story");
        }

        const { story: insertedStory } = await saveRes.json();

        // Vault save — additive, non-blocking (runs after cloud save succeeds)
        try {
          if (
            userId &&
            (await checkVaultSetup(userId)) &&
            checkVaultUnlocked(userId)
          ) {
            const dek = getDEK(userId);
            const encTitle = await encryptString(entryTitle, dek);
            const encContent = await encryptString(transcribedText, dek);

            const now = new Date().toISOString();
            const checksumData = new TextEncoder().encode(
              entryTitle + transcribedText,
            );
            const hashBuf = await crypto.subtle.digest("SHA-256", checksumData);
            const { arrayBufferToBase64 } = await import("@/lib/vault/crypto");

            const record: LocalStoryRecord = {
              localId: crypto.randomUUID(),
              userId,
              encrypted_title: encTitle.ciphertext,
              title_iv: encTitle.iv,
              encrypted_content: encContent.ciphertext,
              content_iv: encContent.iv,
              checksum: arrayBufferToBase64(hashBuf),
              cloud_id: insertedStory?.id,
              sync_status: "synced",
              is_public: isPublic,
              story_date: backdatedStoryDate,
              created_at: now,
              updated_at: now,
            };

            const db = getVaultDb();
            if (db) {
              await db.stories.put(record);
              console.log("[VAULT] Story saved locally with encryption");
            }
          }
        } catch (vaultErr) {
          // Vault failure never blocks cloud save success
          console.warn("[VAULT] Local save failed (non-blocking):", vaultErr);
        }

        // Analysis is enqueued transactionally by the story insert trigger.
        trackCustomEvent("StoryRecorded", {
          story_id: insertedStory?.id,
          story_type: storyType,
          is_public: isPublic,
          has_audio: !!audioBlob && !!audioUrl,
          content_length: transcribedText.length,
        });
        return {
          message: isPublic ? "Public story saved" : "Private story saved",
          storyId: insertedStory?.id,
        };
      } catch (err: unknown) {
        throw new Error(err instanceof Error ? err.message : "Save failed");
      }
    };

    toast.promise(promiseToSave(), {
      loading: isPublic
        ? "Publishing public story..."
        : "Saving private story...",
      success: (result) => {
        savingRef.current = false;
        setIsSaving(false);
        setTranscribedText("");
        setEntryTitle("");
        setAudioBlob(null);
        setRecordingDuration(0);
        setStoryType("personal_journal");
        setPreEnhanceText(null);
        // Clear draft after successful save
        try {
          if (DRAFT_KEY) sessionStorage.removeItem(DRAFT_KEY);
          if (authInfo)
            sessionStorage.removeItem(`estories_interview_v1:${authInfo.id}`);
        } catch {
          /* Already saved remotely. */
        }
        // Redirect to the published story page
        if (result.storyId) {
          setTimeout(() => router.push(`/story/${result.storyId}`), 800);
        }
        return result.message;
      },
      error: (err) => {
        savingRef.current = false;
        setIsSaving(false);
        return err?.message || "Failed to save";
      },
    });
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  if (!isConnected && !authInfo) {
    return (
      <div className="text-center space-y-8 py-16">
        <AuthModal isOpen={showLogin} onClose={() => setShowLogin(false)} />
        <div className="w-24 h-24 mx-auto bg-[hsl(var(--memory-500)/0.15)] rounded-full flex items-center justify-center">
          <Mic className="w-12 h-12 text-[hsl(var(--memory-500))]" />
        </div>
        <div className="space-y-4">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
            Sign In to Record
          </h1>
          <p className="text-lg text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">
            Log in with Google to write or record your first story. No wallet
            needed.
          </p>
        </div>
        <Button onClick={() => setShowLogin(true)}>Log in</Button>
      </div>
    );
  }

  return (
    <div className="studio-workspace">
      <header className="studio-masthead">
        <div>
          <p className="studio-eyebrow">
            <Feather aria-hidden="true" /> Your story studio
          </p>
          <h1>
            Record Your <span>Story</span>
          </h1>
          <p className="studio-intro">
            Speak freely, follow a question, or start with a blank page. The
            story stays yours.
          </p>
        </div>
        <div
          className="studio-draft-status"
          role="status"
          data-state={draftStatus}
        >
          {draftStatus === "pending" ? (
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          ) : (
            <FileText aria-hidden="true" className="size-4" />
          )}
          <span>
            {draftStatus === "saved"
              ? "Draft kept in this tab"
              : draftStatus === "pending"
                ? "Keeping your draft…"
                : draftStatus === "unavailable"
                  ? "Browser draft unavailable"
                  : "Make room for a memory"}
          </span>
        </div>
      </header>

      <ol className="studio-path" aria-label="Create a story">
        <li>
          <span>01</span>
          <div>
            Find your words<small>Record, write, or answer a question</small>
          </div>
        </li>
        <li>
          <span>02</span>
          <div>
            Make it yours<small>Review the text, then choose how to save</small>
          </div>
        </li>
      </ol>

      <fieldset className="studio-modes" disabled={editorBusy}>
        <legend>How would you like to tell it?</legend>
        {(
          [
            {
              value: "monologue",
              title: "Monologue",
              detail:
                "Follow your own thread. Speak freely or write at your own pace.",
              Icon: Mic,
            },
            {
              value: "interview",
              title: "Guided interview",
              detail:
                "A dialogue, one question at a time. AI follow-ups are optional.",
              Icon: MessagesSquare,
            },
          ] as const
        ).map(({ value, title, detail, Icon }) => (
          <label
            key={value}
            className="studio-mode"
            data-selected={captureMode === value}
          >
            <input
              type="radio"
              name="capture-mode"
              value={value}
              checked={captureMode === value}
              onChange={() => setCaptureMode(value)}
            />
            <Icon aria-hidden="true" className="studio-mode-icon" />
            <span>
              <strong>{title}</strong>
              <span>{detail}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {authInfo ? (
        <GuidedInterview
          key={authInfo.id}
          ownerId={authInfo.id}
          active={captureMode === "interview"}
          disabled={isBusy}
          onActivityChange={setInterviewBusy}
          onAddToStory={(turns) =>
            setTranscribedText((previous) =>
              appendInterviewTurns(previous, turns),
            )
          }
        />
      ) : null}

      <Card hidden={captureMode !== "monologue"} className="studio-capture">
        <CardHeader className="studio-card-heading">
          <p className="studio-eyebrow">01 / A moment, in your voice</p>
          <CardTitle className="font-display text-2xl">
            Audio Recording
          </CardTitle>
          <CardDescription>
            Speak at your own pace. You can edit every word before saving.
          </CardDescription>
        </CardHeader>
        <CardContent className="studio-capture-layout">
          <RecorderControl
            recording={isRecording}
            requesting={requestingMicrophone}
            busy={isBusy}
            onToggle={isRecording ? stopRecording : startRecording}
          />
          <div className="studio-capture-note">
            <p
              className="studio-recording-clock"
              data-recording={isRecording}
              aria-live="off"
            >
              {isRecording
                ? `Recording ${formatDuration(recordingDuration)}`
                : isTranscribing
                  ? "Preparing your transcript…"
                  : audioBlob
                    ? `Last recording ${formatDuration(recordingDuration)}`
                    : "A quiet space. A story only you can tell."}
            </p>
            <p>
              Begin with a small detail: where you were, who was there, what you
              remember most.
            </p>
            <p className="studio-small-note">
              Stopping sends audio for transcription. If the service is
              unavailable, you can keep writing and download your recording.
            </p>
            <Button
              variant="ghost"
              disabled={editorBusy}
              onClick={() => textareaRef.current?.focus()}
            >
              Write instead <ArrowDown aria-hidden="true" className="size-4" />
            </Button>
          </div>
        </CardContent>
        {captureError ? (
          <p role="alert" className="studio-capture-error">
            {captureError}
          </p>
        ) : null}
      </Card>

      {audioBlob ? <RecordedAudioPreview blob={audioBlob} /> : null}

      {parentStoryId && parentStoryTitle ? (
        <div className="studio-continuation">
          <BookOpen aria-hidden="true" />
          <p>
            Continuing <strong>{parentStoryTitle}</strong>
          </p>
        </div>
      ) : null}

      <Card className="studio-editor" aria-labelledby="studio-editor-heading">
        <CardHeader className="studio-card-heading">
          <p className="studio-eyebrow">02 / Review &amp; save</p>
          <CardTitle id="studio-editor-heading">
            Your story, in your words.
          </CardTitle>
          <CardDescription>
            A working page for the details you want to keep.
          </CardDescription>
          {draftRecovered ? (
            <p className="studio-recovered" role="status">
              <CheckCircle2 aria-hidden="true" /> Your previous text draft was
              restored in this tab.
            </p>
          ) : null}
        </CardHeader>
        <CardContent className="studio-editor-content">
          <div className="studio-details">
            <div className="studio-field">
              <Label htmlFor="title">Title</Label>
              <Input
                id="title"
                placeholder="Give your story a title..."
                value={entryTitle}
                maxLength={500}
                onChange={(e) => setEntryTitle(e.target.value)}
                className="studio-title-input"
                disabled={editorBusy}
              />
            </div>
            <div className="studio-field">
              <Label htmlFor="date">Date of Memory</Label>
              <div className="studio-date">
                <CalendarIcon aria-hidden="true" />
                <Input
                  id="date"
                  type="date"
                  value={storyDate}
                  onChange={(e) => setStoryDate(e.target.value)}
                  disabled={editorBusy}
                />
              </div>
            </div>
          </div>

          <fieldset className="studio-story-types" disabled={editorBusy}>
            <legend>Story Type</legend>
            <div>
              {STORY_TYPES.map((type) => {
                const Icon = STORY_TYPE_ICONS[type.icon];
                const colors =
                  STORY_TYPE_COLORS[type.color] || STORY_TYPE_COLORS.memory;
                const selected = storyType === type.value;
                return (
                  <button
                    key={type.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      if (editorBusy) return;
                      setStoryType(type.value);
                      setIsPublic(type.value !== "personal_journal");
                    }}
                    className={
                      selected
                        ? `${colors.bg} ${colors.border} ${colors.text}`
                        : ""
                    }
                  >
                    {Icon ? <Icon aria-hidden="true" /> : null}
                    {type.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="studio-content-heading">
            <Label htmlFor="story-content">Story text</Label>
            <div>
              {audioBlob ? (
                <Badge variant="secondary">Audio captured</Badge>
              ) : null}
              {isTranscribing || isEnhancing ? (
                <Badge variant="secondary">
                  <Loader2 aria-hidden="true" className="size-3 animate-spin" />
                  {isTranscribing ? "Transcribing…" : "Enhancing…"}
                </Badge>
              ) : null}
            </div>
          </div>
          <Textarea
            id="story-content"
            ref={textareaRef}
            aria-describedby="studio-writing-note"
            placeholder={
              STORY_TYPES.find((t) => t.value === storyType)?.placeholder ||
              "Your transcribed text will appear here, or you can type directly..."
            }
            value={transcribedText}
            maxLength={50000}
            onChange={(e) => {
              setTranscribedText(e.target.value);
              const el = textareaRef.current;
              if (el) {
                el.style.height = "auto";
                el.style.height = `${Math.min(el.scrollHeight, 600)}px`;
              }
            }}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                if (transcribedText.trim() && entryTitle.trim() && !editorBusy)
                  saveEntry();
              }
            }}
            className="studio-story-text"
            disabled={editorBusy}
          />
          <div className="studio-word-count">
            <span>
              {transcribedText.trim()
                ? transcribedText.trim().split(/\s+/).length
                : 0}{" "}
              words
            </span>
            <span>
              {transcribedText.trim()
                ? `${Math.max(1, Math.ceil(transcribedText.trim().split(/\s+/).length / 200))} min read`
                : "Every story starts somewhere."}
            </span>
          </div>
          <p id="studio-writing-note" className="studio-small-note">
            Text drafts are kept in this browser tab, without vault encryption.
            Audio is not restored after a reload.
          </p>
          {draftStatus === "unavailable" ? (
            <p role="alert" className="studio-storage-warning">
              Your text could not be kept in browser storage. Keep this page
              open and copy your text or save your story before leaving.
            </p>
          ) : null}

          <div className="studio-tools" aria-label="Story editing tools">
            <Button
              onClick={toggleTTS}
              disabled={!transcribedText.trim() || editorBusy}
              variant="outline"
            >
              {isPlayingTTS ? (
                <StopCircle aria-hidden="true" className="size-4" />
              ) : (
                <PlayCircle aria-hidden="true" className="size-4" />
              )}
              {isPlayingTTS ? "Stop" : "Read Aloud"}
            </Button>
            {preEnhanceText ? (
              <Button
                onClick={revertEnhancement}
                disabled={editorBusy}
                variant="outline"
              >
                <Undo2 aria-hidden="true" className="size-4" /> Revert
              </Button>
            ) : (
              <Button
                onClick={enhanceText}
                disabled={!transcribedText.trim() || editorBusy}
                variant="outline"
              >
                <Wand2 aria-hidden="true" className="size-4" /> Enhance with AI
              </Button>
            )}
            <p>
              AI editing is optional. You can always return to your original
              words.
            </p>
          </div>

          <div className="studio-visibility" data-public={isPublic}>
            <div>
              <p className="studio-visibility-title">
                {isPublic ? (
                  <Globe aria-hidden="true" />
                ) : (
                  <Lock aria-hidden="true" />
                )}
                {isPublic ? "A story to share" : "A story for you"}
              </p>
              <p>
                {isPublic
                  ? "Publishing makes your text publicly accessible, including on public IPFS. Copies may remain after deletion."
                  : "Private by default. Your text is saved to your account; it is not published to public IPFS."}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Publish story publicly"
              aria-checked={isPublic}
              disabled={editorBusy}
              onClick={() => setIsPublic(!isPublic)}
            >
              {isPublic ? (
                <Unlock aria-hidden="true" />
              ) : (
                <Lock aria-hidden="true" />
              )}
              {isPublic ? "Public" : "Private"}
              <span className="studio-switch-track" aria-hidden="true">
                <span />
              </span>
            </button>
          </div>

          <div className="studio-save-row">
            <p>
              Review the text and visibility before saving.
              <small>
                <kbd>Ctrl / ⌘ + Enter</kbd> to save
              </small>
            </p>
            <Button
              onClick={saveEntry}
              disabled={
                !transcribedText.trim() || !entryTitle.trim() || editorBusy
              }
              className="studio-save"
            >
              {isSaving ? (
                <Loader2 aria-hidden="true" className="size-4 animate-spin" />
              ) : (
                <Save aria-hidden="true" className="size-4" />
              )}
              {isPublic ? "Publish & Save" : "Save Privately"}
            </Button>
          </div>
          <p className="studio-small-note">
            Eligible saved entries are sent for AI analysis when available.
            Private cloud entries are not end-to-end encrypted; use Local Vault
            for encrypted storage on this device. Private cloud audio is not
            saved yet.
          </p>
        </CardContent>
      </Card>

      <details className="studio-notes">
        <summary>A few recording notes</summary>
        <ul>
          <li>Find a quiet place and speak at a comfortable pace.</li>
          <li>You can type, edit or add interview answers before saving.</li>
          <li>
            Read Aloud uses your browser’s speech service. AI editing and
            transcription depend on service availability.
          </li>
          <li>
            On-chain verification is coming soon. Saving a story does not create
            an on-chain attestation.
          </li>
        </ul>
      </details>
    </div>
  );
}
