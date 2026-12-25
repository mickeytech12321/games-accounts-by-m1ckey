import { createHash, createPrivateKey, sign, type KeyObject } from 'node:crypto';
import type { HandoffClaimFields } from './return-to';

/**
 * Destination-bound signed claim for the game handoff. SERVER-ONLY:
 * this module reads the private signing key and must never be imported
 * by client components (node:crypto also makes a client import fail
 * the build, which is the desired guard).
 *
 * The accounts server signs, with Ed25519:
 *
 *   v1\n<destination origin>\n<exp unix seconds>\n<sha256hex(token_hash)>
 *
 * and the fragment carries sb_dest / sb_exp / sb_sig alongside
 * sb_token_hash / sb_type=magiclink. Each game verifies the signature
 * with NEXT_PUBLIC_HANDOFF_VERIFY_KEY (base64url raw 32-byte public
 * key), checks sb_dest is its own origin and sb_exp has not passed,
 * and only then exchanges the token hash via verifyOtp. A claim minted
 * for one game therefore cannot be replayed into another game through
 * the normal game flow, and it dies after 10 minutes.
 *
 * Honest limitation: Supabase's magic-link token_hash itself is not
 * audience-bound. Someone holding the fragment could skip the game
 * entirely and present the token_hash directly to Supabase. The claim
 * binds the destination in the normal game flow; it does not change
 * what Supabase accepts.
 *
 * Private key format: HANDOFF_SIGNING_PRIVATE_KEY is the base64url
 * encoding of the PKCS8 DER Ed25519 private key, exactly as printed
 * by scripts/generate-handoff-keys.mjs. Missing or invalid key =>
 * null everywhere here => gameHandoffUrl returns null (fail closed,
 * the player stays signed in here and gets the retry UI). There is
 * no unsigned or legacy-session fallback.
 */

export const HANDOFF_CLAIM_TTL_SECONDS = 600;

export type HandoffClaim = HandoffClaimFields;

/** The exact signed payload. Games reconstruct this byte-for-byte. */
export function handoffClaimPayload(
  destOrigin: string,
  exp: number,
  tokenHash: string,
): string {
  const tokenHashDigest = createHash('sha256').update(tokenHash, 'utf8').digest('hex');
  return `v1\n${destOrigin}\n${exp}\n${tokenHashDigest}`;
}

/**
 * Load and validate the Ed25519 signing key. Returns null (fail
 * closed) when the env value is missing, not canonical base64url,
 * not PKCS8, or not Ed25519.
 */
export function loadHandoffSigningKey(
  raw: string | undefined = process.env.HANDOFF_SIGNING_PRIVATE_KEY,
): KeyObject | null {
  const value = raw?.trim();
  if (!value || !/^[A-Za-z0-9_-]+={0,2}$/.test(value)) return null;
  try {
    const der = Buffer.from(value, 'base64url');
    // Reject non-canonical encodings Buffer would otherwise tolerate.
    if (der.toString('base64url') !== value.replace(/=+$/, '')) return null;
    const key = createPrivateKey({ key: der, format: 'der', type: 'pkcs8' });
    return key.asymmetricKeyType === 'ed25519' ? key : null;
  } catch {
    return null;
  }
}

/**
 * Sign a claim binding `tokenHash` to `destOrigin` for 10 minutes.
 * Returns null on any invalid input or signing failure.
 */
export function signHandoffClaim(args: {
  destOrigin: string;
  tokenHash: string;
  privateKey: KeyObject;
  nowSeconds?: number;
}): HandoffClaim | null {
  const { destOrigin, tokenHash, privateKey } = args;
  if (!tokenHash) return null;
  let dest: string;
  try {
    const url = new URL(destOrigin);
    // Must be a bare https origin, exactly as URL.origin renders it,
    // so the signed string matches what the game compares against.
    if (url.protocol !== 'https:' || url.origin !== destOrigin) return null;
    dest = url.origin;
  } catch {
    return null;
  }
  const nowSeconds = Math.floor(args.nowSeconds ?? Date.now() / 1000);
  const exp = nowSeconds + HANDOFF_CLAIM_TTL_SECONDS;
  if (!Number.isSafeInteger(exp)) return null;
  try {
    const sig = sign(
      null,
      Buffer.from(handoffClaimPayload(dest, exp, tokenHash), 'utf8'),
      privateKey,
    ).toString('base64url');
    return { dest, exp, sig };
  } catch {
    return null;
  }
}
