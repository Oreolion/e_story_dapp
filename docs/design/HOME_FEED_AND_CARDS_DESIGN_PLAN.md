# Home feed and story cards: The Living Anthology

Date: 2026-11-29. Implementation started: 2026-11-30. Status: application candidate under verification, not released.
Reviewed source: production commit `28701297d319e4c6af28e364328dbb956b08f60f`.

## Implementation checkpoint — November 30

The approved refined direction is implemented in a short-lived feature branch. `app/social/SocialPageClient.tsx` retains the existing cursor, search and batch social APIs; `components/feed/FeedStoryCard.tsx` handles the new feed presentation; `components/feed/RecordingInvitation.tsx` provides the authored prompt rotation and existing recorder/archive destinations. Styles are scoped to `.anthology` in `app/social/feed.css`. The existing shared `components/StoryCard.tsx`, auth/session implementation, recorder lifecycle and backend APIs are untouched.

Feed cards use actual UUIDs and author text, show only teasers for premium content, disclose additional metadata, and never fetch private audio or verification metrics. The disabled legacy feed unlock handler was unreachable through the previous card's disabled controls and is not carried into the new presentation. The reader and premium availability remain unchanged. Anonymous reactions open the existing login flow, and cancelling native Share does not produce an error. Pending reaction controls prevent overlapping toggles; unfollowing refreshes the Following feed membership.

New deterministic component tests and synthetic browser acceptance cover the data/action boundaries and new controls. Initial local verification was interrupted by severe resource contention; hosted CI is the agreed verification path. TypeScript, full tests, build and real application visual review must pass before a release-readiness claim. Preview-only concept checks elsewhere in this document are not evidence that the application implementation has passed.

## Product intent

Home should help someone discover a human perspective and feel invited to preserve their own. It must serve a returning reader quickly while making recording easy to find. Stories, their authors and the user's choices carry the experience.

**Recommended direction: The Living Anthology.** Give the feed the craftsmanship of a contemporary literary publication: expressive titles, comfortable reading, deliberate rules and subtle page edges. Connect it to the landing page's voice-to-chapter composition through small, consistent details. Keep the established logo, blue/purple/gold palette, navigation and useful information.

The page should be recognisable from its typography and composition even without decorative illustrations. This is a focused improvement to the existing product, with a responsive visual prototype reviewed before application changes.

## Observations from the current source

| Current implementation | Design implication |
| --- | --- |
| `app/home/HomeFeedClient.tsx` uses the Home variant of `app/social/SocialPageClient.tsx`. | Share feed presentation and behaviour while allowing Home a personal heading and Discover a public heading. |
| Home stacks a centred icon/headline, welcome/action panel, search, tabs and stories. | Compress the introductory area; make a real story visible sooner. Preserve the greeting, recording and archive destinations. |
| `components/StoryCard.tsx` puts author badges, username, date, privacy, audio, followers and Follow above the title. | Establish a quieter author line and a clearer story title. Retain useful details through a labelled details disclosure rather than deleting them. Keep access restrictions visible. |
| Default cards render the complete unlocked story. | Give feed cards a bounded excerpt and an explicit Read story link. Keep the full text on the existing reader route; the feed should support choosing what to read. |
| The same card supports default, compact and featured variants and is reused outside the feed. | Introduce a feed-specific presentation rather than globally replacing every library or profile card. Avoid nested links. |
| Latest, Trending, Following, search, cursor navigation, likes, sharing and follows already have handlers. | Preserve these behaviours, query keys, URL tab state and canonical story IDs. Keep the existing labels and ordering in the first iteration. |
| A comment icon currently cancels its click without a destination; tipping and unlocking are explicitly disabled. | Do not turn these into visually active promises. Keep availability clear. A discussion action requires a verified destination and acceptance test before becoming interactive. Preserve premium access boundaries. |
| The paginated feed projects text, authors, tags, counts, `has_audio` and timestamps, but suppresses `audio_url`. It has no story cover or duration field. | Text-first cards can ship using existing data. Audio availability is a label, not a playable waveform. Cover images, voice samples and durations require a separate supported data and permission design. |

The live public Discover page was also visually inspected in Chrome on November 29: its centred heading, search and tabs occupy most of the first viewport before the first story's body. Signed-in Home shares this feed implementation but adds its own welcome/actions panel; its complete visual inspection remains part of design review. The owner's confirmation that the current release works is functional acceptance, not a complete visual assessment.

A standalone concept is available in the review workspace at `output/design/home-feed-concept.html`, with desktop and mobile screenshots beside it. It uses explicitly fictional authors and stories, the existing public logo and wordmark font, local theme/filter/follow/like interactions and a sample reader dialog. Navigation and production actions are illustrative. It is not application code or a connected preview, and adds no new production capability. Initial browser checks covered 1440 px desktop and 390 px mobile, including mobile light/dark rendering and a working theme switch; document width did not exceed the viewport. The full implementation acceptance matrix below remains unrun.

### Refined concept after owner review

The owner liked the initial concept and requested a stronger second pass. The same preview file now contains these refinements; `home-feed-concept-v1.html` preserves the first version and is linked from the preview banner.

- Larger editorial story titles, more legible excerpts and metadata, clearer Follow state, restrained card borders and subtle page-edge details.
- A comfortable/compact card switch. It changes local presentation only, with an accessible pressed state and label; it does not reorder stories or fetch more data. In the desktop sample, the first card reduced from 421 to 342 px high.
- A tactile book illustration in the recording prompt, using the existing original kitchen artwork documented in `public/landing/README.md`. It is decorative, explicitly illustrative and separate from real story cards. It introduces no fabricated author image, generated customer content or WebGL dependency.
- Three authored prompts and an Another prompt control, with no inference call. On smaller layouts, the invitation appears after the feed instead of disappearing; the decorative scene is hidden on mobile.
- A sample reading dialog with a proper accessible title, close control, longer fictional text and keyboard dismissal. This studies reading presentation; production story navigation must continue to use the existing reader route unless separately redesigned.
- Visible, politely announced feedback for local prototype actions, rather than status text below the viewport. Theme and density controls use 44 px targets; reduced-motion disables optional dialog animation and transitions.

Refinement checks actually run in Chrome: no horizontal overflow at 320, 390, 768, 1024 and 1440 CSS px; mobile light/dark screenshots and desktop light/dark screenshots reviewed; compact mode changed card height and pressed state; the prompt changed; the reader opened with four paragraphs and closed with Escape. Viewport overrides were restored. These checks apply only to the standalone concept, not to an implemented or deployed application redesign. No application source, backend, auth, provider or production setting was changed in this design pass.

## Page composition

### Desktop

1. **Compact Home masthead.** Small Home label, a concise personalised greeting and a clear blue Create a story button with the existing microphone icon. Archive remains one click away. Target roughly 120–160 px for this content at a normal desktop width; allow wrapping and text zoom rather than fixing its height.
2. **Reading controls.** Latest / Trending / Following stay together. Search remains discoverable and labelled. Use an understated active underline and visible focus state instead of another heavy surface. Tabs may wrap on narrow layouts.
3. **Main reading column.** Approximately 680–760 px where space permits, within the existing shell. Consistent vertical reading order and ordinary pagination. One authored card system with small differences driven by actual content.
4. **Useful side column.** Approximately 260–300 px: a short, editorially written recording prompt, Create a story, Open archive and the existing link explaining eStories. Include the public/private boundary in plain language. The prompt is static content and does not call an LLM. Do not invent a personal draft, streak, recommended writer or community statistic.

The side column may remain sticky only when it fits below the navigation. It must not hide its lower controls or cover the feed at short viewport heights. Do not repeat a large marketing hero inside the signed-in product.

### Mobile

- One column, comfortable 16–20 px outer gutters where the existing shell permits. First story should appear soon after the greeting and controls.
- Keep Create a story in the compact header; move the supporting prompt after the first feed page or into a clearly labelled disclosure. Keep Archive directly available. Do not introduce a second competing navigation system.
- Put search on its own row where needed. Story actions wrap naturally, with at least 44 px touch targets and visible labels for the important actions.
- Read story is a separate link. Like, Follow and Share are separate controls. Avoid turning the whole card into a clickable wrapper.
- Validate at 320, 390, 768, 1024 and 1440 CSS px, with long names, URLs, tags and 200% text zoom. Prevent overflow through layout constraints and wrapping, not a global overflow-x clip.

## Story card anatomy

| Part | Proposed treatment | Behaviour / source |
| --- | --- | --- |
| Author line | Small real avatar or local initials, author name and publication date. Follow is secondary but visible. | Preserve author identity and follow state. Omit missing handles; no synthetic follower count. |
| Context | Restrained story type where real data supports it; clear premium or restricted label where relevant. | Do not infer genre or mood with a model. Public feed already contains published entries. Distinguish publication date from date of the remembered event in details. |
| Title | The visual anchor: approximately 26–32 px on desktop and 23–27 px on mobile, with a scoped editorial serif trial. | Reuse the landing page's local serif treatment for the prototype; retain existing body and brand fonts. Use a real heading and link to `/story/[id]`. Long titles wrap. |
| Excerpt | Comfortable body text, approximately 16–18 px, with 1.6 line height and a deliberate 4–6 line preview. | Keep the author's words and paragraph boundaries. Premium cards use only the permitted teaser. Full reading remains on the reader route. Never generate an AI summary for the card. |
| Editorial detail | One thin rule or restrained page-edge cue. Gold is a small accent; blue signals action; purple is reserved for relevant supporting detail. | Decoration is CSS and aria-hidden. It must not imply that a story is recommended, verified or more valuable. |
| Tags / details | A few visible tags, with an accessible expansion for additional tags and existing supporting metadata. | Preserve information without making badges dominate. Stable disclosure state per story; no hover-only information. |
| Footer | Like with real count/state, Share and an explicit Read story link. Supporting counts can sit in details where useful. | Preserve handlers, disabled/pending states, unauthenticated behaviour and error recovery. Do not expose a new Save/Bookmark control without persistence. |
| Audio | A small Audio included label only when `has_audio` is true. | No play button, duration, voice preview or waveform presented as measured audio unless a permission-safe playback feature is separately implemented. |

Use one consistent default feed card. Text-only entries must look complete. An optional cover treatment can follow later, once author-selected images, permissions, alt text and a feed projection exist. Do not assign generated photographs to real people's memories. Never use row index to label a card as featured or Chapter 01.

## Visual craft and interaction

- Preserve the logo and `styles/design-system.css` brand tokens. Light mode uses current neutral surfaces with restrained warmth; dark mode uses current navy/ink surroundings and readable card surfaces. Do not recolour the platform to match an unrelated concept.
- Introduce editorial contrast through story titles, spacing and composition before adding font downloads. The serif experiment is scoped to feed story headings, not a site-wide font replacement.
- Use a modest corner radius, fine dividers and selective shadow. Avoid a wall of gradients, glass panels, glowing badges or identical floating tiles.
- A hovered title can reveal an underline; keyboard focus receives an equally clear state. Limit optional transitions to about 120–180 ms. Cards should remain stable while reading, with no tilt, parallax, autoplay, continuous shimmer or layout jump after a reaction.
- Support reduced motion, keyboard navigation and light/dark contrast. Text must meet WCAG AA contrast (4.5:1 for normal text); controls and focus indicators need sufficient contrast against adjacent colours. Do not rely on colour alone.
- Keep existing content visible while a filter refreshes and announce loading/results politely where appropriate. Maintain distinct initial loading, empty feed, no search results, empty Following and failure/retry states. Skeletons should match the final geometry.
- No new inference calls, polling or animation libraries. No WebGL in the scrolling feed. Any optional book/paper depth is static CSS confined to the recording invitation.

## Scope and implementation sequence

### 1. Review the concept

Create a responsive visual prototype using clearly labelled fictional entries, including a long text-only entry and a normal short entry. Review desktop and mobile, light and dark, with the existing brand visible. The concept must show a complete first screen and realistic card hierarchy, not just a polished isolated tile.

Prefer the owner's existing design where a proposed change cannot show a clear benefit. Agree the direction before replacing application UI. The prototype is not a claim that new actions or capabilities exist.

### 2. Implement the feed presentation

Start a short-lived feature branch from current master in an isolated checkout, preserving unrelated work. Scope changes primarily to:

- `app/social/SocialPageClient.tsx`: compact Home composition, reading controls and helpful sidebar.
- A dedicated feed card component or explicit feed presentation in `components/StoryCard.tsx`: avoid changing compact/library variants by accident.
- A scoped feed stylesheet; reuse existing tokens, icons and component primitives.
- Relevant existing feed/component/browser tests, plus fixtures for missing and adversarial content.

Keep feed filtering, pagination, mutations, auth and storage contracts unchanged unless a separately identified defect requires a small reviewed correction. No database migration or provider configuration change is expected for this presentation iteration. eBrain, billing and payments retain their current behaviour.

### 3. Verify behaviour and craftsmanship

| Area | Required evidence |
| --- | --- |
| Reading | Title and Read story open the correct UUID; full content remains readable; premium excerpts do not reveal locked text. No nested interactive elements. |
| Social actions | Like/Unlike and Follow/Following reflect actual state; request failure restores state and provides feedback; Share cancellation does not produce an unhandled rejection. No decorative active controls without behaviour. |
| Feed controls | All three tabs, search clearing, no-result/error distinctions and previous/next cursor navigation retain their semantics. Viewer changes do not share private or user-specific state. |
| Content resilience | Null/invalid dates, missing avatars, empty titles, long handles, many tags, emoji, RTL text, unbroken strings and multi-paragraph stories remain usable. Date fallback does not show Invalid Date. |
| Shared components | Library, profile and story-reader links remain correct; compact variants and existing wrappers do not acquire nested links. |
| Accessibility | Keyboard-only journey, readable focus, accessible names/state, screen reader reading order, reduced motion, contrast and 200% zoom. Mobile touch targets remain usable. |
| Visual review | Real browser screenshots at the stated widths; light/dark modes; empty/loading/error states; no horizontal overflow or clipped controls. Owner review compares the complete Home with the existing release. |
| Efficiency | No extra inference or per-card API request introduced by the redesign; compare requests and built route assets against baseline. No new font/animation dependency by default. Prefer bounded DOM and existing cursor pagination. |

Use deterministic component and browser assertions. This change needs no LLM judge. At the implementation milestone run TypeScript, the appropriate tests and a production build. Use existing CI and the required exact-artifact production audit before a later authorized promotion, then verify delivered UI and authenticated behaviour. A green preview alone is not proof of production delivery.

## Success criteria

- A visitor can identify the author, title, excerpt and Read action at a glance.
- A returning user can create a story or open their archive directly from Home.
- More of the first screen is devoted to actual stories than the existing stacked introductory sections, without shrinking text or hiding useful controls.
- Text-only and short entries look considered, not unfinished; longer entries are easy to browse and open in full.
- The owner's brand, useful information and working journeys remain recognisable.
- No new inference cost, payment dependency or private-media exposure is introduced.

Optional later work: author-controlled story artwork, bookmarks with real persistence, safe voice playback and draft continuation backed by actual records. These are separate feature decisions, not promises in the first redesign.
