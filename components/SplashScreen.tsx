import React, { useEffect, useState } from 'react';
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
  subtitle = 'Controlo financeiro inteligente',
  children,
}: SplashScreenProps) {
  const [activeDot, setActiveDot] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setActiveDot((prev) => (prev + 1) % 5);
    }, 380);
    return () => clearInterval(interval);
  }, []);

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

      {/* Top spacer to keep logo perfectly centered vertically */}
      <div className="h-6 shrink-0" aria-hidden="true" />

      {/* Center Group: Logo + Subtitle + 5 loading dots */}
      <div className="splash-enter my-auto flex flex-col items-center text-center">
        {/* Subtle ambient halo */}
        <div
          aria-hidden="true"
          className="splash-halo pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 w-48 h-48 rounded-full"
        />

        <BrandLogo
          size="splash"
          variant={logoVariant}
          className="splash-badge relative z-10"
        />

        <p className="splash-subtitle mt-4 text-[14px] sm:text-[15px] font-medium tracking-[-0.01em]">
          {subtitle}
        </p>

        {/* 5 Loading Dots (Facebook style animation) */}
        <div className="flex items-center justify-center gap-2 mt-6" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => {
            const isActive = i === activeDot;
            return (
              <div
                key={i}
                className={`transition-all duration-300 rounded-full ${
                  isActive
                    ? 'w-3 h-3 bg-[#0EA5E9] scale-110 shadow-sm'
                    : 'w-2 h-2 bg-slate-300 dark:bg-zinc-700'
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* Footer: App Name at the bottom */}
      <div className="splash-caption pb-2 text-center">
        <span className="text-sm font-black tracking-[-0.02em] uppercase opacity-85">
          Gestão de Negócio
        </span>
      </div>
    </div>
  );
}
