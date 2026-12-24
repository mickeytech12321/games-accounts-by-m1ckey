import { NextResponse } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authRequestOrigin, isExternalDestination, safeAuthDestination } from '@/lib/auth-redirect';
import { gameHandoffUrl } from '@/lib/supabase/handoff';

// Server-side confirmation for email links that carry a token_hash (magic link,
// signup confirmation, recovery, invite, email change). The PKCE callback only
// handles ?code=, so token_hash links need verifyOtp here to set session cookies.
const emailTypes = new Set(['email', 'signup', 'magiclink', 'recovery', 'invite', 'email_change']);

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const origin = authRequestOrigin(request);
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type');
  const destination = safeAuthDestination(searchParams.get('next'));
  const external = isExternalDestination(destination);

  const redirect = (error?: 'callback', handoffUrl?: string) => {
    let url: URL;
    if (error) {
      url = new URL('/auth', origin);
      if (external) url.searchParams.set('return_to', destination);
      else url.searchParams.set('next', destination);
      url.searchParams.set('error', error);
    } else if (external && handoffUrl) {
      url = new URL(handoffUrl);
    } else if (external) {
      url = new URL('/auth', origin);
      url.searchParams.set('return_to', destination);
    } else {
      url = new URL(destination, origin);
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

  const handoffUrl = external
    ? await gameHandoffUrl(destination, data.session.user.email, data.session)
    : undefined;
  if (external && !handoffUrl) return client.commitCookies(redirect('callback'));
  return client.commitCookies(redirect(undefined, handoffUrl ?? undefined));
}
