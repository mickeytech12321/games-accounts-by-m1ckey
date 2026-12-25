'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { getSupabaseEnv } from '@/lib/supabase/env';
import type { ProfileRow } from '@/lib/supabase/types';
import { translations, type Language, type TranslationDict } from '@/lib/i18n/translations';

const LANGUAGE_KEY = 'games-accounts-language';

interface AppContextValue {
  language: Language;
  dir: 'rtl' | 'ltr';
  t: TranslationDict;
  setLanguage: (lang: Language) => void;
  user: User | null;
  profile: ProfileRow | null;
  authLoading: boolean;
  supabaseConfigured: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>('ar');
  const [hydrated, setHydrated] = useState(false);
  const languageChosen = useRef(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const supabaseConfigured = useMemo(() => getSupabaseEnv().isConfigured, []);
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  useEffect(() => {
    const saved = window.localStorage.getItem(LANGUAGE_KEY);
    if (saved === 'ar' || saved === 'en') {
      languageChosen.current = true;
      setLanguageState(saved);
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const html = document.documentElement;
    html.lang = language;
    html.dir = language === 'ar' ? 'rtl' : 'ltr';
  }, [language, hydrated]);

  const setLanguage = useCallback((lang: Language) => {
    languageChosen.current = true;
    setLanguageState(lang);
    window.localStorage.setItem(LANGUAGE_KEY, lang);
  }, []);

  const fetchProfileForUser = useCallback(
    async (uid: string) => {
      if (!supabase) return;
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', uid)
        .maybeSingle();

      if (data) {
        const row = data as ProfileRow;
        setProfile(row);
        if (!languageChosen.current && (row.preferred_language === 'ar' || row.preferred_language === 'en')) {
          setLanguageState(row.preferred_language);
        }
      }
    },
    [supabase]
  );

  const refreshProfile = useCallback(async () => {
    if (!supabase || !user) return;
    await fetchProfileForUser(user.id);
  }, [supabase, user, fetchProfileForUser]);

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }

    let active = true;

    const init = async () => {
      try {
        const { data } = await supabase.auth.getUser();
        if (!active) return;
        const currentUser = data.user ?? null;
        setUser(currentUser);
        if (currentUser) {
          await fetchProfileForUser(currentUser.id);
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    };

    void init();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      if (nextUser) {
        void fetchProfileForUser(nextUser.id);
      } else {
        setProfile(null);
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [supabase, fetchProfileForUser]);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut({ scope: 'local' });
    setUser(null);
    setProfile(null);
  }, [supabase]);

  const value = useMemo<AppContextValue>(
    () => ({
      language,
      dir: language === 'ar' ? 'rtl' : 'ltr',
      t: translations[language],
      setLanguage,
      user,
      profile,
      authLoading,
      supabaseConfigured,
      refreshProfile,
      signOut,
    }),
    [language, setLanguage, user, profile, authLoading, supabaseConfigured, refreshProfile, signOut]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
