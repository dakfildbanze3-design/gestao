import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { AppWorkspaceShell } from '@/components/AppWorkspace';
import './globals.css';

const radioCanadaBig = localFont({
  src: './fonts/radio-canada-big-latin.woff2',
  weight: '400 700',
  style: 'normal',
  variable: '--font-display',
  display: 'swap',
});

const sourceSerif4 = localFont({
  src: [
    {
      path: './fonts/source-serif-4-latin-normal.woff2',
      weight: '200 900',
      style: 'normal',
    },
    {
      path: './fonts/source-serif-4-latin-italic.woff2',
      weight: '200 900',
      style: 'italic',
    },
  ],
  variable: '--font-serif-editorial',
  display: 'swap',
});

const ibmPlexMono = localFont({
  src: [
    {
      path: './fonts/ibm-plex-mono-400.woff2',
      weight: '400',
      style: 'normal',
    },
    {
      path: './fonts/ibm-plex-mono-500.woff2',
      weight: '500',
      style: 'normal',
    },
    {
      path: './fonts/ibm-plex-mono-600.woff2',
      weight: '600',
      style: 'normal',
    },
  ],
  variable: '--font-mono-code',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Gestão de Negócio',
  description: 'Sistema de controle de estoque, fluxo de caixa e relatórios financeiros com alertas de reposição.',
  manifest: '/manifest.json',
  openGraph: {
    title: 'Gestão de Negócio',
    description: 'Sistema de controle de estoque, fluxo de caixa e relatórios financeiros com alertas de reposição.',
    type: 'website',
    locale: 'pt_MZ',
    images: [{ url: '/logo.png', width: 512, height: 512, alt: 'Gestão de Negócio' }],
  },
  twitter: {
    card: 'summary',
    title: 'Gestão de Negócio',
    description: 'Sistema de controle de estoque, fluxo de caixa e relatórios financeiros com alertas de reposição.',
    images: ['/logo.png'],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Gestão de Negócio',
  },
  icons: {
    icon: [
      { url: '/logo.svg', type: 'image/svg+xml' },
      { url: '/logo.png', type: 'image/png' },
    ],
    apple: '/logo.png',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8fafc' },
    { media: '(prefers-color-scheme: dark)', color: '#09090b' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="pt-MZ"
      className={`${radioCanadaBig.variable} ${sourceSerif4.variable} ${ibmPlexMono.variable}`}
      suppressHydrationWarning
    >
      <body className="font-sans bg-[#f8fafc] dark:bg-[#09090b] text-slate-900 dark:text-zinc-100 antialiased min-h-[100dvh] text-base" suppressHydrationWarning>
        <AppWorkspaceShell>{children}</AppWorkspaceShell>
      </body>
    </html>
  );
}
