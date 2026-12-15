# Backend gaps and contract mismatches

This list records requested frontend behavior that cannot be completed without backend support. The frontend does not invent API routes or fabricate application data.

## Missing API capabilities

- **Uploads:** no authenticated upload endpoints exist for profile photos, manual verification proofs, or resumes. Profile photos and resumes cannot be attached; verification requests can be submitted without proof.
- **Consent versions:** there is no endpoint advertising the current Terms and Privacy versions. The frontend versions are configured with `NEXT_PUBLIC_TERMS_VERSION` and `NEXT_PUBLIC_PRIVACY_VERSION`.
- **Mentor discovery/profile:** there is no mentor directory or public mentor-profile endpoint for mentor-specific topics and details. Discovery uses member directory results filtered by `open_to_mentoring`; profile data is limited to the member endpoint and available mentor stats, reviews, and slots.
- **Booking lists and inbox:** `POST /api/v1/bookings` and status transitions exist, but there is no `GET` endpoint for a user's bookings or mentor's incoming requests. The frontend can request a session but cannot display or manage session lists.
- **Referral management:** `GET /api/v1/referrals/{id}` and a close-post operation are absent. Referral listing supports company, location, and job type filters, but not work mode or deadline. There are no endpoints for a user's own posts or application list.
- **Reports and moderation notices:** users cannot retrieve their submitted report history or moderation notices/actions against their content.
- **Notifications:** there is no dedicated unread-count endpoint, so the unread badge depends on the notifications list response.
- **Say hi / chat:** there is no direct chat-request or say-hi endpoint.
- **Community member details:** community member listing returns user IDs and roles, not privacy-filtered member profiles.

## Contract and access issues

- **OpenAPI success schemas:** the backend OpenAPI document omits successful response schemas. Generated types therefore describe request/path/query contracts only; response types are validated against the backend route implementations in the frontend.
- **Notification read request body:** the `PATCH /api/v1/notifications/{id}` handler requires `{ "read": true }`, but this request body is missing from the OpenAPI operation. The frontend uses an authenticated request for this operation rather than relying on the incomplete generated contract.
- **Appeals for restricted accounts:** an appeals endpoint exists, but shared backend authentication rejects suspended or banned accounts before they can use it. The frontend cannot make the appeal flow usable for those users until the backend permits the appropriate restricted access.

## Current UI behavior

Unavailable actions are shown as clear limitations or omitted rather than represented as successful. The home feed and feature pages use only existing APIs; no fake session data, upload URLs, unread totals, or private profile fields are synthesized.
