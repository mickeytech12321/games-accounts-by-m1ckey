export const ACCOUNTS_PUBLIC_ORIGIN = 'https://games-accounts-by-m1ckey.vercel.app';

export function safeAuthNext(next: string | null) {
  if (!next?.startsWith('/') || next.startsWith('//') || next.includes('\\') || /[\x00-\x1f\x7f]/.test(next)) {
    return '/profile';
  }

  return next;
}

export function authCallbackUrl(origin: string, next: string) {
  const callback = new URL('/auth/callback', origin);
  callback.searchParams.set('next', safeAuthNext(next));
  return callback.href;
}

export function authRequestOrigin(request: Request) {
  if (process.env.VERCEL_ENV === 'production') return ACCOUNTS_PUBLIC_ORIGIN;
  const url = new URL(request.url);
  return new URL(`${url.protocol}//${request.headers.get('host') || url.host}`).origin;
}
