'use client';

import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';

type Turnstile = {
  render: (container: HTMLElement, options: {
    sitekey: string;
    language: 'ar' | 'en';
    theme: 'dark';
    size: 'flexible' | 'compact';
    callback: (token: string) => void;
    'expired-callback': () => void;
    'timeout-callback': () => void;
    'error-callback': () => void;
  }) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

export function AuthCaptcha({ siteKey, language, attempt, onToken, unavailableMessage }: {
  siteKey: string;
  language: 'ar' | 'en';
  attempt: number;
  onToken: (token: string | null) => void;
  unavailableMessage: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const turnstile = window.turnstile;
    if (!ready || !turnstile || !container.current) return;

    const id = turnstile.render(container.current, {
      sitekey: siteKey,
      language,
      theme: 'dark',
      size: container.current.clientWidth < 300 ? 'compact' : 'flexible',
      callback: (token) => {
        onToken(token);
        setFailed(false);
      },
      'expired-callback': () => onToken(null),
      'timeout-callback': () => onToken(null),
      'error-callback': () => {
        onToken(null);
        setFailed(true);
      },
    });
    widget.current = id;

    return () => {
      turnstile.remove(id);
      widget.current = null;
      onToken(null);
    };
  }, [language, onToken, ready, siteKey]);

  useEffect(() => {
    if (attempt > 0 && widget.current !== null) window.turnstile?.reset(widget.current);
  }, [attempt]);

  return (
    <div className="space-y-2">
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={() => setReady(true)}
        onError={() => setFailed(true)}
      />
      <div ref={container} dir="ltr" />
      {failed && <p role="alert" className="text-xs text-rose-400">{unavailableMessage}</p>}
    </div>
  );
}
