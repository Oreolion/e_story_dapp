"use client";

import { useEffect, useState } from "react";
import { Download, Headphones } from "lucide-react";

/** A tab-local preview. Creating or playing it never uploads the recording. */
export function RecordedAudioPreview({ blob }: { blob: Blob }) {
  const [source, setSource] = useState<{ blob: Blob; url: string } | null>(
    null,
  );
  useEffect(() => {
    if (typeof URL.createObjectURL !== "function") return;
    const url = URL.createObjectURL(blob);
    setSource({ blob, url });
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  const url = source?.blob === blob ? source.url : null;
  return (
    <section className="studio-audio-preview" aria-label="Your recorded audio">
      <div className="studio-preview-heading">
        <h3>
          <Headphones aria-hidden="true" /> Your recording
        </h3>
        {url ? (
          <a
            href={url}
            download={`estories-recording.${blob.type.includes("mp4") ? "m4a" : "webm"}`}
          >
            <Download aria-hidden="true" /> Download audio
          </a>
        ) : null}
      </div>
      {url ? (
        <audio
          aria-label="Play your recorded audio"
          controls
          preload="none"
          src={url}
        />
      ) : (
        <p>Audio preview is unavailable in this browser.</p>
      )}
      <p>
        This is a local preview. Audio is sent for transcription when you stop
        recording. Download a copy before leaving; audio is not restored with
        text drafts.
      </p>
    </section>
  );
}
