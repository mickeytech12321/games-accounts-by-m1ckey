import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { authRequestOrigin, safeAuthNext } from '@/lib/auth-redirect';
import { authFlowId, googleCaptchaCookie, pkceVerifierCookie, verifyGoogleCaptchaTicket } from '@/lib/google-captcha';

const emailMethods = new Set(['email/signup', 'otp', 'magiclink', 'recovery', 'invite', 'email_change']);

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const origin = authRequestOrigin(request);
  const code = searchParams.get('code');
  const safeNext = safeAuthNext(searchParams.get('next'));
  const isGoogle = searchParams.get('provider') === 'google';
  const flowId = authFlowId(searchParams.get('sb_flow_id'));

  const redirect = (error?: 'captcha' | 'callback') => {
    const url = new URL(error ? '/auth' : safeNext, origin);
    if (error) {
      url.searchParams.set('next', safeNext);
      url.searchParams.set('error', error);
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
    if (!verifier || !ticket || !verifyGoogleCaptchaTicket(secret, { flowId, destination: safeNext, verifier }, ticket)) {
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

  return client.commitCookies(redirect());
}
