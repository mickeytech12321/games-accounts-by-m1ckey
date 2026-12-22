import type { Metadata, Viewport } from 'next';
import { Cairo, JetBrains_Mono, Outfit, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { AppProvider } from '@/components/providers/AppProvider';
import { AppShell } from '@/components/layout/AppShell';

const outfit = Outfit({
  subsets: ['latin'],
  variable: '--font-display',
  weight: ['600', '700'],
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
  weight: ['400', '500', '600', '700'],
});

const cairo = Cairo({
  subsets: ['arabic', 'latin'],
  variable: '--font-arabic',
  weight: ['400', '600', '700'],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  weight: ['500', '700'],
});

export const viewport: Viewport = { themeColor: '#080d1a' };

export const metadata: Metadata = {
  title: 'm1ckey Games Accounts',
  description:
    'One account for Guess the Number, Khed3a, Question Roulette, and Elso7ab Party.',
  openGraph: {
    title: 'm1ckey Games Accounts',
    description:
      'Sign in once and keep the same username, photo, and language across all m1ckey games.',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ar"
      dir="rtl"
      suppressHydrationWarning
      className={`${outfit.variable} ${plusJakarta.variable} ${cairo.variable} ${jetbrainsMono.variable}`}
    >
      <body className="antialiased selection:bg-blue-500/30 selection:text-blue-100">
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
