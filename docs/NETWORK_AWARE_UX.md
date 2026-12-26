# Network-aware learner experience

**Date:** 26 December 2026

## Why this exists

Recent user reviews of Canvas and Moodle describe confusing offline/login behavior, inconsistent autosave expectations, slow or failed uploads on unstable connections, and unclear feedback when a request has not completed. These are user-reported failure signals, not universal measurements. See the competitive research snapshot in the December 26, 2026 development notes and the linked review sources below.

## Implemented in this slice

The global app shell now includes a small, accessible offline notice:

- Listens to the browser `online` and `offline` events and removes listeners on unmount.
- Starts hidden until the client can read the browser network hint, avoiding server/client hydration mismatch.
- Appears only when `navigator.onLine` is false.
- Uses an SVG icon, Arabic RTL text, semantic status role and polite live announcement.
- Explicitly says that this is only the device's network hint; it does not claim Rander's servers are reachable or that any data has synchronized.

## Important limitations

- `navigator.onLine` is a browser hint, not a reliable internet or backend health check. A connected Wi-Fi network can still have no internet access.
- This notice does not queue arbitrary requests, retry uploads, or change save behavior.
- It does not imply cloud synchronization exists. Current learner data and notebooks remain device-local where the UI says so.
- Do not show a "synced" state based only on the browser's online event.

## Acceptance criteria for future network-aware workflows

1. Every write operation must expose distinct states: editing, saving locally, saved locally, queued for server, server-confirmed, conflict, and failed.
2. A server-confirmed state requires a validated server receipt tied to the current learner, document/attempt, command ID and revision.
3. A reconnect event may trigger a connectivity probe, but must not itself mark pending work as synchronized.
4. Retries reuse the same idempotency key and immutable payload; conflicts stop dependent writes until resolved.
5. Uploads must support progress, cancellation, retry and clear partial-upload recovery without duplicating the document.
6. On mobile and low-bandwidth connections, critical content should remain readable without waiting for optional media.
7. The UI must not erase in-memory edits after a failed local or remote write.

## Competitive review signals

- Canvas reviews mention offline login friction, inconsistent autosave across surfaces, and mobile parity concerns: https://www.g2.com/products/canvas-lms/reviews and https://www.g2.com/products/canvas-lms/reviews?page=6&qs=pros-and-cons
- Moodle reviews mention slow pages, quiz freezes, upload failures on unstable connections and unclear navigation: https://www.softwareadvice.com/lms/moodle-profile/reviews/
- Google Classroom reviews mention failed first-attempt uploads and limitations around non-Drive files: https://www.softwareadvice.com/lms/google-classroom-profile/reviews/

Individual reviews should guide failure-mode testing, not be treated as statistically representative.
