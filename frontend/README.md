# PEC Connect frontend

Standalone Next.js App Router frontend for the PEC Connect private networking platform. Authentication is handled by Supabase; all application data is read from and written to the separate backend API using the user's bearer token.

## Local development

Requirements: Node.js 22.13+ and npm. Start the backend first by following [`../backend/README.md`](../backend/README.md).

1. Copy `.env.example` to `.env.local` and set the Supabase project and backend URL.
2. Install dependencies with `npm install`.
3. Start the frontend with `npm run dev`. It listens on `http://localhost:3001`; the backend defaults to `http://localhost:3000`.
4. Open `http://localhost:3001/login`. Google and LinkedIn OIDC must be configured in Supabase; see the backend README for provider setup.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL used for cookie-based authentication |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public Supabase anon key |
| `NEXT_PUBLIC_API_BASE_URL` | Backend origin (for example `http://localhost:3000`) |
| `NEXT_PUBLIC_SITE_URL` | Frontend origin (for example `http://localhost:3001`) |
| `NEXT_PUBLIC_TERMS_VERSION` | Consent version required by the frontend; defaults to `1.0` |
| `NEXT_PUBLIC_PRIVACY_VERSION` | Consent version required by the frontend; defaults to `1.0` |

Never put a Supabase service-role key in the frontend environment. Supabase is used only to establish and refresh the user's auth session; feature data stays on the backend.

## Seeded development data

From `../backend`, start local Supabase and run `npx supabase db reset`. Alternatively, with local Supabase already configured, run `npm run db:seed` from the backend directory. The seed creates `student@pec-connect.test` and `alumni@pec-connect.test`, example communities, posts, a mentor with an availability slot, a referral, an interview experience, a startup listing, and an upcoming event. Newly created sample-user passwords are random and printed once by the seed command; existing sample accounts are not given a new password.

The login page intentionally supports Google and LinkedIn OIDC only. The sample accounts are backend fixtures, not credentials that can be entered into the frontend. To exercise authenticated frontend flows, sign in with a locally configured OAuth identity that has a corresponding verified backend profile, current consents, and the desired onboarding state. The seeded mentor and content are available to authenticated test users after database seeding.

## Project structure

- `src/app`: App Router pages and layouts; public/legal routes are separate from the protected workspace.
- `src/components`: shared auth, layout, feature, and UI components.
- `src/features`: feature-specific UI, API hooks/helpers, and auth route-state logic.
- `src/lib/api`: authenticated `apiFetch` wrapper, generated OpenAPI request types, and typed feature operations.
- `src/app/globals.css`: theme tokens and shared responsive styles.

The workspace auth gate checks consent, verification, onboarding, and account status before rendering feature routes. `src/proxy.ts` prevents unauthenticated access; the server API remains authoritative for permissions. User-generated text is rendered as text and no token is manually saved to localStorage.

OpenAPI request types are generated from the backend document with `npm run generate:api-types`. The current backend OpenAPI file does not describe successful response bodies, so response DTOs are validated in the frontend from the actual route implementations. See [`BACKEND_GAPS.md`](./BACKEND_GAPS.md) for missing capabilities and contract mismatches.

## Commands

```bash
npm run dev
npm run build
npm start
npm run typecheck
npm run lint
npm test
npm run test:e2e
npm run generate:api-types
```

Playwright smoke tests include the unauthenticated login gate. Onboarding and booking E2E cases require pre-authenticated local Playwright state files and a disposable seeded backend account; their setup variables and safety notes are documented in `tests/e2e/README.md`.

## Current status

Phase 1 and Phase 2 routes and backend-supported actions are implemented with known limitations documented in `BACKEND_GAPS.md`. Phase 2 includes placement/interview experiences, resume reviews, startup listings, events and RSVPs, reputation, badges, and shared PEC context on member profiles. Browser behavior has not been validated against a live Supabase project or real backend data. Accessibility and responsive styles are implemented, but no formal WCAG audit or Lighthouse score has been completed.
