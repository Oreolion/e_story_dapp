import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { RecordedAudioPreview } from "@/components/record/RecordedAudioPreview";

afterEach(() => vi.unstubAllGlobals());

describe("local recording preview", () => {
  it("offers native playback and download without uploading, and revokes replaced URLs", () => {
    const create = vi
      .fn()
      .mockReturnValueOnce("blob:first")
      .mockReturnValueOnce("blob:second");
    const revoke = vi.fn();
    vi.stubGlobal(
      "URL",
      class extends URL {
        static createObjectURL = create;
        static revokeObjectURL = revoke;
      },
    );
    const outbound = vi.fn();
    vi.stubGlobal("fetch", outbound);
    const view = render(
      <RecordedAudioPreview
        blob={new Blob(["first"], { type: "audio/webm" })}
      />,
    );
    expect(screen.getByLabelText("Play your recorded audio")).toHaveAttribute(
      "preload",
      "none",
    );
    expect(
      screen.getByRole("link", { name: "Download audio" }),
    ).toHaveAttribute("href", "blob:first");
    view.rerender(
      <RecordedAudioPreview
        blob={new Blob(["second"], { type: "audio/mp4" })}
      />,
    );
    expect(revoke).toHaveBeenCalledWith("blob:first");
    expect(
      screen.getByRole("link", { name: "Download audio" }),
    ).toHaveAttribute("download", "estories-recording.m4a");
    view.unmount();
    expect(revoke).toHaveBeenCalledWith("blob:second");
    expect(outbound).not.toHaveBeenCalled();
  });

  it("keeps a usable explanation when local preview URLs are unavailable", () => {
    class PreviewUnavailableURL extends URL {}
    Object.defineProperty(PreviewUnavailableURL, "createObjectURL", {
      value: undefined,
    });
    vi.stubGlobal("URL", PreviewUnavailableURL);
    render(<RecordedAudioPreview blob={new Blob(["audio"])} />);
    expect(
      screen.getByText("Audio preview is unavailable in this browser."),
    ).toBeVisible();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
