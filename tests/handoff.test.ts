import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import {
  createHash,
  createPublicKey,
  generateKeyPairSync,
  verify,
} from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  HANDOFF_CLAIM_TTL_SECONDS,
  loadHandoffSigningKey,
  signHandoffClaim,
} from '../src/lib/handoff-claim';
import { returnUrlWithTokenHash, safeReturnTo } from '../src/lib/return-to';
import { gameHandoffUrl } from '../src/lib/supabase/handoff';
import {
  issueGoogleCaptchaTicket,
  verifyGoogleCaptchaTicket,
} from '../src/lib/google-captcha';

const GAMES = [
  'https://guess-the-number-by-m1ckey.vercel.app',
  'https://question-roulette-by-m1ckey.vercel.app',
  'https://khed3a-by-m1ckey.vercel.app',
  'https://elso7ab-party-by-m1ckey.vercel.app',
];

// Ephemeral test keypair only — generated per run, never a real key.
// Encoded exactly as scripts/generate-handoff-keys.mjs prints them:
// private = base64url PKCS8 DER, public = base64url raw 32 bytes (JWK x).
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const TEST_PRIVATE_B64URL = privateKey
  .export({ type: 'pkcs8', format: 'der' })
  .toString('base64url');
const TEST_PUBLIC_RAW_B64URL = publicKey.export({ format: 'jwk' }).x!;
const testSigningKey = loadHandoffSigningKey(TEST_PRIVATE_B64URL)!;

const NOW = 1_800_000_000; // fixed issuance time for deterministic exp

/** Issue a signed handoff URL the way gameHandoffUrl does after minting. */
function issueSignedUrl(returnTo: string, tokenHash = 'test-token-hash', nowSeconds = NOW) {
  const claim = signHandoffClaim({
    destOrigin: new URL(returnTo).origin,
    tokenHash,
    privateKey: testSigningKey,
    nowSeconds,
  });
  expect(claim).not.toBeNull();
  return new URL(returnUrlWithTokenHash(returnTo, tokenHash, claim!));
}

/**
 * SIMULATION of the game-side verification (the real one is implemented
 * in each game repo by the other tracks). It reconstructs the payload
 * from the spec string independently of the accounts signing code and
 * verifies with the raw public key, so a payload-format drift on the
 * accounts side fails here. It does not exercise any game's code.
 */
function simulatedGameAccepts(
  url: URL,
  expectedOrigin: string,
  nowSeconds: number,
  publicRawB64url = TEST_PUBLIC_RAW_B64URL,
): boolean {
  const frag = new URLSearchParams(url.hash.slice(1));
  const tokenHash = frag.get('sb_token_hash');
  const dest = frag.get('sb_dest');
  const expRaw = frag.get('sb_exp');
  const sig = frag.get('sb_sig');
  if (!tokenHash || frag.get('sb_type') !== 'magiclink') return false;
  if (!dest || !expRaw || !sig) return false;
  if (dest !== expectedOrigin || dest !== url.origin) return false;
  if (!/^\d+$/.test(expRaw)) return false;
  const exp = Number(expRaw);
  if (exp <= nowSeconds) return false; // expired claim
  const payload =
    `v1\n${dest}\n${exp}\n` +
    createHash('sha256').update(tokenHash, 'utf8').digest('hex');
  try {
    const key = createPublicKey({
      key: { kty: 'OKP', crv: 'Ed25519', x: publicRawB64url },
      format: 'jwk',
    });
    return verify(null, Buffer.from(payload, 'utf8'), key, Buffer.from(sig, 'base64url'));
  } catch {
    return false;
  }
}

describe('key encoding (ephemeral test keypair)', () => {
  it('public key is raw 32 bytes base64url; private key loads from base64url PKCS8', () => {
    expect(Buffer.from(TEST_PUBLIC_RAW_B64URL, 'base64url').length).toBe(32);
    expect(testSigningKey).not.toBeNull();
    expect(testSigningKey.asymmetricKeyType).toBe('ed25519');
  });
  it('rejects missing / garbage / non-Ed25519 private keys (fail closed)', () => {
    expect(loadHandoffSigningKey(undefined)).toBeNull();
    expect(loadHandoffSigningKey('')).toBeNull();
    expect(loadHandoffSigningKey('not-a-key!!!')).toBeNull();
    expect(loadHandoffSigningKey(Buffer.from('garbage').toString('base64url'))).toBeNull();
    const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const ecB64url = ec.privateKey
      .export({ type: 'pkcs8', format: 'der' })
      .toString('base64url');
    expect(loadHandoffSigningKey(ecB64url)).toBeNull();
  });
  it('key-generation script exists with both env names (not executed here)', () => {
    // Static check only: running the script would print a real private
    // key, so tests never execute it. Its encodings are covered above
    // by reproducing them with the ephemeral keypair.
    const script = readFileSync(
      new URL('../scripts/generate-handoff-keys.mjs', import.meta.url),
      'utf8',
    );
    expect(script).toContain("generateKeyPairSync('ed25519')");
    expect(script).toContain('HANDOFF_SIGNING_PRIVATE_KEY');
    expect(script).toContain('NEXT_PUBLIC_HANDOFF_VERIFY_KEY');
    expect(script).toContain("type: 'pkcs8'");
  });
});

describe('12 game-to-game transition destinations', () => {
  for (const from of GAMES) {
    for (const to of GAMES) {
      if (from === to) continue;
      it(`${new URL(from).hostname} -> ${new URL(to).hostname}: room code kept, signed claim verifies`, () => {
        const dest = safeReturnTo(`${to}/play?join=ABC234`);
        expect(dest).toBe(`${to}/play?join=ABC234`);
        const url = issueSignedUrl(dest!);
        expect(url.origin).toBe(to);
        expect(url.search).toBe('?join=ABC234');
        const frag = new URLSearchParams(url.hash.slice(1));
        expect(frag.get('sb_token_hash')).toBe('test-token-hash');
        expect(frag.get('sb_type')).toBe('magiclink');
        expect(frag.get('sb_dest')).toBe(to);
        expect(frag.get('sb_exp')).toBe(String(NOW + HANDOFF_CLAIM_TTL_SECONDS));
        expect(HANDOFF_CLAIM_TTL_SECONDS).toBe(600);
        // 64-byte Ed25519 signature, unpadded base64url.
        expect(frag.get('sb_sig')).toMatch(/^[A-Za-z0-9_-]{86}$/);
        // No shared-session tokens ever leave the accounts domain.
        expect(frag.has('sb_access_token')).toBe(false);
        expect(frag.has('sb_refresh_token')).toBe(false);
        // Verifiable with the (test) public key the games will hold.
        expect(simulatedGameAccepts(url, to, NOW)).toBe(true);
      });
    }
  }
  it('rejects non-allowlisted destinations', () => {
    expect(safeReturnTo('https://evil.example.com/play')).toBeNull();
    expect(safeReturnTo('http://khed3a-by-m1ckey.vercel.app/play')).toBeNull();
    expect(safeReturnTo('https://khed3a-by-m1ckey.vercel.app.evil.example.com/')).toBeNull();
    expect(safeReturnTo(
      'https://khed3a-by-m1ckey-preview-mickeytech12321s-projects.vercel.app:8443/',
    )).toBeNull();
  });
});

describe('claim binding', () => {
  const [gameA, gameB] = [GAMES[2], GAMES[3]]; // khed3a -> elso7ab

  it('wrong-dest: fragment copied onto another game origin is rejected', () => {
    const url = issueSignedUrl(`${gameA}/play?join=ABC234`);
    const copied = new URL(`${gameB}/play?join=ABC234`);
    copied.hash = url.hash;
    expect(simulatedGameAccepts(copied, gameB, NOW)).toBe(false);
  });
  it('wrong-dest: rewriting sb_dest to the other game breaks the signature', () => {
    const url = issueSignedUrl(`${gameA}/play?join=ABC234`);
    const frag = new URLSearchParams(url.hash.slice(1));
    frag.set('sb_dest', gameB);
    const forged = new URL(`${gameB}/play?join=ABC234`);
    forged.hash = frag.toString();
    expect(simulatedGameAccepts(forged, gameB, NOW)).toBe(false);
  });
  it('builder refuses to attach a claim bound to a different origin', () => {
    const claim = signHandoffClaim({
      destOrigin: gameA,
      tokenHash: 'test-token-hash',
      privateKey: testSigningKey,
      nowSeconds: NOW,
    })!;
    expect(() => returnUrlWithTokenHash(`${gameB}/play`, 'test-token-hash', claim)).toThrow();
  });
  it('expired claim is rejected even with a valid signature', () => {
    const url = issueSignedUrl(`${gameA}/play?join=ABC234`);
    expect(simulatedGameAccepts(url, gameA, NOW + 599)).toBe(true);
    expect(simulatedGameAccepts(url, gameA, NOW + 600)).toBe(false);
    expect(simulatedGameAccepts(url, gameA, NOW + 601)).toBe(false);
  });
  it('extending sb_exp or swapping sb_token_hash breaks the signature', () => {
    const url = issueSignedUrl(`${gameA}/play?join=ABC234`);
    for (const mutate of [
      (f: URLSearchParams) => f.set('sb_exp', String(NOW + 3600)),
      (f: URLSearchParams) => f.set('sb_token_hash', 'other-token-hash'),
    ]) {
      const frag = new URLSearchParams(url.hash.slice(1));
      mutate(frag);
      const forged = new URL(url.href);
      forged.hash = frag.toString();
      expect(simulatedGameAccepts(forged, gameA, NOW)).toBe(false);
    }
  });
  it('a different public key does not verify', () => {
    const other = generateKeyPairSync('ed25519');
    const otherRaw = other.publicKey.export({ format: 'jwk' }).x!;
    const url = issueSignedUrl(`${gameA}/play?join=ABC234`);
    expect(simulatedGameAccepts(url, gameA, NOW, otherRaw)).toBe(false);
  });
});

describe('token issuance failure (gameHandoffUrl fails closed, no network)', () => {
  const ENV_KEYS = [
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
    'HANDOFF_SIGNING_PRIVATE_KEY',
  ] as const;
  const saved = new Map<string, string | undefined>();

  beforeEach(() => {
    for (const key of ENV_KEYS) saved.set(key, process.env[key]);
    // Dummy-but-configured Supabase env: if issuance ever got as far as
    // generateLink these tests would attempt a network call. Every case
    // below must return null before that point.
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'dummy-publishable';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'dummy-service-role';
    process.env.HANDOFF_SIGNING_PRIVATE_KEY = TEST_PRIVATE_B64URL;
  });
  afterEach(() => {
    for (const key of ENV_KEYS) {
      const value = saved.get(key);
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('returns null when the signing key is missing', async () => {
    delete process.env.HANDOFF_SIGNING_PRIVATE_KEY;
    expect(await gameHandoffUrl(`${GAMES[2]}/online`, 'player@example.com')).toBeNull();
  });
  it('returns null when the signing key is invalid', async () => {
    process.env.HANDOFF_SIGNING_PRIVATE_KEY = 'not-a-key!!!';
    expect(await gameHandoffUrl(`${GAMES[2]}/online`, 'player@example.com')).toBeNull();
  });
  it('returns null (no legacy fallback) when minting is not configured', async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect(await gameHandoffUrl(`${GAMES[2]}/online`, 'player@example.com')).toBeNull();
  });
  it('returns null without an email', async () => {
    expect(await gameHandoffUrl(`${GAMES[2]}/online`, null)).toBeNull();
  });
  it('returns null for a non-allowlisted destination even when fully configured', async () => {
    expect(
      await gameHandoffUrl('https://evil.example.com/play?join=ABC234', 'player@example.com'),
    ).toBeNull();
    expect(
      await gameHandoffUrl('http://khed3a-by-m1ckey.vercel.app/play', 'player@example.com'),
    ).toBeNull();
  });
});

describe('captcha ticket (real unit tests of google-captcha.ts)', () => {
  const secret = 'test-turnstile-secret';
  const flow = {
    flowId: 'flow1234',
    destination: `${GAMES[2]}/play?join=ABC234`,
    verifier: 'pkce-verifier-value',
  };
  const issuedAt = NOW * 1000;

  it('valid ticket verifies; wrong destination/flow/verifier do not', () => {
    const ticket = issueGoogleCaptchaTicket(secret, flow, issuedAt);
    expect(verifyGoogleCaptchaTicket(secret, flow, ticket, issuedAt + 1000)).toBe(true);
    expect(
      verifyGoogleCaptchaTicket(secret, { ...flow, destination: GAMES[3] }, ticket, issuedAt + 1000),
    ).toBe(false);
    expect(
      verifyGoogleCaptchaTicket(secret, { ...flow, flowId: 'flow9999' }, ticket, issuedAt + 1000),
    ).toBe(false);
    expect(
      verifyGoogleCaptchaTicket(secret, { ...flow, verifier: 'other' }, ticket, issuedAt + 1000),
    ).toBe(false);
    expect(verifyGoogleCaptchaTicket('wrong-secret', flow, ticket, issuedAt + 1000)).toBe(false);
  });
  it('expired or tampered ticket does not verify', () => {
    const ticket = issueGoogleCaptchaTicket(secret, flow, issuedAt);
    expect(verifyGoogleCaptchaTicket(secret, flow, ticket, issuedAt + 601_000)).toBe(false);
    const tampered = `${ticket.slice(0, -1)}${ticket.endsWith('A') ? 'B' : 'A'}`;
    expect(verifyGoogleCaptchaTicket(secret, flow, tampered, issuedAt + 1000)).toBe(false);
  });
});

/**
 * STATIC source checks — labelled honestly: these assert the captcha /
 * link-verification guards still exist in the page and route sources
 * (including guard-before-action ordering). They do not execute the
 * Next.js routes or a browser, so they cannot prove runtime behaviour;
 * they exist to catch a guard being deleted or reordered in a refactor.
 */
describe('captcha/link guards still present (static source checks, not runtime)', () => {
  const read = (rel: string) =>
    readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

  it('auth page: form blocked without captcha token; token passed to sign-in/sign-up/Google', () => {
    const page = read('src/app/auth/page.tsx');
    expect(page).toContain('!captchaToken');
    expect(page).toContain('if (!captchaSiteKey || !captchaToken)');
    // Both password paths hand the token to Supabase (server verifies it).
    expect(page.match(/captchaToken: captchaToken \?\? undefined/g)?.length).toBe(2);
    expect(page).toContain('body: JSON.stringify({ captchaToken,');
  });
  it('google route: Turnstile siteverify succeeds before OAuth starts', () => {
    const route = read('src/app/auth/google/route.ts');
    expect(route).toContain('https://challenges.cloudflare.com/turnstile/v0/siteverify');
    expect(route).toContain('verification.success !== true');
    expect(route).toContain('verification.hostname !== hostname');
    expect(route.indexOf('siteverify')).toBeLessThan(route.indexOf('auth.signInWithOAuth({'));
    expect(route).toContain("request.headers.get('origin') !== origin");
  });
  it('callback route: Google flow needs a valid captcha ticket before code exchange', () => {
    const route = read('src/app/auth/callback/route.ts');
    expect(route).toContain('verifyGoogleCaptchaTicket');
    expect(route.indexOf('verifyGoogleCaptchaTicket(secret')).toBeLessThan(
      route.indexOf('auth.exchangeCodeForSession(code'),
    );
    // Unmarked callback is email-links only, not a second OAuth entry.
    expect(route).toContain("methods.includes('oauth')");
  });
  it('confirm route: email link type allowlisted before verifyOtp', () => {
    const route = read('src/app/auth/confirm/route.ts');
    expect(route).toContain('emailTypes.has(type)');
    expect(route.indexOf('emailTypes.has(type)')).toBeLessThan(route.indexOf('auth.verifyOtp({'));
  });
  it('handoff route: authenticated user required before minting; signOut stays local', () => {
    const route = read('src/app/auth/handoff/route.ts');
    expect(route.indexOf('auth.getUser()')).toBeLessThan(route.indexOf('gameHandoffUrl(returnTo'));
    expect(read('src/components/providers/AppProvider.tsx')).toContain(
      "signOut({ scope: 'local' })",
    );
  });
});
