import React from 'react';
import { BrandLogo } from '@/components/BrandLogo';

interface SplashScreenProps {
  /** Leave undefined during SSR Suspense fallback to follow system color scheme before hydration */
  isDarkMode?: boolean;
  label?: string;
  subtitle?: string;
  /** Optional slot (e.g. toast feedback host) rendered cleanly above the splash layer */
  children?: React.ReactNode;
}

export function SplashScreen({
  isDarkMode,
  label = 'A preparar o seu painel',
  subtitle = 'Controlo financeiro inteligente',
  children,
}: SplashScreenProps) {
  const modeClass =
    isDarkMode === true
      ? 'splash-dark dark'
      : isDarkMode === false
        ? 'splash-light'
        : 'splash-auto';

  const logoVariant =
    isDarkMode === true ? 'dark' : isDarkMode === false ? 'light' : 'auto';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="A carregar Gestão de Negócio"
      className={`splash-screen ${modeClass} min-h-[100dvh] w-full flex flex-col items-center justify-between px-6 py-10 relative overflow-hidden`}
    >
      {children}

      {/* Top spacer to keep brand lockup optically centered */}
      <div className="h-5 shrink-0" aria-hidden="true" />

      <div className="splash-enter relative flex flex-col items-center text-center">
        {/* Subtle ambient halo (visible only in dark mode via CSS) */}
        <div
          aria-hidden="true"
          className="splash-halo pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 w-48 h-48 rounded-full"
        />

        <BrandLogo
          size="splash"
          variant={logoVariant}
          className="splash-badge relative z-10"
        />

        <h1 className="splash-title mt-7 text-[26px] sm:text-[30px] font-bold tracking-[-0.03em] leading-[1.15]">
          Gestão de Negócio
        </h1>

        <p className="splash-subtitle mt-2 text-[14px] sm:text-[15px] font-normal tracking-[-0.01em]">
          {subtitle}
        </p>

        {/* Minimal horizontal progress indicator (compositor-only transform) */}
        <div
          aria-hidden="true"
          className="splash-track mt-7 w-[168px] sm:w-[196px] h-[4px] rounded-full overflow-hidden relative"
        >
          <div className="splash-bar h-full w-[42%] rounded-full" />
        </div>
      </div>

      <p className="splash-caption text-xs font-medium tracking-[0.01em]">
        {label}
      </p>
    </div>
  );
}
