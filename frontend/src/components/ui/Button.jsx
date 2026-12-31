import React from 'react';
import { Loader2 } from 'lucide-react';

export default function Button({
  children,
  variant = 'primary', // 'primary' | 'forest' | 'emerald' | 'lime' | 'outline' | 'secondary' | 'ghost' | 'destructive'
  size = 'md', // 'sm' | 'md' | 'lg' | 'icon'
  isLoading = false,
  disabled = false,
  className = '',
  icon: Icon = null,
  iconPosition = 'left',
  type = 'button',
  onClick,
  ...props
}) {
  const baseStyles =
    'inline-flex items-center justify-center font-bold transition-all duration-200 select-none cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-offset-2 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none disabled:active:scale-100';

  const sizeStyles = {
    sm: 'text-xs px-3 py-1.5 rounded-xl gap-1.5 min-h-[34px]',
    md: 'text-sm px-4 py-2.5 rounded-2xl gap-2 min-h-[42px]',
    lg: 'text-base px-5 py-3.5 rounded-2xl gap-2.5 min-h-[50px] shadow-sm',
    icon: 'w-10 h-10 p-0 rounded-xl items-center justify-center shrink-0',
  };

  const variantStyles = {
    primary:
      'bg-[#123B32] hover:bg-[#176B50] text-[#FAF8F2] shadow-md shadow-[#123B32]/20 focus-visible:ring-[#176B50] dark:bg-[#176B50] dark:hover:bg-[#238E6B]',
    forest:
      'bg-[#0B2620] hover:bg-[#123B32] text-[#FAF8F2] shadow-md shadow-[#0B2620]/25 focus-visible:ring-[#123B32]',
    emerald:
      'bg-[#176B50] hover:bg-[#1B7E5F] text-[#FAF8F2] shadow-md shadow-[#176B50]/25 focus-visible:ring-[#176B50]',
    lime:
      'bg-[#C6E56B] hover:bg-[#B7D858] text-[#123B32] font-black shadow-sm shadow-[#C6E56B]/40 focus-visible:ring-[#C6E56B] dark:bg-[#C6E56B] dark:text-[#091A16]',
    outline:
      'bg-transparent hover:bg-[#176B50]/10 text-[#123B32] dark:text-[#FAF8F2] border border-[#E8E2D2] dark:border-[#244B3F] hover:border-[#176B50] dark:hover:border-[#C6E56B] focus-visible:ring-[#176B50]',
    secondary:
      'bg-[#F1EDE2] hover:bg-[#E6DFC8] text-[#1B2420] dark:bg-[#18382F] dark:hover:bg-[#234E42] dark:text-[#FAF8F2] border border-[#E8E2D2] dark:border-[#244B3F] focus-visible:ring-[#176B50]',
    ghost:
      'bg-transparent hover:bg-[#176B50]/10 dark:hover:bg-[#244B3F]/50 text-[#1B2420] dark:text-[#FAF8F2] focus-visible:ring-[#176B50]',
    destructive:
      'bg-rose-600 hover:bg-rose-700 text-white shadow-md shadow-rose-600/20 focus-visible:ring-rose-500',
  };

  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      onClick={onClick}
      className={`${baseStyles} ${sizeStyles[size] || sizeStyles.md} ${
        variantStyles[variant] || variantStyles.primary
      } ${className}`}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
      ) : (
        Icon && iconPosition === 'left' && <Icon className="w-4 h-4 shrink-0" />
      )}
      <span>{children}</span>
      {!isLoading && Icon && iconPosition === 'right' && (
        <Icon className="w-4 h-4 shrink-0" />
      )}
    </button>
  );
}
