# Recording studio and editor upgrade

Continue the Home, Archive and reader design with a two-part workspace: find your words, then review and save. Keep the eStories logo, blue/purple/gold palette, both themes and glowing microphone. Use the existing icons, fonts and CSS; add no package or generated asset.

## Experience

- Keep monologue, typing and guided dialogue. Mode cards describe each choice; changing modes retains text and interview answers.
- Keep the microphone glow and reduced-motion behavior. Show permission failures inline and leave typing available.
- Add native local-audio playback and a download link. Use object URLs with explicit cleanup and `preload="none"`; previewing never uploads audio. Explain that text drafts cannot restore audio.
- Give the editor clear title, memory date, story type, text, editing tools and visibility sections. Keep the existing story-type visibility defaults, and make the resulting visibility and public IPFS implications clear before saving.
- Preserve optional AI enhancement, revert, browser read-aloud, continuation, private/public save payloads and the existing post-save reader destination.
- Show actual browser-draft status and recovery. Keep account/continuation-scoped keys and flush the latest text on page hide, tab hiding and unmount. Storage failure does not block writing and is shown explicitly; browser drafts are not vault-encrypted.
- Block editor/save/mode changes during capture or an interview operation. Do not disable the recording stop control. Lock an in-flight save against repeated submission; failures retain the author's text for an explicit retry.
- Cancel this studio's read-aloud when recording begins or the studio unmounts.
- Remove inaccurate blockchain-storage and unconditional IPFS-readiness claims. On-chain verification remains coming soon. Do not change AI admission, quotas, providers, auth, backend storage or database schemas.

## Verification

Existing recording tests retain private/public save and audio-publication boundaries. Added tests cover owner-scoped recovery, latest-edit flush, unavailable storage, saving during capture, failed saves without automatic retries, pending interview permission/activity, and preview URL cleanup.

Compiled Chromium/Firefox fixtures cover recovery, reversible AI edits, explicit private-save retry and its payload, guided dialogue with provider failure/manual finish, denied microphone access and local audio after a failed transcription. All API/provider responses and media are synthetic. Capture desktop/mobile light/dark screenshots and assert no horizontal overflow.

Use hosted CI for full types, production build and browser checks. A fixture pass is not a physical microphone, real media-transcription, provider-consent or live-payment test. Any production promotion still requires a separate exact-artifact audit and delivery verification.

The first hosted run passed types, lint and 365 unit cases, but found an inherited-capability error in the preview fallback test and a newly updated WebSocket advisory. The corrected fallback explicitly removes `createObjectURL`. Existing `ws` overrides advance within their current major versions to 7.5.14 and 8.23.0 for [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr). No security gate is relaxed. The focused preview tests pass locally; the refreshed lockfile audit contains no `ws` advisory. Full hosted checks on the corrected candidate remain required.
