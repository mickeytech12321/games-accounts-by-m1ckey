# games-accounts-by-m1ckey

Central accounts site for Mickey's games (Guess the Number, Khed3a,
Question Roulette, Elso7ab Party). One login — email/password or Google,
protected by Cloudflare Turnstile — against the shared gaming Supabase
project, landing on a profile page (username, display name, photo,
preferred language) that reads/writes the shared `profiles` table.

Standalone for now: no game redirects here yet.

## Environment variables

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY`
- `NEXT_PUBLIC_GOOGLE_SIGN_IN_ENABLED` (`true`)
- `TURNSTILE_SECRET_KEY` (server-only; verifies the captcha before the
  Google OAuth redirect, same widget secret the games use)

## Develop

```bash
npm install
npm run dev
```
