import { createClient } from '@supabase/supabase-js';
import { returnUrlWithSession, returnUrlWithTokenHash } from '@/lib/return-to';
import { getSupabaseEnv } from './env';

/**
 * Server-only game handoff.
 *
 * Mints a one-time magic-link token hash for an already-authenticated
 * player so the destination game can exchange it (verifyOtp) for a
 * session of its own. This site's session never leaves this domain, so
 * no two origins ever share a refresh token.
 *
 * Requires SUPABASE_SERVICE_ROLE_KEY in the server environment. It is
 * never exposed to the browser: this module is only imported by route
 * handlers. Until that key is configured, callers fall back to the
 * legacy shared-session handoff so sign-in keeps working.
 */
export async function gameHandoffUrl(
  returnTo: string,
  email: string | null | undefined,
  fallbackSession?: { access_token: string; refresh_token: string } | null,
): Promise<string | null> {
  const { url, isConfigured } = getSupabaseEnv();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (isConfigured && serviceRoleKey && email) {
    const admin = createClient(url, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    const { data, error } = await admin.auth.admin.generateLink({
      type: 'magiclink',
      email,
    });
    const tokenHash = data?.properties?.hashed_token;
    if (!error && tokenHash) {
      return returnUrlWithTokenHash(returnTo, tokenHash);
    }
    // Minting failed (rate limit, provider hiccup): fall through to the
    // legacy handoff below rather than stranding the player here.
  }

  return fallbackSession ? returnUrlWithSession(returnTo, fallbackSession) : null;
}
