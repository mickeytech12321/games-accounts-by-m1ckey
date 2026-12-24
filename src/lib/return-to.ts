/**
 * Central-login return destinations.
 *
 * A game sends the player here with `?return_to=<game URL>`; after sign-in
 * (or immediately, when already signed in) we bounce back to that URL with
 * a one-time magic-link token hash in the URL fragment. The game exchanges
 * it via `auth.verifyOtp()` for its OWN session and strips the fragment.
 *
 * Why not hand over this site's session tokens? Every origin would then
 * hold a copy of the same refresh token. With refresh-token rotation on,
 * one origin refreshing twice makes another origin's copy stale, and using
 * that stale copy revokes the whole session — the player gets asked to
 * sign in again. A per-game session avoids that entirely.
 *
 * return_to is validated against an allowlist of Mickey's own game origins
 * ONLY — anything else is ignored (no open redirect). Adding another
 * game later = one more entry in ALLOWED_GAMES.
 */

interface AllowedGame {
  /** Production origin, exact match. */
  origin: string;
  /**
   * Optional pattern for this project's Vercel preview/branch-alias hosts
   * under Mickey's team scope (e.g.
   * question-roulette-by-m1ckey-git-feat-x-mickeytech12321s-projects.vercel.app).
   * The team-slug suffix means the host belongs to Mickey's Vercel team.
   */
  previewHostPattern?: RegExp;
}

const ALLOWED_GAMES: AllowedGame[] = [
  {
    origin: 'https://question-roulette-by-m1ckey.vercel.app',
    previewHostPattern:
      /^question-roulette-by-m1ckey[a-z0-9-]*-mickeytech12321s-projects\.vercel\.app$/,
  },
  {
    origin: 'https://guess-the-number-by-m1ckey.vercel.app',
    previewHostPattern:
      /^guess-the-number-by-m1ckey[a-z0-9-]*-mickeytech12321s-projects\.vercel\.app$/,
  },
  {
    origin: 'https://khed3a-by-m1ckey.vercel.app',
    previewHostPattern:
      /^khed3a-by-m1ckey[a-z0-9-]*-mickeytech12321s-projects\.vercel\.app$/,
  },
  {
    origin: 'https://elso7ab-party-by-m1ckey.vercel.app',
    previewHostPattern:
      /^elso7ab-party-by-m1ckey[a-z0-9-]*-mickeytech12321s-projects\.vercel\.app$/,
  },
];

/**
 * Validate a return_to value. Returns the normalized absolute URL string
 * when it points at an allowlisted game origin, otherwise null.
 * Only the origin + path + query survive; any fragment is dropped.
 */
export function safeReturnTo(value: string | null | undefined): string | null {
  if (!value || typeof value !== 'string' || value.length > 2048) return null;
  if (/[\x00-\x1f\x7f\\]/.test(value)) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  const allowed = ALLOWED_GAMES.some(
    (game) =>
      url.origin === game.origin ||
      (game.previewHostPattern?.test(url.hostname) ?? false),
  );
  if (!allowed) return null;
  url.hash = '';
  return url.href;
}

/**
 * Build the bounce-back URL with a one-time token hash in the fragment
 * (never the query string, so it stays out of server logs and referrers).
 * The game calls `verifyOtp({ token_hash, type: 'magiclink' })`, which
 * mints a session that belongs to that game alone.
 */
export function returnUrlWithTokenHash(returnTo: string, tokenHash: string): string {
  const url = new URL(returnTo);
  const fragment = new URLSearchParams({
    sb_token_hash: tokenHash,
    sb_type: 'magiclink',
  });
  url.hash = fragment.toString();
  return url.href;
}

/**
 * Legacy fallback, used only while the server-side handoff key is not
 * configured yet: bounce back with this site's session in the fragment.
 * Games still accept it during the transition, but it shares one refresh
 * token across origins, so it must not become the permanent path.
 */
export function returnUrlWithSession(
  returnTo: string,
  session: { access_token: string; refresh_token: string },
): string {
  const url = new URL(returnTo);
  const fragment = new URLSearchParams({
    sb_access_token: session.access_token,
    sb_refresh_token: session.refresh_token,
  });
  url.hash = fragment.toString();
  return url.href;
}
