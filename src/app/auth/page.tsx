'use client';

import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LogIn, UserPlus } from 'lucide-react';
import { useApp } from '@/components/providers/AppProvider';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { SupabaseNotice } from '@/components/ui/SupabaseNotice';
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton';
import { AuthCaptcha } from '@/components/auth/AuthCaptcha';

import { safeAuthNext, authCallbackUrl } from '@/lib/auth-redirect';
import { safeReturnTo } from '@/lib/return-to';

const captchaSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();

function AuthPageInner() {
  const { t, language, setLanguage, supabaseConfigured } = useApp();
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeAuthNext(searchParams.get('next'));
  // Central-login return: a game sent the player here to sign in and go
  // straight back (room code rides along in return_to's query). Invalid or
  // non-allowlisted values are ignored — never an open redirect.
  const returnTo = safeReturnTo(searchParams.get('return_to'));
  const [returning, setReturning] = useState(false);
  // With a return_to, hold the form until we know whether a session already
  // exists here — signed-in players bounce back without ever seeing it.
  const handoffFailed = searchParams.get('error') === 'handoff';
  const [checkingReturn, setCheckingReturn] = useState(Boolean(returnTo) && !handoffFailed);
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(() => {
    const callbackError = searchParams.get('error');
    if (callbackError === 'captcha') return t.auth.captchaRequired;
    if (callbackError === 'handoff') return t.auth.handoffFailed;
    return callbackError === 'callback' ? t.auth.callbackFailed : null;
  });
  const [notice, setNotice] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaAttempt, setCaptchaAttempt] = useState(0);
  const authInFlight = useRef(false);
  const blocked = loading || googleLoading || !supabaseConfigured || !captchaToken;

  useEffect(() => {
    const lang = searchParams.get('lang');
    if (lang === 'ar' || lang === 'en') setLanguage(lang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const bounceBack = () => {
    if (!returnTo) return false;
    setReturning(true);
    // The server mints a one-time token hash for the game's own session;
    // this site's session tokens never leave this domain.
    window.location.assign(`/auth/handoff?return_to=${encodeURIComponent(returnTo)}`);
    return true;
  };

  // Already signed in here + a game waiting: bounce back immediately,
  // no form (the Google-like feel).
  useEffect(() => {
    // After a failed handoff the player stays signed in here and retries
    // manually — auto-bouncing would loop straight back into the failure.
    if (!returnTo || !supabase || handoffFailed) return;
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (data.session) bounceBack();
      else setCheckingReturn(false);
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [returnTo]);

  const startProtectedAuth = () => {
    if (authInFlight.current) return false;
    if (!captchaSiteKey || !captchaToken) {
      setError(t.auth.captchaRequired);
      return false;
    }
    authInFlight.current = true;
    setCaptchaToken(null);
    setError(null);
    setNotice(null);
    return true;
  };

  const finishProtectedAuth = () => {
    authInFlight.current = false;
    setCaptchaAttempt((attempt) => attempt + 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !startProtectedAuth()) return;
    setLoading(true);

    try {
      if (mode === 'signin') {
        const { error: err } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
          options: { captchaToken: captchaToken ?? undefined },
        });
        if (err) {
          setError(err.message);
          return;
        }
        if (returnTo) {
          const { data: sessionData } = await supabase.auth.getSession();
          if (sessionData.session && bounceBack()) return;
        }
        router.push(nextPath);
      } else {
        const { data, error: err } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            captchaToken: captchaToken ?? undefined,
            emailRedirectTo: authCallbackUrl(window.location.origin, returnTo ?? nextPath),
            data: {
              full_name: displayName.trim() || email.split('@')[0],
              preferred_language: language,
            },
          },
        });
        if (err) {
          setError(err.message);
          return;
        }
        if (data.session) {
          if (!bounceBack()) router.push(nextPath);
        } else {
          setNotice(t.auth.checkEmailNotice);
        }
      }
    } finally {
      finishProtectedAuth();
      setLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    if (!supabase || !startProtectedAuth()) return;
    setGoogleLoading(true);
    try {
      const response = await fetch('/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ captchaToken, next: returnTo ?? nextPath }),
      });
      const data = await response.json();
      if (!response.ok || typeof data.url !== 'string') {
        setError(data.error === 'captcha' ? t.auth.captchaRequired : t.auth.callbackFailed);
        return;
      }
      window.location.assign(data.url);
    } catch {
      setError(t.auth.callbackFailed);
    } finally {
      finishProtectedAuth();
      setGoogleLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div className="space-y-1.5 text-center">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-50">{t.auth.title}</h1>
        <p className="text-sm text-slate-400">{returnTo ? t.auth.signInToContinue : t.auth.subtitle}</p>
      </div>

      {returning && (
        <p role="status" className="rounded-xl border border-cyan-300/20 bg-cyan-400/10 p-3 text-center text-sm text-cyan-100">
          {t.auth.returningToGame}
        </p>
      )}

      <SupabaseNotice compact />

      {!checkingReturn && !returning && (
      <div className="rounded-2xl border border-slate-800/90 bg-[#11182c] p-6 space-y-5">
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-800 bg-[#0b1222] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setError(null);
            }}
            className={`rounded-lg py-2 text-xs sm:text-sm font-semibold transition-colors ${
              mode === 'signin'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            {t.auth.signInTab}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
            className={`rounded-lg py-2 text-xs sm:text-sm font-semibold transition-colors ${
              mode === 'signup'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            {t.auth.signUpTab}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div className="space-y-1.5">
              <label htmlFor="auth-name" className="block text-xs font-medium text-slate-300">
                {t.auth.displayName}
              </label>
              <input
                id="auth-name"
                type="text"
                required
                maxLength={40}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full h-11 rounded-xl border border-slate-700 bg-[#0b1222] px-3.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300">
              {t.auth.email}
            </label>
            <input
              id="auth-email"
              type="email"
              dir="ltr"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-700 bg-[#0b1222] px-3.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300">
              {t.auth.password}
            </label>
            <input
              id="auth-password"
              type="password"
              dir="ltr"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-700 bg-[#0b1222] px-3.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </div>

          {captchaSiteKey && supabaseConfigured && (
            <AuthCaptcha
              siteKey={captchaSiteKey}
              language={language}
              attempt={captchaAttempt}
              onToken={setCaptchaToken}
              unavailableMessage={t.auth.captchaUnavailable}
            />
          )}
          {!captchaSiteKey && supabaseConfigured && (
            <p role="alert" className="text-xs text-rose-400">{t.auth.captchaUnavailable}</p>
          )}

          {error && (
            <p role="alert" className="text-xs sm:text-sm text-rose-400">
              {error}
            </p>
          )}
          {handoffFailed && returnTo && (
            <button
              type="button"
              onClick={() => bounceBack()}
              className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white transition-colors"
            >
              {t.auth.handoffRetry}
            </button>
          )}
          {notice && (
            <p className="text-xs sm:text-sm text-lime-300">{notice}</p>
          )}

          <button
            type="submit"
            disabled={blocked}
            className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            {mode === 'signin' ? (
              <LogIn className="h-4 w-4" />
            ) : (
              <UserPlus className="h-4 w-4" />
            )}
            <span>
              {loading
                ? t.setup.loading
                : mode === 'signin'
                ? t.auth.submitSignIn
                : t.auth.submitSignUp}
            </span>
          </button>
        </form>

        <div className="space-y-2.5 pt-2 border-t border-slate-800">
          {process.env.NEXT_PUBLIC_GOOGLE_SIGN_IN_ENABLED === 'true' && (
            <button
              type="button"
              disabled={blocked}
              onClick={handleGoogleAuth}
              className="w-full h-11 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-sm font-medium text-slate-100 transition-colors disabled:opacity-40"
            >
              {googleLoading ? t.setup.loading : t.auth.continueGoogle}
            </button>
          )}
        </div>
      </div>
      )}
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={<LoadingSkeleton rows={3} />}>
      <AuthPageInner />
    </Suspense>
  );
}
