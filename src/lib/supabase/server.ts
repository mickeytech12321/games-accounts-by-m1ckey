import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { NextResponse } from 'next/server';
import { getSupabaseCookieOptions, getSupabaseEnv } from './env';

export async function createSupabaseServerClient() {
  const { url, publishableKey, isConfigured } = getSupabaseEnv();
  if (!isConfigured) {
    return null;
  }

  const cookieStore = await cookies();
  const pending = new Map<string, { value: string; options: CookieOptions }>();
  const cookieOptions = getSupabaseCookieOptions(url);

  const supabase = createServerClient(url, publishableKey, {
    cookieOptions,
    cookies: {
      getAll() {
        const values = new Map(cookieStore.getAll().map(({ name, value }) => [name, value]));
        for (const [name, { value }] of pending) values.set(name, value);
        return Array.from(values, ([name, value]) => ({ name, value }));
      },
      setAll(writes) {
        for (const { name, value, options } of writes) pending.set(name, { value, options });
      },
    },
  });

  return {
    supabase,
    cookieName: cookieOptions.name,
    getCookie(name: string) {
      return pending.get(name)?.value ?? cookieStore.get(name)?.value;
    },
    commitCookies(response: NextResponse) {
      for (const [name, { value, options }] of pending) response.cookies.set(name, value, options);
      return response;
    },
  };
}
