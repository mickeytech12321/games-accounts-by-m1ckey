'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Gamepad2, Globe, LogOut, User } from 'lucide-react';
import { useApp } from '@/components/providers/AppProvider';
import { profilePortraitUrl } from '@/lib/profile-avatars';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t, language, setLanguage, user, profile, authLoading, signOut } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const portrait = profilePortraitUrl(profile?.avatar_seed);

  const handleSignOut = async () => {
    await signOut();
    router.push('/');
  };

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-4 sm:px-6">
      <header className="flex items-center justify-between gap-3 py-5">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/20 text-blue-400">
            <Gamepad2 className="h-5 w-5" />
          </span>
          <span className="text-base font-bold text-slate-50 sm:text-lg">{t.brand}</span>
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLanguage(language === 'ar' ? 'en' : 'ar')}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-800 bg-[#11182c] px-3 text-sm font-medium text-slate-200 hover:border-slate-600"
            aria-label={language === 'ar' ? 'Switch to English' : 'التبديل للعربية'}
          >
            <Globe className="h-4 w-4" />
            <span>{language === 'ar' ? 'EN' : 'عربي'}</span>
          </button>

          {!authLoading && user ? (
            <>
              <Link
                href="/profile"
                aria-current={pathname === '/profile' ? 'page' : undefined}
                className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3 text-sm font-medium ${
                  pathname === '/profile'
                    ? 'border-blue-500 bg-blue-600/20 text-blue-200'
                    : 'border-slate-800 bg-[#11182c] text-slate-200 hover:border-slate-600'
                }`}
              >
                {portrait ? (
                  <Image src={portrait} alt="" width={24} height={24} className="h-6 w-6 shrink-0 rounded-full object-cover" />
                ) : (
                  <User className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">{t.nav.profile}</span>
              </Link>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 text-sm font-medium text-rose-300 hover:bg-rose-500/20"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">{t.nav.signOut}</span>
              </button>
            </>
          ) : !authLoading ? (
            <Link
              href="/auth"
              className="inline-flex h-10 items-center rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-500"
            >
              {t.nav.signIn}
            </Link>
          ) : null}
        </div>
      </header>

      <main className="flex-1 pb-16 pt-2">{children}</main>

      <footer className="border-t border-slate-800/80 py-5 text-center text-xs text-slate-500">
        {t.brandShort} · by-m1ckey
      </footer>
    </div>
  );
}
