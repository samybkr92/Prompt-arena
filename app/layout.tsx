import type { Metadata, Viewport } from 'next';

import { siteUrl } from '@/lib/site';

import './globals.css';
import { VaultSyncProvider } from '@/components/VaultSyncProvider';

const description =
  'Run one prompt against ChatGPT, Claude, DeepSeek, Perplexity, Gemini, Mistral, Cohere and Groq at once. Stream every answer side by side with live latency, token and cost telemetry.';

export const metadata: Metadata = {
  // Makes every relative `alternates`/`openGraph` URL resolve absolutely.
  metadataBase: new URL(siteUrl),
  title: {
    default: 'PromptArena — Compare ChatGPT, Claude, DeepSeek, Gemini and more',
    template: '%s · PromptArena',
  },
  description,
  applicationName: 'PromptArena',
  keywords: [
    'LLM comparison',
    'ChatGPT vs Claude',
    'Gemini',
    'DeepSeek',
    'Perplexity',
    'Mistral',
    'Cohere',
    'Groq',
    'prompt engineering',
    'model benchmark',
    'token cost',
  ],
  openGraph: {
    type: 'website',
    siteName: 'PromptArena',
    title: 'PromptArena — Compare ChatGPT, Claude, DeepSeek, Gemini and more',
    description,
    url: '/',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PromptArena — Compare ChatGPT, Claude, DeepSeek, Gemini and more',
    description,
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: '#08080a',
  width: 'device-width',
  initialScale: 1,
  // Lets the page paint under the notch/home indicator; safe-area insets in
  // globals.css keep the controls clear of them.
  viewportFit: 'cover',
};

/**
 * Resolves the theme before first paint. Without this the page renders in the
 * default theme and then snaps to the stored one — a visible flash.
 */
const themeScript = `
(function () {
  try {
    var stored = localStorage.getItem('promptarena_theme');
    var root = document.documentElement;
    root.classList.add('dark');
    root.classList.toggle('grey', stored === 'grey');
    root.style.colorScheme = 'dark';
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh antialiased">
        {/*
          The refraction filter every glass surface samples. Soft fractal noise
          drives a displacement map, so the backdrop bends behind each pane the
          way it would through real glass. Mounted once and referenced by id;
          browsers without `backdrop-filter: url()` ignore it and fall back to
          blur alone.
        */}
        <svg
          aria-hidden="true"
          focusable="false"
          className="pointer-events-none absolute size-0"
        >
          <filter id="lg-refract" x="-25%" y="-25%" width="150%" height="150%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.0055 0.011"
              numOctaves="2"
              seed="7"
              result="turbulence"
            />
            <feGaussianBlur in="turbulence" stdDeviation="12" result="softened" />
            {/* Scale stays low: at 26 the displacement warped each pane's own
                edge, leaving visible wavy lines along the borders. */}
            <feDisplacementMap
              in="SourceGraphic"
              in2="softened"
              scale="9"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </svg>

        <VaultSyncProvider />
        {children}
      </body>
    </html>
  );
}
