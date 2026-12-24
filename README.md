# games-accounts-by-m1ckey

Central accounts site for Mickey's games (Guess the Number, Khed3a,
Question Roulette, Elso7ab Party). One login — email/password or Google,
protected by Cloudflare Turnstile — against the shared gaming Supabase
project, landing on a profile page (username, display name, photo,
preferred language) that reads/writes the shared `profiles` table.

The session lives in a persistent cookie on this domain (400-day
`maxAge`), so a player who signed in once is not asked again. Games send
players here with `?return_to=<game URL>`; when a session already exists
the player bounces straight back with a one-time magic-link token hash
in the URL fragment (`#sb_token_hash=…&sb_type=magiclink`), which the
game exchanges via `verifyOtp` for a session of its own. This site's
session tokens never leave this domain — sharing one refresh token
across origins breaks under refresh-token rotation. The game cards on
the home page are buttons that open each game the same way.

## Environment variables

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY`
- `NEXT_PUBLIC_GOOGLE_SIGN_IN_ENABLED` (`true`)
- `TURNSTILE_SECRET_KEY` (server-only; verifies the captcha before the
  Google OAuth redirect, same widget secret the games use)
- `SUPABASE_SERVICE_ROLE_KEY` (server-only; mints the one-time game
  handoff token hash. Without it the handoff falls back to the legacy
  shared-session fragment, which must not stay the permanent path)

## Develop

```bash
npm install
npm run dev
```
