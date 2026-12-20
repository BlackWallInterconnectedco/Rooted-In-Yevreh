# Rooted Social + Video Studio — initial isolated implementation

Base: deployed admin release `19edfbf89f911118622d20c66dd7313e2459ff7b`. Branch: `dev/rooted-social-video-studio`. Keep production domain and database unchanged.

## Implemented
- Owner-only Social Studio in both original and React administration navigation. Six platform account cards, accurate disconnected state, multi-channel caption and platform overrides, local image/video attachment, visual preview, session-only drafts, planning date, downloadable manual posting plan, device share if supported and caption copying. Existing blog/video draft text can be imported; signed/private URLs are removed and blocked from exports.
- Videos tab upgrades the existing private draft workflow: local preview, direct HTTPS MP4/WebM preview, aspect ratios, sound level, non-destructive range preview, draft save, open, and social caption handoff. Only an audio toggle is visible on the video; tap/keyboard plays/pauses, playback pauses out of view, and prefers-reduced-motion is respected. Direct member video playback uses this same sound-only helper. External embeds remain links.
- Private video upload reuses the existing authenticated 20 MB media upload and own-asset validation; no bucket or public access change. Private uploaded video is a draft asset, not an approved public/member delivery asset.
- An author/revision-scoped video update API is implemented but disabled until the isolated database candidate policy is verified with owner/editor/revoked/anonymous and stale revision fixtures. Without the flag, saved drafts can be opened and saved as a new draft. An external media link change also creates a new draft. Never enable `ROOTED_VIDEO_EDIT_ENABLED` on production without separate review.
- `tests/fixtures/studios-preview.html` is an isolated visual fixture using fictional in-memory records, not real sign-in, persistence, upload or publication. The four-second branded fixture clip contains a quiet synthetic test tone. Remove fixture page/video before a production release.

## Gates and outstanding work
1. Test browser and mobile touch behavior, including video audio toggle, reduced motion, preview range and responsiveness.
2. The isolated Supabase project must accept schema inspection and private media tests; an initial connector inspection returned a database authentication error. No migration was applied. Rehearse `video-draft-edit-candidate.sql` only on a disposable/test database after verifying its current draft policies and grants.
3. Register platform developer applications; configure approved redirect origins, scopes, server-only credentials, state/PKCE where supported, token rotation/revocation and encryption. Verify provider-specific capabilities before any live connection. Account cards do not authenticate or simulate authorized accounts.
4. Implement durable owner-only social drafts, authorization, explicit publication review, provider-specific media and caption validation, idempotent scheduling and delivery receipts, retry history and analytics. Current planning dates are not automated jobs.
5. Implement actual exported trim/framing/audio mixing, cover and captions after reviewing supported formats and processing limits. Current video adjustments change preview only.
6. Test exact final isolated build with a disposable account, confirm no live database/credentials, then request client approval before production.
