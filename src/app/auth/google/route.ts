import { NextResponse } from 'next/server';
import { authCallbackUrl, authRequestOrigin, safeAuthDestination } from '@/lib/auth-redirect';
import {
  authFlowId, googleCaptchaCookie, GOOGLE_CAPTCHA_TICKET_SECONDS,
  issueGoogleCaptchaTicket, pkceVerifierCookie,
} from '@/lib/google-captcha';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function POST(request: Request) {
  const origin = authRequestOrigin(request);
  const { hostname } = new URL(origin);
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  if (request.headers.get('origin') !== origin) return NextResponse.json({ error: 'captcha' }, { status: 403 });

  const body = await request.json().catch(() => null);
  const token: unknown = body?.captchaToken;
  if (typeof token !== 'string' || !token || token.length > 2048) {
    return NextResponse.json({ error: 'captcha' }, { status: 400 });
  }

  const verification = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret, response: token }),
    cache: 'no-store',
    signal: AbortSignal.timeout(6000),
  }).then(async (response) => response.ok ? response.json() : null).catch(() => null);

  if (!verification) return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  if (verification.success !== true || verification.hostname !== hostname) {
    return NextResponse.json({ error: 'captcha' }, { status: 403 });
  }

  const sessionClient = await createSupabaseServerClient();
  if (!sessionClient) return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  const destination = safeAuthDestination(typeof body?.next === 'string' ? body.next : null);
  const callback = new URL(authCallbackUrl(origin, destination));
  callback.searchParams.set('provider', 'google');
  const { data, error } = await sessionClient.supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: callback.href, skipBrowserRedirect: true },
  });
  const flowId = authFlowId(data.flowId);
  if (error || !data.url || !flowId) return NextResponse.json({ error: 'unavailable' }, { status: 503 });

  const verifier = sessionClient.getCookie(pkceVerifierCookie(sessionClient.cookieName, flowId));
  if (!verifier) return NextResponse.json({ error: 'unavailable' }, { status: 503 });

  callback.searchParams.set('sb_flow_id', flowId);
  const authorization = new URL(data.url);
  authorization.searchParams.set('redirect_to', callback.href);
  authorization.searchParams.delete('skip_http_redirect');

  const response = NextResponse.json({ url: authorization.href }, { headers: { 'Cache-Control': 'no-store' } });
  response.cookies.set(googleCaptchaCookie(flowId), issueGoogleCaptchaTicket(secret, { flowId, destination, verifier }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/auth/callback',
    maxAge: GOOGLE_CAPTCHA_TICKET_SECONDS,
  });
  return sessionClient.commitCookies(response);
}
