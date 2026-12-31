import React from 'react';
import { BrandLogo } from '@/components/BrandLogo';

interface SplashScreenProps {
  /** Leave undefined during SSR Suspense fallback to follow system color scheme before hydration */
  isDarkMode?: boolean;
  /** Optional slot (e.g. toast feedback host) rendered cleanly above the splash layer */
  children?: React.ReactNode;
}

export function SplashScreen({
  isDarkMode,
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

      {/* Top spacer matching footer height so the center lockup stays dead-center */}
      <div className="h-6 shrink-0" aria-hidden="true" />

      {/* Center: Transparent logo (no background) + 5 smooth dots */}
      <div className="splash-enter my-auto flex flex-col items-center justify-center">
        <BrandLogo
          size="splash"
          framed={false}
          variant={logoVariant}
          className="relative z-10"
        />

        <div
          className="mt-7 h-4 flex items-center justify-center gap-2.5"
          aria-hidden="true"
        >
          {[0, 1, 2, 3, 4].map((index) => (
            <span
              key={index}
              className="splash-dot w-2.5 h-2.5 rounded-full block"
              style={{ animationDelay: `${index * 160}ms` }}
            />
          ))}
        </div>
      </div>

      {/* Footer: App name in blue only */}
      <footer className="h-6 flex items-center justify-center text-center shrink-0">
        <span className="splash-brand-footer text-sm sm:text-[15px] font-bold tracking-[-0.02em]">
          Gestão de Negócio
        </span>
      </footer>
    </div>
  );
}
