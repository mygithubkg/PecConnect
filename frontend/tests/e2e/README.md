# Playwright smoke tests

Run `npm run test:e2e` from `frontend`. Playwright starts the development server on port 3001 unless `PLAYWRIGHT_BASE_URL` points to an existing server. Configure `.env.local` and run the backend with local Supabase for end-to-end testing.

The login-gate test requires no authenticated browser state. The onboarding test requires `PLAYWRIGHT_ONBOARDING_STATE` to point to a Playwright storage-state file for a legitimate OAuth session whose backend account has accepted the current consent versions, is verified, and has incomplete onboarding. The booking test requires `PLAYWRIGHT_BOOKING_STATE` for a verified, onboarded test member and `PLAYWRIGHT_MENTOR_ID` for a seeded mentor with an available slot.

Use only disposable local test accounts and a local database. The booking test creates a real booking request; reset the local database or reseed a fresh slot before repeating it. Do not commit storage-state files: they contain live session cookies. OAuth state must be obtained through the configured Supabase login flow; the tests do not bypass authentication or use localStorage tokens.
