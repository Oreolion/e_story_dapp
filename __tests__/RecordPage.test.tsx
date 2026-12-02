import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ipfsService } from "../app/utils/ipfsService";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import RecordPage from "../app/record/RecordPageClient";

// Create a test QueryClient with retries disabled for faster tests
const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
        staleTime: 0,
      },
    },
  });

const renderWithProviders = (ui: React.ReactElement) => {
  const testQueryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={testQueryClient}>{ui}</QueryClientProvider>,
  );
};

// --- 1. MOCK DEPENDENCIES ---

// Mock the Browser API (getUserMedia) since JSDOM doesn't have a microphone
Object.defineProperty(global.navigator, "mediaDevices", {
  value: {
    getUserMedia: vi.fn().mockResolvedValue({
      getTracks: () => [{ stop: vi.fn() }],
    }),
  },
  writable: true,
});

// Mock MediaRecorder
global.MediaRecorder = class {
  state = "inactive";
  start() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({
      data: new Blob(["synthetic audio"], { type: "audio/webm" }),
    });
    this.onstop?.();
  }
  ondataavailable?: (event: { data: Blob }) => void;
  //   ondataavailable(e: any) {}
  onstop: (() => void) | null = null;
  //   constructor(stream: any) {}
} as any;

// Mock Supabase (Data Layer)
vi.mock("../app/utils/supabase/supabaseClient", () => ({
  supabaseClient: {
    from: () => ({
      insert: vi.fn().mockResolvedValue({ error: null }),
      select: () => ({
        eq: () => ({
          single: vi.fn(),
        }),
      }),
    }),
    storage: {
      from: () => ({
        upload: vi
          .fn()
          .mockResolvedValue({ data: { path: "test/path" }, error: null }),
        getPublicUrl: vi.fn().mockReturnValue({
          data: { publicUrl: "https://mock-storage.com/audio.webm" },
        }),
      }),
    },
  },
}));

// Mock IPFS (Decentralized Storage)
vi.mock("../app/utils/ipfsService", () => ({
  ipfsService: {
    uploadMetadata: vi.fn().mockResolvedValue({ hash: "QmMockHash123" }),
  },
}));

// Mock Auth (Simulate User Logged In)
vi.mock("../components/AuthProvider", () => ({
  useAuth: () => ({
    profile: {
      id: "test-user-123",
      wallet_address: "0x123...abc",
      is_onboarded: true,
      auth_provider: "wallet",
    },
    isLoading: false,
    needsOnboarding: false,
    signInWithGoogle: vi.fn(),
    signOut: vi.fn(),
    completeOnboarding: vi.fn(),
    refreshProfile: vi.fn(),
    getAccessToken: vi.fn().mockResolvedValue("synthetic-record-token"),
  }),
}));

// Mock Web3 Provider (Simulate Wallet Connected)
vi.mock("../components/Provider", () => ({
  useApp: () => ({
    isConnected: true,
  }),
}));

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

// Mock BackgroundContext (3D background provider)
vi.mock("../contexts/BackgroundContext", () => ({
  useBackground: () => ({
    config: { mode: "record" },
    mode: "record",
    setMode: vi.fn(),
    setAudioLevel: vi.fn(),
    setMousePosition: vi.fn(),
    setScrollProgress: vi.fn(),
    setEmotionalTone: vi.fn(),
    isEnabled: true,
    setIsEnabled: vi.fn(),
  }),
  useBackgroundMode: vi.fn(),
}));

// --- 2. TEST SUITE ---

describe("RecordPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  it("renders the main recording interface", () => {
    renderWithProviders(<RecordPage />);

    // Check Title
    expect(screen.getByText(/Record Your/)).toBeInTheDocument();
    expect(screen.getByText("Story")).toBeInTheDocument();

    // Check "Audio Recording" section
    expect(screen.getByText("Audio Recording")).toBeInTheDocument();

    // Check "Entry Title" input exists
    expect(
      screen.getByPlaceholderText("Give your story a title..."),
    ).toBeInTheDocument();
  });

  it("shows the microphone button", () => {
    renderWithProviders(<RecordPage />);
    // The button usually contains an SVG, but we can check for the text around it or role
    const buttons = screen.getAllByRole("button");
    expect(buttons.length).toBeGreaterThan(0);
  });

  it("handles text input for title and transcription", () => {
    renderWithProviders(<RecordPage />);

    const titleInput = screen.getByPlaceholderText(
      "Give your story a title...",
    );
    const transcriptionArea =
      screen.getByPlaceholderText(/What happened today/i);

    fireEvent.change(titleInput, { target: { value: "My Day" } });
    fireEvent.change(transcriptionArea, {
      target: { value: "This is a test entry." },
    });

    expect((titleInput as HTMLInputElement).value).toBe("My Day");
    expect((transcriptionArea as HTMLTextAreaElement).value).toBe(
      "This is a test entry.",
    );
  });

  it("shows save button", () => {
    renderWithProviders(<RecordPage />);
    expect(screen.getByText("Save Privately")).toBeInTheDocument();
  });

  it("restores only the current account draft and flushes the latest edit on unmount", async () => {
    const key = "estories_record_v2:test-user-123:new";
    const draft = {
      entryTitle: "A recovered memory",
      transcribedText: "My own words",
      storyDate: "2026-11-28",
      isPublic: false,
      storyType: "personal_journal",
    };
    sessionStorage.setItem(key, JSON.stringify(draft));
    sessionStorage.setItem(
      "estories_record_v2:other-owner:new",
      JSON.stringify({ ...draft, entryTitle: "Other account" }),
    );
    const view = renderWithProviders(<RecordPage />);
    expect(await screen.findByDisplayValue("A recovered memory")).toBeVisible();
    expect(screen.getByText(/previous text draft was restored/)).toBeVisible();
    expect(screen.queryByDisplayValue("Other account")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Story text"), {
      target: { value: "The last edit before leaving" },
    });
    view.unmount();
    expect(JSON.parse(sessionStorage.getItem(key)!)).toMatchObject({
      transcribedText: "The last edit before leaving",
      isPublic: false,
    });
  });

  it("keeps writing usable and warns when browser draft writes fail", async () => {
    const storage = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      });
    const view = renderWithProviders(<RecordPage />);
    try {
      fireEvent.change(screen.getByLabelText("Title"), {
        target: { value: "Keep this title" },
      });
      fireEvent.change(screen.getByLabelText("Story text"), {
        target: { value: "Keep this text" },
      });
      expect(
        await screen.findByText(
          /Your text could not be kept in browser storage/,
        ),
      ).toBeVisible();
      expect(screen.getByLabelText("Story text")).toHaveValue("Keep this text");
      expect(
        screen.getByRole("button", { name: "Save Privately" }),
      ).toBeEnabled();
    } finally {
      view.unmount();
      storage.mockRestore();
    }
  });

  it("blocks saving and mode changes while the microphone is recording", async () => {
    const view = renderWithProviders(<RecordPage />);
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "A recording" },
    });
    fireEvent.change(screen.getByLabelText("Story text"), {
      target: { value: "Existing text" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Start recording" }));
    await screen.findByRole("button", { name: "Stop recording" });
    expect(
      screen.getByRole("button", { name: "Save Privately" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("radio", { name: /Guided interview/ }),
    ).toBeDisabled();
    view.unmount();
  });

  it("retains text after a failed save and never automatically retries the POST", async () => {
    let complete!: (response: Response) => void;
    const outbound = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          complete = resolve;
        }),
    );
    vi.stubGlobal("fetch", outbound);
    const view = renderWithProviders(<RecordPage />);
    try {
      fireEvent.change(screen.getByLabelText("Title"), {
        target: { value: "Keep my title" },
      });
      fireEvent.change(screen.getByLabelText("Story text"), {
        target: { value: "Keep my words" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Save Privately" }));
      fireEvent.click(screen.getByRole("button", { name: "Save Privately" }));
      await waitFor(() => expect(outbound).toHaveBeenCalledTimes(1));
      complete(
        new Response(JSON.stringify({ error: "Synthetic save unavailable" }), {
          status: 503,
        }),
      );
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "Save Privately" }),
        ).toBeEnabled(),
      );
      expect(screen.getByLabelText("Title")).toHaveValue("Keep my title");
      expect(screen.getByLabelText("Story text")).toHaveValue("Keep my words");
      expect(outbound).toHaveBeenCalledTimes(1);
    } finally {
      view.unmount();
      vi.unstubAllGlobals();
    }
  });

  it("stops microphone tracks on unmount without submitting audio", async () => {
    const stop = vi.fn();
    vi.mocked(navigator.mediaDevices.getUserMedia).mockResolvedValueOnce({
      getTracks: () => [{ stop }],
    } as unknown as MediaStream);
    const outbound = vi.fn();
    vi.stubGlobal("fetch", outbound);
    const view = renderWithProviders(<RecordPage />);
    try {
      fireEvent.click(screen.getByRole("button", { name: "Start recording" }));
      await screen.findByRole("button", { name: "Stop recording" });
      view.unmount();
      expect(stop).toHaveBeenCalled();
      expect(outbound).not.toHaveBeenCalled();
    } finally {
      view.unmount();
      vi.unstubAllGlobals();
    }
  });
  it("shows permission waiting, prevents duplicate starts and releases a late stream after unmount", async () => {
    let grant!: (value: MediaStream) => void;
    const stop = vi.fn();
    vi.mocked(navigator.mediaDevices.getUserMedia).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          grant = resolve;
        }),
    );
    const outbound = vi.fn();
    vi.stubGlobal("fetch", outbound);
    const view = renderWithProviders(<RecordPage />);
    try {
      const microphone = screen.getByRole("button", {
        name: "Start recording",
      });
      fireEvent.click(microphone);
      expect(
        screen.getByRole("button", {
          name: "Waiting for microphone permission",
        }),
      ).toBeDisabled();
      fireEvent.click(microphone);
      expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(1);
      expect(
        screen.queryByText("Your voice is being recorded"),
      ).not.toBeInTheDocument();
      view.unmount();
      grant({ getTracks: () => [{ stop }] } as unknown as MediaStream);
      await waitFor(() => expect(stop).toHaveBeenCalledOnce());
      expect(outbound).not.toHaveBeenCalled();
    } finally {
      view.unmount();
      vi.unstubAllGlobals();
    }
  });
  it.each([false, true])(
    "saves the intended visibility and publishes only when public=%s",
    async (isPublic) => {
      sessionStorage.clear();
      const outbound = vi.fn(async (url: string, init?: RequestInit) => {
        if (url !== "/api/stories")
          throw new Error("Unexpected publication or inference destination");
        const body = JSON.parse(String(init?.body));
        expect(body.is_public).toBe(isPublic);
        expect(body.ipfs_hash).toBe(isPublic ? "QmMockHash123" : null);
        return new Response(
          JSON.stringify({ story: { id: "synthetic-story" } }),
          { status: 200 },
        );
      });
      vi.stubGlobal("fetch", outbound);
      try {
        renderWithProviders(<RecordPage />);
        fireEvent.change(
          screen.getByPlaceholderText("Give your story a title..."),
          { target: { value: "Synthetic private note" } },
        );
        fireEvent.change(screen.getByPlaceholderText(/What happened today/i), {
          target: {
            value: "This synthetic entry contains no real private data.",
          },
        });
        const visibility = screen.getByRole("switch", {
          name: "Publish story publicly",
        });
        expect(visibility).toHaveAttribute("aria-checked", "false");
        if (isPublic) fireEvent.click(visibility);
        fireEvent.click(
          screen.getByRole("button", {
            name: isPublic ? /Publish.*Save/ : "Save Privately",
          }),
        );
        await waitFor(() => expect(outbound).toHaveBeenCalledTimes(1));
        await waitFor(() =>
          expect(
            screen.getByPlaceholderText("Give your story a title..."),
          ).toHaveValue(""),
        );
        expect(ipfsService.uploadMetadata).toHaveBeenCalledTimes(
          isPublic ? 1 : 0,
        );
        if (isPublic)
          expect(ipfsService.uploadMetadata).toHaveBeenCalledWith(
            expect.objectContaining({ is_public: true }),
            "synthetic-record-token",
            { visibility: "public" },
          );
      } finally {
        vi.unstubAllGlobals();
      }
    },
  );

  it.each([false, true])(
    "saves a recording without publishing private audio when public=%s",
    async (isPublic) => {
      sessionStorage.clear();
      const audioUrl =
        "https://mock-storage.com/story-audio/test-user-123/recording.webm";
      const outbound = vi.fn(async (url: string, init?: RequestInit) => {
        if (url === "/api/ai/transcribe") {
          return new Response(
            JSON.stringify({ error: "Synthetic provider unavailable" }),
            { status: 503 },
          );
        }
        if (url === "/api/audio/upload") {
          const form = init?.body as FormData;
          expect(form.get("visibility")).toBe("public");
          expect(form.get("file")).toBeInstanceOf(Blob);
          return new Response(JSON.stringify({ url: audioUrl }), {
            status: 200,
          });
        }
        if (url === "/api/stories") {
          const body = JSON.parse(String(init?.body));
          expect(body.is_public).toBe(isPublic);
          expect(body.audio_url).toBe(isPublic ? audioUrl : null);
          expect(body.has_audio).toBe(isPublic);
          return new Response(
            JSON.stringify({ story: { id: "synthetic-recording" } }),
            { status: 200 },
          );
        }
        throw new Error("Unexpected outbound destination");
      });
      vi.stubGlobal("fetch", outbound);
      vi.stubGlobal(
        "URL",
        class extends URL {
          static createObjectURL() {
            return "blob:synthetic-recording";
          }
          static revokeObjectURL() {}
        },
      );
      try {
        renderWithProviders(<RecordPage />);
        // Exercise the real recording and save handlers; no React state is replaced.
        const microphone = screen.getByRole("button", {
          name: "Start recording",
        });
        expect(microphone).toBeTruthy();
        fireEvent.click(microphone!);
        await screen.findByRole("button", { name: "Stop recording" });
        fireEvent.click(microphone!);
        await waitFor(() =>
          expect(outbound).toHaveBeenCalledWith(
            "/api/ai/transcribe",
            expect.anything(),
          ),
        );
        fireEvent.change(
          screen.getByPlaceholderText("Give your story a title..."),
          { target: { value: "Synthetic recording" } },
        );
        fireEvent.change(screen.getByPlaceholderText(/What happened today/i), {
          target: {
            value:
              "Synthetic text entered after transcription was unavailable.",
          },
        });
        await waitFor(() =>
          expect(
            screen.getByRole("button", { name: "Save Privately" }),
          ).toBeEnabled(),
        );
        if (isPublic)
          fireEvent.click(
            screen.getByRole("switch", { name: "Publish story publicly" }),
          );
        fireEvent.click(
          screen.getByRole("button", {
            name: isPublic ? /Publish.*Save/ : "Save Privately",
          }),
        );
        await waitFor(() =>
          expect(
            outbound.mock.calls.filter(([url]) => url === "/api/stories"),
          ).toHaveLength(1),
        );
        expect(
          outbound.mock.calls.filter(([url]) => url === "/api/audio/upload"),
        ).toHaveLength(isPublic ? 1 : 0);
        await waitFor(() =>
          expect(
            screen.getByPlaceholderText("Give your story a title..."),
          ).toHaveValue(""),
        );
        expect(ipfsService.uploadMetadata).toHaveBeenCalledTimes(
          isPublic ? 1 : 0,
        );
      } finally {
        vi.unstubAllGlobals();
      }
    },
  );
});
