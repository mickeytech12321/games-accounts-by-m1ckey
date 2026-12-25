/**
 * Central-login return destinations.
 *
 * A game sends the player here with `?return_to=<game URL>`; after sign-in
 * (or immediately, when already signed in) we bounce back to that URL with
 * a one-time magic-link token hash in the URL fragment, bound to that
 * game's origin by a signed claim (sb_dest/sb_exp/sb_sig, see
 * src/lib/handoff-claim.ts). The game verifies the claim, exchanges the
 * token hash via `auth.verifyOtp()` for its OWN session and strips the
 * fragment.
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
  if (url.protocol !== 'https:' || url.port) return null;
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
 * Destination-bound signed claim fields carried in the fragment next
 * to the token hash. Produced server-side by signHandoffClaim
 * (src/lib/handoff-claim.ts); the destination game verifies sb_sig
 * over `v1\n<sb_dest>\n<sb_exp>\n<sha256hex(sb_token_hash)>` with
 * NEXT_PUBLIC_HANDOFF_VERIFY_KEY, checks sb_dest is its own origin
 * and sb_exp has not passed, and only then calls verifyOtp.
 */
export interface HandoffClaimFields {
  /** Destination origin the claim is bound to, e.g. https://khed3a-by-m1ckey.vercel.app */
  dest: string;
  /** Expiry, unix seconds (issuance + 600). */
  exp: number;
  /** base64url Ed25519 signature over the claim payload. */
  sig: string;
}

/**
 * Build the bounce-back URL with a one-time token hash plus its
 * destination-bound signed claim in the fragment (never the query
 * string, so they stay out of server logs and referrers). The claim
 * is required — there is no unsigned variant of this URL. The game
 * verifies the claim, then calls
 * `verifyOtp({ token_hash, type: 'magiclink' })`, which mints a
 * session that belongs to that game alone.
 */
export function returnUrlWithTokenHash(
  returnTo: string,
  tokenHash: string,
  claim: HandoffClaimFields,
): string {
  const url = new URL(returnTo);
  if (claim.dest !== url.origin) {
    throw new Error('handoff claim destination does not match return_to origin');
  }
  const fragment = new URLSearchParams({
    sb_token_hash: tokenHash,
    sb_type: 'magiclink',
    sb_dest: claim.dest,
    sb_exp: String(claim.exp),
    sb_sig: claim.sig,
  });
  url.hash = fragment.toString();
  return url.href;
}
