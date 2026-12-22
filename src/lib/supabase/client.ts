import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseCookieOptions, getSupabaseEnv } from './env';

let browserClient: SupabaseClient | null = null;

export function createSupabaseBrowserClient(): SupabaseClient | null {
  const { url, publishableKey, isConfigured } = getSupabaseEnv();
  if (!isConfigured) {
    return null;
  }
  if (!browserClient) {
    browserClient = createBrowserClient(url, publishableKey, {
      auth: { persistSession: true, detectSessionInUrl: false },
      cookieOptions: getSupabaseCookieOptions(url),
    });
  }
  return browserClient;
}
