"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, LockKeyhole, Mic, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";

const prompts = [
  { title: "Some places stay with us.", copy: "Think of a room you remember. What is the first thing you notice when you step back inside?" },
  { title: "A conversation worth keeping.", copy: "Remember something someone said that stayed with you. Where were you, and what happened next?" },
  { title: "The small part of today.", copy: "Choose one ordinary moment from your day. What would you like to remember about it?" },
];

export function RecordingInvitation() {
  const [index, setIndex] = useState(0);
  const prompt = prompts[index];
  return (
    <aside className="feed-rail" aria-label="Your storytelling space">
      <div className="feed-prompt">
        <div className="feed-prompt-scene" aria-hidden="true">
          <div className="feed-little-book">
            <Image src="/landing/kitchen-memory-v1.webp" alt="" width={103} height={135} unoptimized />
            <span className="feed-book-title">Small things,<br />kept.</span>
            <span className="feed-book-brand brand-wordmark">eStories</span>
            <span className="feed-book-ribbon" />
          </div>
          <span className="feed-scene-note">Illustrative artwork</span>
        </div>
        <p className="eyebrow">A place to begin</p>
        <div className="feed-prompt-copy" aria-live="polite" aria-atomic="true">
          <h2>{prompt.title}</h2><p>{prompt.copy}</p>
        </div>
        <Button asChild className="feed-create"><Link href="/record"><Mic aria-hidden="true" />Create a story</Link></Button>
        <div className="feed-prompt-controls">
          <button type="button" onClick={() => setIndex(current => (current + 1) % prompts.length)}>
            <RotateCw aria-hidden="true" />Another prompt
          </button>
          <span aria-hidden="true">0{index + 1} / 03</span>
        </div>
      </div>
      <div className="feed-rail-links">
        <Link href="/library">Revisit your archive<ArrowUpRight aria-hidden="true" /></Link>
        <Link href="/welcome">The idea behind eStories<ArrowUpRight aria-hidden="true" /></Link>
      </div>
      <p className="feed-privacy"><LockKeyhole aria-hidden="true" /><span>Your private entries stay in your archive. Only stories chosen for publication appear in this feed.</span></p>
    </aside>
  );
}
