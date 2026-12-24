export function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || '';
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    '';

  return {
    url,
    publishableKey,
    isConfigured: Boolean(url && publishableKey && url.startsWith('http')),
  };
}

export function getSupabaseCookieOptions(url: string) {
  return {
    // Same cookie name the games use for this Supabase project.
    name: `sb-${new URL(url).hostname.split('.')[0]}-auth-token`,
    path: '/',
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    // Keep the account session in a persistent cookie on this domain, so
    // returning here (or being sent here by a game) does not ask for the
    // password again. 400 days is the longest lifetime browsers accept;
    // Supabase still refreshes/rotates the session inside it and sign-out
    // clears it. Explicit here so a library default change cannot quietly
    // turn this into a session-only cookie.
    maxAge: 400 * 24 * 60 * 60,
  };
}
