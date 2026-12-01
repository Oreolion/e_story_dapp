# Archive and story reader upgrade

## Design direction

Continue the approved Home/Discover editorial language. Archive is a personal library: a restrained bookplate, real collection totals, a searchable timeline, and story titles that invite reading. The reader is a quiet reading room, with a serif title and prose, clear dates and byline, and secondary actions outside the text.

Keep the existing eStories logo, blue/purple/gold palette, navigation and themes. Use CSS and existing icons; add no font, animation, media or model dependency.

## Archive

- Keep All, Stories, Collections, Books, Key Moments, Themes and Life Areas.
- Keep search, collapsible months, collection creation/deletion, book navigation and the existing book compilation confirmation flow.
- Use real links for reading and book destinations. During compilation, use a separate keyboard-operable selection button with its pressed state exposed.
- Keep visibility, memory dates, voice-recording labels, mood, tags, views and likes. Card presentation never requests audio or inference.
- Keep collection navigation separate from a visible, named delete control, with a cancelable confirmation before deletion.
- Do not automatically retry collection creation. A rejected or uncertain creation retains the draft for an explicit retry; paid-plan denial is covered by the compiled browser suite.
- Place New Entry and Compile Book at the top as well as retaining the existing lower actions.

## Reader

- Preserve content verbatim, author identity, memory/recording dates, parent-story links, tags, canonical controls, insights, reactions and comments.
- Show the memory date on mobile as well as desktop.
- Add standard/larger reading text without a storage or server dependency.
- Keep author edit/continuation controls and author-only audio. Set audio preload to none. Do not alter signed URL issuance or storage permissions.
- Keep premium unlocking, tipping and minting disabled under their existing Coming Soon state. Presentation tests do not establish server-side entitlement correctness.
- Distinguish a temporary story fetch failure from a missing/private story, with a retry action.
- Keep native sharing and provide clipboard fallback/error handling. Disable Like/Follow while their mutations are pending.

## Verification

Component tests check destinations, keyboard compilation selection, privacy labels, original text and inert markup. Compiled Chromium/Firefox tests check Archive navigation/search/compilation, synthetic collection mutations, reader controls and text sizes, author-only playback visibility, comments/reactions, premium DOM exclusion and temporary error recovery. Capture desktop/mobile light/dark screenshots for visual review. Existing workspace tests cover long content from 320 to 1440 pixels.

Use hosted CI for the full compiler, build and browser checks because local memory is constrained. Test fixtures intercept network calls and cannot submit journals, payments or model requests to external services. Keep production configuration, database and authentication implementation unchanged.

The first hosted security check identified newly published cross-spawn advisory GHSA-ghv9-86vm-4v8m. The lockfile resolution moves from 7.0.6 to compatible patched 7.1.2; no dependency is added and no other package resolution changes. Fresh install, audit, build and test results must validate this candidate.

Fresh Google/wallet consent, real microphone hardware, actual signed-media playback and live payments are not demonstrated by synthetic tests. A production delivery claim requires the separate exact-candidate release audit and post-delivery verification.
