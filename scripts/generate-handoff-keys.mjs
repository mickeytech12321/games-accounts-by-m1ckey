#!/usr/bin/env node
/**
 * Generate the Ed25519 keypair for the destination-bound game handoff
 * claim (see src/lib/handoff-claim.ts).
 *
 * Run this ONCE, locally, when setting up (or rotating) the keys:
 *
 *   node scripts/generate-handoff-keys.mjs
 *
 * It prints two values and stores nothing:
 *
 *   HANDOFF_SIGNING_PRIVATE_KEY  (base64url PKCS8 DER private key)
 *     -> Vercel env var on the games-accounts project ONLY.
 *        Server-only secret: never prefix it with NEXT_PUBLIC_,
 *        never commit it, never paste it into chat or a repo file.
 *
 *   NEXT_PUBLIC_HANDOFF_VERIFY_KEY  (base64url raw 32-byte public key)
 *     -> Vercel env var on EACH of the four game projects:
 *        guess-the-number-by-m1ckey, question-roulette-by-m1ckey,
 *        khed3a-by-m1ckey, elso7ab-party-by-m1ckey.
 *        This one is public by design (it only verifies).
 *
 * Set the private key on games-accounts and the public key on all
 * four games before/with the deploy that requires signed claims:
 * until then the handoff fails closed and players see the retry UI
 * instead of entering the game. Rotating = generate a new pair,
 * update all five env vars, redeploy; claims signed with the old key
 * expire within 10 minutes anyway.
 */
import { generateKeyPairSync } from 'node:crypto';

const { publicKey, privateKey } = generateKeyPairSync('ed25519');

// Private: PKCS8 DER, base64url — the format loadHandoffSigningKey reads.
const privateValue = privateKey
  .export({ type: 'pkcs8', format: 'der' })
  .toString('base64url');

// Public: the JWK `x` member is the raw 32-byte Ed25519 public key,
// base64url — the format the games import for verification.
const publicJwk = publicKey.export({ format: 'jwk' });
if (!publicJwk.x || Buffer.from(publicJwk.x, 'base64url').length !== 32) {
  throw new Error('unexpected Ed25519 public key export');
}
const publicValue = publicJwk.x;

console.log('Handoff signing keypair generated. Nothing was stored — copy these now.');
console.log('');
console.log('1) PRIVATE — Vercel env on games-accounts ONLY (secret, server-only):');
console.log(`   HANDOFF_SIGNING_PRIVATE_KEY=${privateValue}`);
console.log('');
console.log('2) PUBLIC — Vercel env on EACH of the four games (safe to expose):');
console.log('   guess-the-number-by-m1ckey, question-roulette-by-m1ckey,');
console.log('   khed3a-by-m1ckey, elso7ab-party-by-m1ckey');
console.log(`   NEXT_PUBLIC_HANDOFF_VERIFY_KEY=${publicValue}`);
console.log('');
console.log('Do not commit the private key or paste it into chat.');
console.log('Until all five env vars are set and deployed, the game handoff');
console.log('fails closed (players stay signed in on accounts with a retry button).');
