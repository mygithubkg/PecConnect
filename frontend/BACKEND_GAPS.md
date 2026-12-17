# Backend gaps and contract mismatches

This list records requested frontend behavior that cannot be completed without backend support. The frontend does not invent API routes or fabricate application data.

## Missing API capabilities

- **Profile photos:** there is no authenticated profile-photo upload endpoint. Resume review uploads are implemented separately; manual verification proofs are supported by the backend.
- **Consent versions:** there is no endpoint advertising the current Terms and Privacy versions. The frontend versions are configured with `NEXT_PUBLIC_TERMS_VERSION` and `NEXT_PUBLIC_PRIVACY_VERSION`.
- **Mentor discovery/profile:** there is no mentor directory or public mentor-profile endpoint for mentor-specific topics and details. Discovery uses member directory results filtered by `open_to_mentoring`; profile data is limited to the member endpoint and available mentor stats, reviews, and slots.
- **Booking lists and inbox:** `POST /api/v1/bookings` and status transitions exist, but there is no `GET` endpoint for a user's bookings or mentor's incoming requests. The frontend can request a session but cannot display or manage session lists.
- **Referral management:** `GET /api/v1/referrals/{id}` and a close-post operation are absent. Referral listing supports company, location, and job type filters, but not work mode or deadline. There are no endpoints for a user's own posts or application list.
- **Reports and moderation notices:** users cannot retrieve their submitted report history or moderation notices/actions against their content.
- **Notifications:** there is no dedicated unread-count endpoint, so the unread badge depends on the notifications list response.
- **Say hi / chat & community members:** implemented via `/api/v1/communities/[id]/messages`, `/api/v1/communities/[id]/members` (privacy-filtered profiles), `/api/v1/dms`, `/api/v1/blocks`, `/api/v1/chat/attachments/*`, and Supabase Realtime WebSockets.
- **Phase 2 management:** placement/interview experiences, startup listings, event listings and RSVPs, resume-review requests, reputation, badges, and shared profile context have API support. There are no admin/moderator management screens for these new content types, and no profile-photo uploads.

## Contract and access issues

- **OpenAPI success schemas:** the backend OpenAPI document omits successful response schemas. Generated types therefore describe request/path/query contracts only; response types are validated against the backend route implementations in the frontend.
- **Notification read request body:** the `PATCH /api/v1/notifications/{id}` handler requires `{ "read": true }`, but this request body is missing from the OpenAPI operation. The frontend uses an authenticated request for this operation rather than relying on the incomplete generated contract.
- **Appeals for restricted accounts:** an appeals endpoint exists, but shared backend authentication rejects suspended or banned accounts before they can use it. The frontend cannot make the appeal flow usable for those users until the backend permits the appropriate restricted access.

## Current UI behavior

Unavailable actions are shown as clear limitations or omitted rather than represented as successful. Phase 2 feature pages use the backend APIs; no fake session data or upload URLs are synthesized. Startup and resume-review participant identifiers are redacted when the viewer is not entitled to see them, and experience author details respect profile discoverability and anonymity.
