import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authRequestOrigin, isExternalDestination, safeAuthDestination } from '@/lib/auth-redirect';
import { gameHandoffUrl } from '@/lib/supabase/handoff';
import { authFlowId, googleCaptchaCookie, pkceVerifierCookie, verifyGoogleCaptchaTicket } from '@/lib/google-captcha';

const emailMethods = new Set(['email/signup', 'otp', 'magiclink', 'recovery', 'invite', 'email_change']);

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const origin = authRequestOrigin(request);
  const code = searchParams.get('code');
  // Internal path, or a validated external game URL (central-login return).
  const destination = safeAuthDestination(searchParams.get('next'));
  const external = isExternalDestination(destination);
  const isGoogle = searchParams.get('provider') === 'google';
  const flowId = authFlowId(searchParams.get('sb_flow_id'));

  const redirect = (error?: 'captcha' | 'callback', handoffUrl?: string) => {
    let url: URL;
    if (error) {
      url = new URL('/auth', origin);
      // Preserve the return destination so the player can retry sign-in
      // and still land back in the game (and its room).
      if (external) url.searchParams.set('return_to', destination);
      else url.searchParams.set('next', destination);
      url.searchParams.set('error', error);
    } else if (external && handoffUrl) {
      // One-time token-hash handoff to the game: fragment only, never
      // the query string. The game mints its own session from it.
      url = new URL(handoffUrl);
    } else if (external) {
      // No session to hand off (e.g. bare callback hit): send the player to
      // sign in with the return destination preserved.
      url = new URL('/auth', origin);
      url.searchParams.set('return_to', destination);
    } else {
      url = new URL(destination, origin);
    }
    const response = NextResponse.redirect(url, { headers: { 'Cache-Control': 'no-store' } });
    if (isGoogle && flowId) {
      response.cookies.set(googleCaptchaCookie(flowId), '', {
        path: '/auth/callback', httpOnly: true, sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production', maxAge: 0,
      });
    }
    return response;
  };

  if (!code) return searchParams.has('error') ? redirect('callback') : redirect();
  const client = await createSupabaseServerClient();
  if (!client) return redirect('callback');

  if (isGoogle) {
    const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
    if (!secret || !flowId) return redirect('captcha');
    const verifier = client.getCookie(pkceVerifierCookie(client.cookieName, flowId));
    const ticket = client.getCookie(googleCaptchaCookie(flowId));
    if (!verifier || !ticket || !verifyGoogleCaptchaTicket(secret, { flowId, destination, verifier }, ticket)) {
      return redirect('captcha');
    }
  }

  const { data, error } = await client.supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
  if (error || !data.session) return redirect('callback');

  if (!isGoogle) {
    const { data: identity } = await client.supabase.auth.getClaims(data.session.access_token);
    const amr = identity?.claims?.amr;
    const methods = Array.isArray(amr) ? amr.map((entry) => typeof entry === 'string' ? entry : entry.method) : [];
    // The unmarked callback is for email links, not a second OAuth entry point.
    if (!methods.some((method) => emailMethods.has(method)) || methods.includes('oauth') || methods.includes('sso/saml')) {
      return redirect('captcha');
    }
  }

  const handoffUrl = external
    ? await gameHandoffUrl(destination, data.session.user.email, data.session)
    : undefined;
  if (external && !handoffUrl) return client.commitCookies(redirect('callback'));
  return client.commitCookies(redirect(undefined, handoffUrl ?? undefined));
}
