import type { Metadata } from "next";
import RecordPage from "./RecordPageClient";
import "./studio.css";

export const metadata: Metadata = {
  title: "Record Your Story",
  description:
    "Record a monologue, follow a guided interview, or write your story. Review your words and choose private saving or public sharing.",
  openGraph: {
    title: "Record Your Story | eStories",
    description:
      "Capture your thoughts and experiences with AI-powered voice transcription.",
  },
};

export default function Page() {
  return <RecordPage />;
}
