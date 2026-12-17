import React, { useId } from 'react';

export type OppSiftLogoVariant =
  | 'horizontal'
  | 'icon'
  | 'stacked'
  | 'monochrome'
  | 'compact';

export interface OppSiftLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  variant?: OppSiftLogoVariant;
  showWordmark?: boolean;
  showSlogan?: boolean;
}

const OFFICIAL_LOGO_SRC = '/assets/aistudio/Screenshot_20261217_034921_ChatGPT_3b84917d.jpg';

export function OppSiftLogo({
  className = '',
  size = 'md',
  variant = 'horizontal',
  showWordmark = true,
  showSlogan = false,
}: OppSiftLogoProps) {
  const gradLeft = useId();
  const gradRight = useId();
  const effectiveVariant: OppSiftLogoVariant =
    !showWordmark && variant === 'horizontal' ? 'icon' : variant;

  const markDimension =
    effectiveVariant === 'compact'
      ? 'w-7 h-7'
      : effectiveVariant === 'stacked'
        ? size === 'lg'
          ? 'w-14 h-14'
          : 'w-12 h-12'
        : size === 'sm'
          ? 'w-7 h-7'
          : size === 'lg'
            ? 'w-11 h-11'
            : showSlogan
              ? 'w-10 h-10'
              : 'w-8 h-8';

  const officialImgHeight =
    effectiveVariant === 'compact'
      ? 'h-8'
      : size === 'sm'
        ? 'h-9'
        : size === 'lg'
          ? 'h-14'
          : showSlogan
            ? 'h-11 sm:h-12'
            : 'h-10';

  const textSize =
    effectiveVariant === 'compact'
      ? 'text-[17px]'
      : size === 'sm'
        ? 'text-lg'
        : size === 'lg'
          ? 'text-[26px]'
          : 'text-[21px]';

  const isMonochrome = effectiveVariant === 'monochrome';
  const showText = effectiveVariant !== 'icon' && showWordmark;

  if (effectiveVariant === 'horizontal' && showText) {
    return (
      <span className={`inline-flex items-center whitespace-nowrap shrink-0 select-none ${className}`}>
        <img
          src={OFFICIAL_LOGO_SRC}
          alt="OppSift — Human expertise. Better AI."
          width={578}
          height={177}
          decoding="async"
          className={`${officialImgHeight} w-auto object-contain mix-blend-multiply`}
        />
      </span>
    );
  }

  const markSvg = (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${markDimension} shrink-0`}
      aria-hidden="true"
    >
      {!isMonochrome && (
        <defs>
          <linearGradient
            id={gradLeft}
            x1="8"
            y1="32"
            x2="40"
            y2="12"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#2563EB" />
            <stop offset="55%" stopColor="#3B63F5" />
            <stop offset="100%" stopColor="#7143EC" />
          </linearGradient>
          <linearGradient
            id={gradRight}
            x1="24"
            y1="52"
            x2="56"
            y2="32"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#6D28D9" />
            <stop offset="100%" stopColor="#A64EDB" />
          </linearGradient>
        </defs>
      )}
      <path
        d="M31.8 9.2L10.6 25.4C7.2 28 7.2 33 10.6 35.6L21.8 44.1C24.2 45.9 27.6 45.2 29.1 42.6L31.4 38.7C29.3 39.2 27.1 38.7 25.3 37.3L19.1 32.5C17.8 31.5 17.8 29.5 19.1 28.5L32.4 18.3C34.2 16.9 36.7 17.1 38.3 18.7L43.2 23.6L49.9 18.4L39.6 9.5C37.4 7.6 34.1 7.5 31.8 9.2Z"
        fill={isMonochrome ? '#192448' : `url(#${gradLeft})`}
      />
      <path
        d="M32.2 54.8L53.4 38.6C56.8 36 56.8 31 53.4 28.4L42.2 19.9C39.8 18.1 36.4 18.8 34.9 21.4L32.6 25.3C34.7 24.8 36.9 25.3 38.7 26.7L44.9 31.5C46.2 32.5 46.2 34.5 44.9 35.5L31.6 45.7C29.8 47.1 27.3 46.9 25.7 45.3L20.8 40.4L14.1 45.6L24.4 54.5C26.6 56.4 29.9 56.5 32.2 54.8Z"
        fill={isMonochrome ? '#192448' : `url(#${gradRight})`}
        fillOpacity={isMonochrome ? 0.82 : 1}
      />
      <path
        d="M27.6 31.2L31.8 27.9C33.1 26.9 34.9 27 36.1 28.1L36.5 28.5C37.7 29.6 37.6 31.5 36.3 32.5L32.1 35.8C30.8 36.8 29 36.7 27.8 35.6L27.4 35.2C26.2 34.1 26.3 32.2 27.6 31.2Z"
        fill="#192448"
        fillOpacity={isMonochrome ? 0.22 : 0.14}
      />
    </svg>
  );

  if (effectiveVariant === 'stacked') {
    return (
      <span
        className={`inline-flex flex-col items-center gap-2 whitespace-nowrap shrink-0 select-none ${className}`}
      >
        {markSvg}
        {showText && (
          <span className="flex flex-col items-center">
            <span
              className={`font-display font-extrabold tracking-tight text-[#192448] leading-none ${textSize}`}
            >
              OppSift
            </span>
            {showSlogan && (
              <span className="text-[11px] font-medium text-[#475577] mt-1 tracking-tight">
                Human expertise. Better AI.
              </span>
            )}
          </span>
        )}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none ${className}`}
    >
      {markSvg}
      {showText && (
        <span className="flex flex-col">
          <span
            className={`font-display font-extrabold tracking-tight text-[#192448] leading-none ${textSize}`}
          >
            OppSift
          </span>
          {showSlogan && (
            <span className="text-[11px] font-medium text-[#475577] mt-0.5 tracking-tight">
              Human expertise. Better AI.
            </span>
          )}
        </span>
      )}
    </span>
  );
}
