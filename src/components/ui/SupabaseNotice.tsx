'use client';

import React from 'react';
import { Database, ArrowUpRight } from 'lucide-react';
import { useApp } from '@/components/providers/AppProvider';

export function SupabaseNotice({ compact = false }: { compact?: boolean }) {
  const { t, supabaseConfigured } = useApp();
  if (supabaseConfigured) return null;

  return (
    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 text-slate-100">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
          <Database className="h-5 w-5" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-sm sm:text-base font-semibold text-amber-200">
            {t.setup.supabaseMissingTitle}
          </h3>
          <p className="text-xs sm:text-sm leading-relaxed text-slate-300">
            {t.setup.supabaseMissingDesc}
          </p>
          {!compact && (
            <div className="pt-1 text-xs font-mono-digits text-amber-200/90 flex flex-wrap items-center gap-2" dir="ltr">
              <span>NEXT_PUBLIC_SUPABASE_URL</span>
              <span aria-hidden="true">·</span>
              <span>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
