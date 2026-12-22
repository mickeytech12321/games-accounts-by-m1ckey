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
  };
}
