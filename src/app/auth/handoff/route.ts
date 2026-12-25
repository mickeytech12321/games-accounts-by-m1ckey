import { NextResponse } from 'next/server';
import { authRequestOrigin } from '@/lib/auth-redirect';
import { safeReturnTo } from '@/lib/return-to';
import { gameHandoffUrl } from '@/lib/supabase/handoff';
import { createSupabaseServerClient } from '@/lib/supabase/server';

/**
 * Already signed in on this domain + a game waiting: hand the game a
 * one-time token hash for its own session and bounce straight there,
 * with no sign-in form. The session itself stays in this domain's
 * persistent cookie, so the next game entry works the same way.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const origin = authRequestOrigin(request);
  const returnTo = safeReturnTo(searchParams.get('return_to'));
  const lang = searchParams.get('lang');

  const redirect = (url: URL) =>
    NextResponse.redirect(url, {
      headers: {
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    });

  if (!returnTo) return redirect(new URL('/profile', origin));

  const redirectToSignIn = (error?: 'handoff') => {
    const signIn = new URL('/auth', origin);
    signIn.searchParams.set('return_to', returnTo);
    if (lang === 'en' || lang === 'ar') signIn.searchParams.set('lang', lang);
    if (error) signIn.searchParams.set('error', error);
    return redirect(signIn);
  };

  const client = await createSupabaseServerClient();
  if (!client) return redirectToSignIn();

  // getUser validates the cookie session against Supabase (and refreshes
  // it when needed); getSession only reads what the cookie claims.
  const { data: userData } = await client.supabase.auth.getUser();
  const user = userData.user;
  if (!user) return client.commitCookies(redirectToSignIn());

  const destination = await gameHandoffUrl(returnTo, user.email);
  if (!destination) return client.commitCookies(redirectToSignIn('handoff'));

  return client.commitCookies(redirect(new URL(destination)));
}
