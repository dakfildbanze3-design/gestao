import type { Metadata, Viewport } from 'next';
import { Radio_Canada_Big, Source_Serif_4, IBM_Plex_Mono } from 'next/font/google';
import { AppWorkspaceShell } from '@/components/AppWorkspace';
import './globals.css';

const radioCanadaBig = Radio_Canada_Big({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const sourceSerif4 = Source_Serif_4({
  subsets: ['latin'],
  weight: ['400', '500'],
  style: ['normal', 'italic'],
  variable: '--font-serif-editorial',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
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
