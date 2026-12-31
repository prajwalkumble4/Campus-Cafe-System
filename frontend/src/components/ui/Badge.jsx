import React from 'react';

export default function Badge({
  children,
  variant = 'emerald', // 'emerald' | 'forest' | 'lime' | 'amber' | 'rose' | 'neutral' | 'outline'
  size = 'md', // 'sm' | 'md'
  className = '',
  icon: Icon = null,
  pulse = false,
  ...props
}) {
  const baseStyles = 'inline-flex items-center font-extrabold tracking-wide uppercase rounded-full select-none';

  const sizeStyles = {
    sm: 'text-[10px] px-2 py-0.5 gap-1',
    md: 'text-[11px] px-2.5 py-1 gap-1.5',
  };

  const variantStyles = {
    emerald:
      'bg-[#176B50]/12 text-[#176B50] dark:bg-[#176B50]/25 dark:text-[#C6E56B] border border-[#176B50]/25 dark:border-[#176B50]/40',
    forest:
      'bg-[#123B32] text-[#FAF8F2] dark:bg-[#18382F] dark:text-[#FAF8F2]',
    lime:
      'bg-[#C6E56B] text-[#123B32] font-black border border-[#A8C951]',
    amber:
      'bg-amber-500/12 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300/60 dark:border-amber-800',
    rose:
      'bg-rose-500/12 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-300/60 dark:border-rose-800',
    neutral:
      'bg-[#E6DFC8]/60 text-[#1B2420] dark:bg-[#18382F] dark:text-[#FAF8F2] border border-[#E8E2D2] dark:border-[#244B3F]',
    outline:
      'bg-transparent text-[#176B50] dark:text-[#C6E56B] border border-[#176B50]/40 dark:border-[#C6E56B]/40',
  };

  return (
    <span
      className={`${baseStyles} ${sizeStyles[size] || sizeStyles.md} ${
        variantStyles[variant] || variantStyles.emerald
      } ${className}`}
      {...props}
    >
      {pulse && (
        <span className="relative flex h-2 w-2 shrink-0">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-current opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-current"></span>
        </span>
      )}
      {Icon && <Icon className="w-3 h-3 shrink-0" />}
      <span>{children}</span>
    </span>
  );
}
