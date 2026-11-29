# Student video playback and session reliability

Student inactivity tracking previously counted input events but ignored video playback. Advancing a course or Live recording now refreshes the existing student idle timer and throttled interaction heartbeat. Capture listeners observe native media events, including fullscreen players; only explicitly marked student videos qualify. Staff/admin policies, JWT lifetime, course completion and access checks are unchanged.

Playback must advance with plausible elapsed time. Paused, ended, seeking, stalled, hidden background and untrusted synthetic events do not extend sessions. Native mobile fullscreen and picture-in-picture can continue when the browser marks the document hidden. Activity pulses are limited to one per 15 seconds, using the existing one-minute heartbeat limit. There is no new polling interval or cron. Course videos use inline playback and metadata preloading; a failed video shows a bilingual reload/help panel. Course grid columns can shrink on narrow screens.

## Diagnostics

The existing authenticated engagement endpoint stores `playback_diagnostic` events under `playback_session`. Reasons are `playback_started`, `playback_error`, `playback_stalled` (15 seconds of buffering), `progress_save_failed`, `idle_logout`, and `auth_redirect`. Inspect `metadata` for the event ID, client `reportedAt`, version, coarse browser/platform, visibility/connectivity/fullscreen, content kind/ID, playback second, pause/end/seek flags and numeric media readiness/network/error codes. Database `created_at` is ingestion time; a replayed event can arrive after the incident.

No raw media URLs, query strings, raw user-agent, cookies, passwords, messages or device fingerprint are collected. Collection is capped at 24 events per tab/account/hour, with one matching reason/content event per minute. Up to 12 pending events survive in tab session storage for a day, within the same account. Failed sends are retried on the same account's next authenticated initialization; an account switch discards the previous queue. Successful writes can be duplicated if acknowledgement is lost: correlate by metadata event ID. Delivery is best effort if a tab is closed, storage is unavailable, the network fails or the hourly cap is reached. Existing engagement retention applies; no new schema or public write endpoint is introduced.

## Verification

Regression coverage exercises prolonged advancing playback, pause/stall/hidden/seek/end/synthetic events, staff expiry, fullscreen/PiP, buffering cleanup and diagnostic privacy, bounded storage, retry and account isolation. Browser checks use locally generated synthetic media, intercepted API writes, Arabic/English and mobile/desktop layouts. Physical-device behavior and the customer's exact original failure remain subject to follow-up; a confirmed idle defect does not prove every immediate video exit has that cause.
