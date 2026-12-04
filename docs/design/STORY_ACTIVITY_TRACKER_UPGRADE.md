# Story, activity and Tracker upgrade

Scope: web story reader and public feed sharing, shared navigation, notification inbox, daily Tracker and the OAuth success destination. Preserve the eStories logo and palette, existing APIs, auth identity and Firefox same-origin refresh. No migrations, provider changes or mobile release.

## Journeys

- Story and feed share buttons open a keyboard-accessible menu: WhatsApp, Facebook, X, LinkedIn, email, native device sharing when available, and copy. Share only a clean story path and title. Private stories have no social links and explain that a link does not grant access. No share SDK or tracking pixel is added.
- Story reading tools show an estimated reading time. The existing reader typography, text size controls, audio restrictions, author editing and continuation actions remain. Verification copy says only that on-chain verification is coming soon.
- Successful Google callbacks default directly to `/home`, the existing feed. Validated task destinations survive login; onboarding still runs when needed. Missing codes and exchange failures retain their existing error path.
- Desktop navigation and the five-item mobile bar expose Tracker. Profile stays in the account menu. The notification bell uses an accessible popover with Escape/focus restoration and an always-visible full-inbox link.
- The inbox provides All activity and server-filtered Unread, load-more pagination, read/delete actions, retryable errors, loading and empty states. The bell and inbox synchronize successful mutations. Stored notification links pass a same-origin route allowlist before navigation. Previous-account rows and late responses are discarded.
- Tracker keeps the local calendar date, counts only current habits and exposes labeled keyboard controls. Failed saves retain a visible unsaved snapshot and explicit retry. Failed deletion leaves the habit visible. No AI runs on page load. Optional journal assistance first saves the check-in, creates an editable draft, then requires an explicit private journal save.

## Validation and limits

Unit tests cover redirects, unsafe notification links, pagination failures, cross-account response isolation, synchronized read state, sharing/privacy, Tracker save retry, deletion failure and review-before-save. Compiled Chromium and Firefox fixtures cover the inbox, Tracker, navigation, narrow widths, both themes and existing reader behavior. All fixture traffic is isolated from live providers.

Full lint/types/build/security and browser results must be attached to the exact release commit before production promotion. Local worker startup failure is not a passing test. UI fixtures do not prove live Google OAuth or provider inference. No production customer data, recordings, payments or paid inference are used to test this change. Existing server quotas, authorization and storage privacy remain authoritative. Check-ins and generated drafts are not an offline synchronization feature; a visible unsaved warning is not durable storage. A network-ambiguous journal save needs reconciliation before retrying to avoid duplicate entries.

Same-account profile refreshes replace the auth token helper. Tracker and notifications read its latest version through a ref, so a background refresh cannot reload an unsaved check-in or reset loaded inbox pages. Regression tests replace the callback while retaining the owner and verify both preserved state and fresh credentials.

The historical daily-log schema permits null completion arrays, notes and moods. The client normalizes nullable values for display and serializes only the editable fields. Existing text and custom moods survive unchanged; opening the page does not write converted defaults. Nullable-row regression tests protect this compatibility.
