import { NextResponse } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authRequestOrigin, safeAuthNext } from '@/lib/auth-redirect';

// Server-side confirmation for email links that carry a token_hash (magic link,
// signup confirmation, recovery, invite, email change). The PKCE callback only
// handles ?code=, so token_hash links need verifyOtp here to set session cookies.
const emailTypes = new Set(['email', 'signup', 'magiclink', 'recovery', 'invite', 'email_change']);

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const origin = authRequestOrigin(request);
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type');
  const safeNext = safeAuthNext(searchParams.get('next'));

  const redirect = (error?: 'callback') => {
    const url = new URL(error ? '/auth' : safeNext, origin);
    if (error) {
      url.searchParams.set('next', safeNext);
      url.searchParams.set('error', error);
    }
    return NextResponse.redirect(url, { headers: { 'Cache-Control': 'no-store' } });
  };

  if (!tokenHash || !type || !emailTypes.has(type)) return redirect('callback');

  const client = await createSupabaseServerClient();
  if (!client) return redirect('callback');

  const { data, error } = await client.supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type: type as EmailOtpType,
  });
  if (error || !data.session) return redirect('callback');

  return client.commitCookies(redirect());
}
