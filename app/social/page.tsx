import type { Metadata } from "next";
import SocialPage from "./SocialPageClient";
import { Suspense } from "react";
import "./feed.css";

export const metadata: Metadata = {
  title: "Community Stories",
  description:
    "Discover inspiring stories from writers around the world. Read, like, tip creators, and join the eStories community.",
  openGraph: {
    title: "Community Stories | eStories",
    description:
      "Discover inspiring stories from writers around the world on eStories.",
  },
};

export default function Page() {
  return (
    <Suspense fallback={<p role="status">Loading stories…</p>}>
      <SocialPage />
    </Suspense>
  );
}
