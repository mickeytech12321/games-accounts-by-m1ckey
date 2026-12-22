import { safeReturnTo } from './return-to';

export const ACCOUNTS_PUBLIC_ORIGIN = 'https://games-accounts-by-m1ckey.vercel.app';

export function safeAuthNext(next: string | null) {
  if (!next?.startsWith('/') || next.startsWith('//') || next.includes('\\') || /[\x00-\x1f\x7f]/.test(next)) {
    return '/profile';
  }

  return next;
}

/**
 * Where the player lands after auth: either an internal path on this site
 * or a validated external game URL (central-login return_to). Anything else
 * falls back to /profile — never an open redirect.
 */
export function safeAuthDestination(next: string | null): string {
  const external = safeReturnTo(next);
  if (external) return external;
  return safeAuthNext(next);
}

export function isExternalDestination(destination: string): boolean {
  return destination.startsWith('https://');
}

export function authCallbackUrl(origin: string, next: string) {
  const callback = new URL('/auth/callback', origin);
  callback.searchParams.set('next', safeAuthDestination(next));
  return callback.href;
}

export function authRequestOrigin(request: Request) {
  if (process.env.VERCEL_ENV === 'production') return ACCOUNTS_PUBLIC_ORIGIN;
  const url = new URL(request.url);
  return new URL(`${url.protocol}//${request.headers.get('host') || url.host}`).origin;
}
