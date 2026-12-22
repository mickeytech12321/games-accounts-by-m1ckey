'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Hash, HelpCircle, MessagesSquare, PartyPopper, User } from 'lucide-react';
import { useApp } from '@/components/providers/AppProvider';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { SupabaseNotice } from '@/components/ui/SupabaseNotice';
import { profilePortraitUrl } from '@/lib/profile-avatars';

const games = [
  { name: 'Guess the Number', icon: Hash, color: 'bg-blue-500/15 text-blue-400' },
  { name: 'Khed3a · خدعة', icon: HelpCircle, color: 'bg-fuchsia-500/15 text-fuchsia-400' },
  { name: 'Question Roulette', icon: MessagesSquare, color: 'bg-amber-500/15 text-amber-400' },
  { name: 'Elso7ab Party', icon: PartyPopper, color: 'bg-lime-500/15 text-lime-400' },
];

export default function HomePage() {
  const { t, user, profile, authLoading } = useApp();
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
          {games.map(({ name, icon: Icon, color }) => (
            <div
              key={name}
              className="flex items-center gap-3 rounded-2xl border border-slate-800/90 bg-[#11182c] p-4"
            >
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${color}`}>
                <Icon className="h-5 w-5" />
              </span>
              <span className="text-sm font-semibold text-slate-100">{name}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
