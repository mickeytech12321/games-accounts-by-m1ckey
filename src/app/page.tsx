'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, Hash, HelpCircle, MessagesSquare, PartyPopper, User } from 'lucide-react';
import { useApp } from '@/components/providers/AppProvider';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { SupabaseNotice } from '@/components/ui/SupabaseNotice';
import { profilePortraitUrl } from '@/lib/profile-avatars';

const games = [
  {
    name: 'Guess the Number',
    href: 'https://guess-the-number-by-m1ckey.vercel.app',
    icon: Hash,
    color: 'bg-blue-500/15 text-blue-400',
  },
  {
    name: 'Khed3a · خدعة',
    href: 'https://khed3a-by-m1ckey.vercel.app',
    icon: HelpCircle,
    color: 'bg-fuchsia-500/15 text-fuchsia-400',
  },
  {
    name: 'Question Roulette',
    href: 'https://question-roulette-by-m1ckey.vercel.app',
    icon: MessagesSquare,
    color: 'bg-amber-500/15 text-amber-400',
  },
  {
    name: 'Elso7ab Party',
    href: 'https://elso7ab-party-by-m1ckey.vercel.app',
    icon: PartyPopper,
    color: 'bg-lime-500/15 text-lime-400',
  },
];

export default function HomePage() {
  const { t, language, user, profile, authLoading } = useApp();
  const portrait = profilePortraitUrl(profile?.avatar_seed);

  return (
    <div className="space-y-8">
      <section className="hero-card space-y-4 rounded-3xl p-6 sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-widest text-blue-300">{t.home.kicker}</p>
        <h1 className="text-2xl font-bold leading-snug text-slate-50 sm:text-4xl">{t.home.headline}</h1>
        <p className="max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">{t.home.subtitle}</p>

        <SupabaseNotice compact />

        {authLoading ? (
          <LoadingSkeleton rows={1} className="max-w-xs" />
        ) : user ? (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <div className="flex items-center gap-2.5 rounded-xl border border-slate-700 bg-[#0b1222] px-3.5 py-2.5">
              {portrait ? (
                <Image src={portrait} alt="" width={32} height={32} className="h-8 w-8 shrink-0 rounded-full object-cover" />
              ) : (
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-500/15 text-blue-400">
                  <User className="h-4 w-4" />
                </span>
              )}
              <span className="text-sm text-slate-300">
                {t.home.signedInAs}{' '}
                <span className="font-semibold text-slate-50">
                  {profile?.display_name || user.email}
                </span>
                {profile?.username && (
                  <span className="text-slate-400" dir="ltr"> @{profile.username}</span>
                )}
              </span>
            </div>
            <Link
              href="/profile"
              className="inline-flex h-11 items-center rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-500"
            >
              {t.home.profileCta}
            </Link>
          </div>
        ) : (
          <div className="pt-1">
            <Link
              href="/auth"
              className="inline-flex h-11 items-center rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-500"
            >
              {t.home.signInCta}
            </Link>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-300">{t.home.gamesTitle}</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {games.map(({ name, href, icon: Icon, color }) => {
            // Signed in here? Go through the central-login bounce so the
            // game opens already signed in, with no form. Signed out (or
            // still checking)? Open the game directly — it can still be
            // browsed, and it sends the player back here only when an
            // account is actually needed.
            const gameHref = user
              ? `/auth/handoff?return_to=${encodeURIComponent(href)}&lang=${language}`
              : href;
            return (
              <a
                key={name}
                href={gameHref}
                aria-label={`${t.home.openGame}: ${name}`}
                className="group flex items-center gap-3 rounded-2xl border border-slate-800/90 bg-[#11182c] p-4 transition-colors hover:border-blue-500/60 hover:bg-[#16203a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 active:bg-[#1a2745]"
              >
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${color}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-100">{name}</span>
                  <span className="block text-xs text-slate-400">{t.home.openGame}</span>
                </span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-500 transition-colors group-hover:text-blue-300 rtl:-scale-x-100" />
              </a>
            );
          })}
        </div>
      </section>
    </div>
  );
}
