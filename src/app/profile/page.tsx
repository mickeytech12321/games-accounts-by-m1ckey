'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Check, LogOut } from 'lucide-react';
import { useApp } from '@/components/providers/AppProvider';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { SupabaseNotice } from '@/components/ui/SupabaseNotice';
import { profilePortraits, profilePortraitUrl } from '@/lib/profile-avatars';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import type { Language } from '@/lib/i18n/translations';
import type { ProfileRow } from '@/lib/supabase/types';

const fieldClass = 'h-11 w-full rounded-xl border border-slate-700 bg-[#0b1222] px-3.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none';

const legacyBadges = [
  { id: 'cobalt', color: 'bg-blue-600' },
  { id: 'violet', color: 'bg-purple-600' },
  { id: 'lime', color: 'bg-lime-600' },
  { id: 'amber', color: 'bg-amber-600' },
];

function ProfileForm({ profile }: { profile: ProfileRow }) {
  const { t, supabaseConfigured, refreshProfile, signOut, setLanguage } = useApp();
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const [displayName, setDisplayName] = useState(profile.display_name);
  const [username, setUsername] = useState(profile.username ?? '');
  const [preferredLang, setPreferredLang] = useState<Language | null>(null);
  const [avatarSeed, setAvatarSeed] = useState(profile.avatar_seed);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selectedLanguage = preferredLang ?? profile.preferred_language;
  const currentPortrait = profilePortraitUrl(avatarSeed);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || saving) return;
    setError(null);
    setSaved(false);

    const cleanedUsername = username.trim();
    if (cleanedUsername && !/^[a-zA-Z0-9_]{3,24}$/.test(cleanedUsername)) {
      setError(t.profile.usernameHint);
      return;
    }

    setSaving(true);
    try {
      const { error: saveError } = await supabase
        .from('profiles')
        .update({
          display_name: displayName.trim(),
          username: cleanedUsername || null,
          ...(preferredLang ? { preferred_language: selectedLanguage } : {}),
          avatar_seed: avatarSeed,
        })
        .eq('id', profile.id)
        .select('id')
        .single();

      if (saveError) {
        setError(saveError.code === '23505' ? t.profile.usernameTaken : saveError.message);
        return;
      }

      if (preferredLang) setLanguage(selectedLanguage);
      await refreshProfile();
      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    router.push('/');
  };

  return (
    <form onSubmit={handleSave} className="space-y-5 rounded-2xl border border-slate-800/90 bg-[#11182c] p-5 sm:p-6">
      <div className="flex items-center gap-4">
        {currentPortrait ? (
          <Image src={currentPortrait} alt="" width={72} height={72} className="h-[72px] w-[72px] shrink-0 rounded-2xl object-cover" />
        ) : (
          <span className={`flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-2xl text-2xl font-bold text-white ${legacyBadges.find((b) => b.id === avatarSeed)?.color ?? 'bg-blue-600'}`}>
            {(displayName.trim()[0] ?? '?').toUpperCase()}
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-lg font-bold text-slate-50">{displayName || profile.display_name}</p>
          {username.trim() && (
            <p className="truncate text-sm text-slate-400" dir="ltr">@{username.trim()}</p>
          )}
        </div>
      </div>

      <fieldset disabled={saving} className="space-y-5">
        <div className="space-y-2">
          <label htmlFor="display-name" className="block text-sm font-medium text-slate-200">{t.profile.displayName}</label>
          <input id="display-name" type="text" required maxLength={40} value={displayName}
            onChange={(e) => setDisplayName(e.target.value)} className={fieldClass} />
        </div>

        <div className="space-y-2">
          <label htmlFor="username" className="block text-sm font-medium text-slate-200">{t.profile.username}</label>
          <input id="username" type="text" dir="ltr" maxLength={24}
            autoCapitalize="off" spellCheck={false} autoComplete="username"
            aria-describedby="username-hint" value={username}
            onChange={(e) => { setUsername(e.target.value); setError(null); setSaved(false); }}
            placeholder="codebreaker_99" className={fieldClass} />
          <p id="username-hint" className="text-xs text-slate-400">{t.profile.usernameHint}</p>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-slate-200">{t.profile.preferredLanguage}</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {(['ar', 'en'] as const).map((lang) => (
              <button key={lang} type="button" onClick={() => { setPreferredLang(lang); setSaved(false); }}
                aria-pressed={selectedLanguage === lang}
                className={`h-11 rounded-xl border text-sm font-semibold transition-colors ${
                  selectedLanguage === lang ? 'border-blue-500 bg-blue-600/20 text-blue-200' : 'border-slate-800 bg-[#0b1222] text-slate-300'
                }`}>
                {lang === 'ar' ? t.settings.arabicRtl : t.settings.englishLtr}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-2.5">
          <legend className="text-sm font-medium text-slate-200">{t.profile.photo}</legend>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {profilePortraits.map(({ id, src }, index) => (
              <button key={id} type="button" aria-label={`${t.profile.presetPhoto} ${index + 1}`}
                aria-pressed={avatarSeed === id}
                onClick={() => { setAvatarSeed(id); setError(null); setSaved(false); }}
                className={`relative aspect-square overflow-hidden rounded-xl border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 ${
                  avatarSeed === id ? 'border-blue-400 ring-2 ring-blue-400/40' : 'border-slate-700 hover:border-slate-400'
                }`}>
                <Image src={src} alt="" width={192} height={192} className="h-full w-full object-cover" />
                {avatarSeed === id && <span className="absolute bottom-1 end-1 rounded-full bg-blue-600 p-0.5 text-white"><Check className="h-4 w-4" /></span>}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-slate-200">{t.profile.avatarTheme}</legend>
          <div className="flex items-center gap-2.5">
            {legacyBadges.map(({ id, color }) => (
              <button key={id} type="button" aria-label={id} aria-pressed={avatarSeed === id}
                onClick={() => { setAvatarSeed(id); setSaved(false); }}
                className={`h-9 w-9 rounded-xl ${color} ${avatarSeed === id ? 'ring-2 ring-white' : 'opacity-65'}`} />
            ))}
          </div>
        </fieldset>
      </fieldset>

      {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
      {saved && <p role="status" className="text-sm text-lime-400">{t.profile.savedSuccess}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <button type="submit" disabled={saving || !supabaseConfigured}
          className="rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50">
          {saving ? t.setup.loading : t.profile.saveChanges}
        </button>
        <button type="button" onClick={() => void handleSignOut()}
          className="inline-flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-300 hover:bg-rose-500/20">
          <LogOut className="h-4 w-4" />
          <span>{t.profile.signOut}</span>
        </button>
      </div>
    </form>
  );
}

function WaitingForProfile() {
  const { t, refreshProfile } = useApp();
  const [retry, setRetry] = useState(0);
  const [waiting, setWaiting] = useState(true);

  useEffect(() => {
    let active = true;
    void refreshProfile().catch(() => undefined).finally(() => {
      if (active) setWaiting(false);
    });
    return () => { active = false; };
  }, [refreshProfile, retry]);

  if (waiting) return <LoadingSkeleton rows={3} />;

  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-700 p-4 text-sm text-slate-300">
      <p>{t.profile.couldNotLoad}</p>
      <button type="button" className="font-semibold text-blue-300"
        onClick={() => { setWaiting(true); setRetry((previous) => previous + 1); }}>
        {t.setup.retry}
      </button>
    </div>
  );
}

function ProfilePageContent() {
  const { t, user, profile, authLoading, supabaseConfigured } = useApp();
  const router = useRouter();
  const currentProfile = profile?.id === user?.id ? profile : null;

  useEffect(() => {
    if (!authLoading && supabaseConfigured && !user) {
      router.replace('/auth?next=%2Fprofile');
    }
  }, [authLoading, supabaseConfigured, user, router]);

  if (authLoading || (supabaseConfigured && !user)) return <LoadingSkeleton rows={4} />;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-50 sm:text-3xl">{t.profile.title}</h1>
        <p className="mt-1 text-sm text-slate-400">{t.profile.subtitle}</p>
      </div>

      <SupabaseNotice />

      {currentProfile ? (
        <ProfileForm key={currentProfile.id} profile={currentProfile} />
      ) : user && supabaseConfigured ? (
        <WaitingForProfile />
      ) : null}
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<LoadingSkeleton rows={4} />}>
      <ProfilePageContent />
    </Suspense>
  );
}
