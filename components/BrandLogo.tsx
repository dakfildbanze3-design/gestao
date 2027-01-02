import React from 'react';

export type BrandLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'splash';

interface BrandLogoProps {
  size?: BrandLogoSize;
  alt?: string;
  className?: string;
  /** Disable frame border/background when rendering on an already framed container */
  framed?: boolean;
  /** Optional explicit dark/light mode styling override when outside .dark ancestor */
  variant?: 'auto' | 'light' | 'dark';
}

const SIZE_CLASSES: Record<BrandLogoSize, string> = {
  xs: 'w-6 h-6 rounded-[6px] p-[2px]',
  sm: 'w-8 h-8 rounded-[8px] p-[3px]',
  md: 'w-9 h-9 rounded-xl p-[4px]',
  lg: 'w-10 h-10 rounded-xl p-[4px]',
  splash: 'w-[88px] h-[88px] sm:w-[96px] sm:h-[96px]',
};

const FRAME_CLASSES: Record<'auto' | 'light' | 'dark', string> = {
  auto: 'bg-white border border-slate-200/90 dark:bg-[#141820] dark:border-zinc-800',
  light: 'bg-white border border-slate-200/90',
  dark: 'bg-[#141820] border border-zinc-800',
};

const PIXEL_SIZES: Record<BrandLogoSize, number> = {
  xs: 24,
  sm: 32,
  md: 36,
  lg: 40,
  splash: 96,
};

export function BrandLogo({
  size = 'md',
  alt = 'Gestão de Negócio',
  className = '',
  framed = true,
  variant = 'auto',
}: BrandLogoProps) {
  const frameClass = framed ? FRAME_CLASSES[variant] : '';
  const splashPaddingClass = size === 'splash' && framed ? 'rounded-[24px] p-3.5' : '';
  const pixelSize = PIXEL_SIZES[size];

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 overflow-hidden select-none ${SIZE_CLASSES[size]} ${splashPaddingClass} ${frameClass} ${className}`}
    >
      <img
        src="/logo.svg"
        alt={alt}
        width={pixelSize}
        height={pixelSize}
        loading="eager"
        decoding="sync"
        fetchPriority={size === 'splash' ? 'high' : undefined}
        draggable={false}
        className="w-full h-full object-contain block"
      />
    </span>
  );
}
