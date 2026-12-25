import { createClient } from '@supabase/supabase-js';
import { loadHandoffSigningKey, signHandoffClaim } from '@/lib/handoff-claim';
import { returnUrlWithTokenHash, safeReturnTo } from '@/lib/return-to';
import { getSupabaseEnv } from './env';

/**
 * Server-only game handoff.
 *
 * Mints a one-time magic-link token hash for an already-authenticated
 * player so the destination game can exchange it (verifyOtp) for a
 * session of its own. This site's session never leaves this domain, so
 * no two origins ever share a refresh token.
 *
 * The token hash is bound to the destination game's origin by an
 * Ed25519-signed claim (sb_dest/sb_exp/sb_sig in the fragment, see
 * src/lib/handoff-claim.ts) that the game verifies before verifyOtp.
 * Note the limitation documented there: Supabase's token_hash itself
 * is not audience-bound, so the binding holds in the normal game
 * flow, not against a holder presenting the token_hash to Supabase
 * directly.
 *
 * Requires SUPABASE_SERVICE_ROLE_KEY (mints the token hash) and
 * HANDOFF_SIGNING_PRIVATE_KEY (base64url PKCS8 Ed25519, signs the
 * claim) in the server environment. Neither is ever exposed to the
 * browser: this module is only imported by route handlers.
 *
 * There is deliberately NO fallback to handing over this site's own
 * session tokens, and no unsigned handoff: sharing one refresh token
 * across origins is exactly what caused the repeated sign-in bug
 * (rotation in one game revokes the session everywhere). If anything
 * needed to mint + sign is missing or fails, this returns null and
 * the caller keeps the player signed in here with a retry option
 * instead (fail closed).
 */
export async function gameHandoffUrl(
  returnTo: string,
  email: string | null | undefined,
): Promise<string | null> {
  // Re-validate here even though callers already allowlist: the claim
  // is signed for this origin, so it must never be an unchecked one.
  const destination = safeReturnTo(returnTo);
  const { url, isConfigured } = getSupabaseEnv();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  // Validate the signing key BEFORE minting, so a missing/invalid key
  // fails closed without creating a token hash at all.
  const signingKey = loadHandoffSigningKey();
  if (!destination || !isConfigured || !serviceRoleKey || !email || !signingKey) {
    return null;
  }

  const admin = createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const response = await admin.auth.admin
    .generateLink({ type: 'magiclink', email })
    .catch(() => null);
  const tokenHash = response?.data?.properties?.hashed_token;
  if (response?.error || !tokenHash) return null;

  const claim = signHandoffClaim({
    destOrigin: new URL(destination).origin,
    tokenHash,
    privateKey: signingKey,
  });
  if (!claim) return null;
  return returnUrlWithTokenHash(destination, tokenHash, claim);
}
