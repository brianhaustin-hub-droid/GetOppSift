import React from 'react';
import { Link, LinkProps } from 'react-router-dom';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost';
type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'oppsift-primary-gradient text-white shadow-[0_8px_20px_-6px_rgba(64,85,245,0.45)] hover:shadow-[0_12px_26px_-6px_rgba(113,60,235,0.5)] border border-transparent',
  secondary:
    'bg-white text-[#18213F] border border-[#ECECF5] hover:border-[#4055F5]/40 hover:bg-[#F8F8FF] shadow-[0_2px_8px_rgba(24,33,63,0.04)]',
  outline:
    'bg-transparent text-[#4055F5] border border-[#4055F5]/30 hover:bg-[#F0EBFF]/50 hover:border-[#4055F5]',
  ghost:
    'bg-transparent text-[#18213F] hover:bg-[#F8F8FF] border border-transparent',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[40px] px-4 py-2 text-sm rounded-xl',
  md: 'min-h-[44px] px-5 py-2.5 text-[15px] rounded-xl',
  lg: 'min-h-[48px] px-6 py-3 text-[15px] rounded-xl',
};

const BASE_CLASSES =
  'inline-flex items-center justify-center gap-2 font-medium whitespace-nowrap shrink-0 transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4055F5] disabled:opacity-55 disabled:pointer-events-none cursor-pointer';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  className = '',
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${BASE_CLASSES} ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {loading && (
        <span
          className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"
          aria-hidden="true"
        />
      )}
      {children}
    </button>
  );
}

export interface LinkButtonProps extends LinkProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function LinkButton({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...rest
}: LinkButtonProps) {
  return (
    <Link
      className={`${BASE_CLASSES} ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {children}
    </Link>
  );
}
