# PEC Connect API

Standalone Next.js App Router API server for PEC Connect. It has no application UI; `/api/health`, `/api/v1/health`, and `/docs` are the public utility routes. Protected API routes use Supabase bearer tokens.

## Local setup

Requirements: Node.js 22.13+ and a Supabase project with database access.

1. Copy `.env.example` to `.env.local` and fill in the values.
2. Install dependencies with `npm install`.
3. For a local Supabase database, start Supabase and apply migrations plus seeds:

   ```powershell
   npx supabase start
   npx supabase db reset
   ```

   For a hosted database, link the project and apply migrations with `npx supabase link --project-ref YOUR_PROJECT_REF` and `npx supabase db push --remote`. Then run `npm run db:seed` only against a local Supabase URL; it creates throwaway sample accounts and content.
4. Start the server with `npm run dev`. The API listens on `http://localhost:3000`.
5. Run checks with `npm test`, `npm run lint`, and `npm run build`.

The `auth.users` trigger creates a profile and default privacy settings for each newly registered account. The follow-up migration backfills those rows for Auth users that existed before the trigger was installed.

## Environment

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_ANON_KEY` | Server-side user-scoped Supabase client |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only system/admin operations; never expose to the frontend |
| `FRONTEND_URL` | Single allowed browser origin |
| `PEC_EMAIL_DOMAINS` | Comma-separated auto/OTP verification domains; defaults to `pec.edu.in` |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Distributed rate-limit storage |
| `RESEND_API_KEY`, `EMAIL_FROM` | OTP email delivery |
| `CRON_SECRET` | Bearer secret for `/api/v1/cron/expire-bookings` |
| `TERMS_VERSION`, `PRIVACY_VERSION` | Current versions required for verified members |

No in-memory rate-limit fallback is used. OTP and booking-write endpoints return `503 RATE_LIMIT_UNAVAILABLE` until Upstash is configured.

## Authentication provider configuration

In Supabase Dashboard → Authentication → Providers:

1. Enable Google and configure the Google OAuth client ID/secret. Add the Supabase callback URL shown by the provider setup to the Google OAuth client's authorized redirect URIs.
2. Enable LinkedIn OIDC (`linkedin_oidc`) and configure the LinkedIn client credentials and callback URL shown by Supabase. In the LinkedIn developer portal, enable the OIDC sign-in product and allow the same callback URL.
3. Add the frontend origin and any local development callback URLs to Supabase's Authentication URL Configuration.
4. The frontend completes OAuth with Supabase and sends the resulting access token as `Authorization: Bearer <token>` to this API. This API never accepts passwords or trusts a client-supplied Google hosted-domain claim. Google verification requires a Supabase-verified email, the trusted Google provider identity, and a server-side domain allowlist match.

Provider dashboard labels and callback URLs may vary with Supabase and identity-provider updates; use the exact callback URL displayed by the current Supabase project.

## API and security notes

- The OpenAPI document is served as JSON from `/docs`.
- User-scoped database operations use the request's bearer JWT. Explicit system paths (OTP issuance/consumption, moderation decisions, booking transactions, and scheduled expiry) use the service-role client or narrowly granted database functions.
- The database migration enables RLS on all Phase 1 tables, limits profile columns available to authenticated clients, masks directory fields through a view, and keeps verification proofs in a private bucket.
- The shared auth wrapper enforces account status, verification gates, and current consent versions.
- Rate limit policy is server-side in `src/lib/ratelimit.ts`; per-user and per-IP keys are used for write paths implemented so far.
- Error responses use `{ "error": { "code": "...", "message": "..." } }`; request IDs are returned in `X-Request-Id`.

## Assumptions

- Only `pec.edu.in` is an automatic/OTP verification domain by default; institutions can be added through `PEC_EMAIL_DOMAINS`.
- A user is considered a recent alumnus if they graduated in the current year or either of the prior two years; older alumni are established. Entrepreneur status requires a privileged administrative update.
- Google auto-verification is based on Supabase's server-verified provider identity and confirmed email, not the browser's OAuth claims.
- The seed script is restricted to local Supabase hosts, creates throwaway sample accounts with random passwords, and seeds sample communities, posts, a mentor, availability, a referral, an interview experience, a startup, and an upcoming event.
- Private manual-review proof uploads are limited to PDF/JPEG/PNG and 10 MiB. Admin reviewers can request a short-lived signed URL for a submitted proof.
- Account removal should be run through Supabase Auth deletion so dependent user data is removed via foreign-key cascades and audit history remains with a null actor.
- LinkedIn OIDC works only after the provider is enabled in the target Supabase project and its redirect configuration is correct.

## Phase 1 implementation status

Implemented: schema/migration and local seed data; health and OpenAPI routes; bearer auth, role checks, verification/consent/account-status gates; Google-domain and PEC-email OTP verification; manual verification requests and admin decisions; profile, privacy, consent, onboarding, export, deletion, and introductions; member directory; communities and membership; posts, comments, helpful marks, and accepted answers; booking creation/transitions/reviews and scheduled expiry; mentor profile, availability, recurring rules, statistics, and reviews; referrals and applications; reports, moderation, appeals, notifications, admin users/statistics/audit routes; distributed rate limits and Resend email adapter.

Verification completed locally: unit tests, TypeScript, lint, and production build. The Supabase migration has not been applied to a live/local database, and end-to-end tests against real Supabase RLS/storage are not included. Review those environment-dependent items before production deployment.

## Phase 2 implementation status

Implemented: placement/interview experience library with helpful marks; startup directory and founder listing management; events with timezone-aware dates and capacity-safe RSVPs; private PDF/DOCX resume-review uploads, assignment, feedback, and short-lived participant-only download links; ledger-based reputation, badges, all-time/monthly leaderboard; and privacy-aware shared PEC context and recognition on member profiles. The Phase 2 OpenAPI request contracts are included in `/docs` and frontend types are generated from that document.

The Phase 2 migration has not been applied to a local or production Supabase database. SQL behavior, RLS, storage policies, scheduled/trigger behavior, and authenticated flows therefore remain unverified against PostgreSQL/Supabase. No Phase 2 admin moderation screens or profile-photo upload endpoint are included.
