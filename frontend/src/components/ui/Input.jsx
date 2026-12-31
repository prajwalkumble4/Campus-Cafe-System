import React, { forwardRef } from 'react';

const Input = forwardRef(function Input(
  {
    label,
    error,
    helperText,
    icon: Icon = null,
    rightElement = null,
    className = '',
    containerClassName = '',
    disabled = false,
    id,
    type = 'text',
    ...props
  },
  ref
) {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className={`w-full ${containerClassName}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-extrabold uppercase tracking-wider text-[#1B2420] dark:text-[#FAF8F2] mb-1.5"
        >
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {Icon && (
          <div className="absolute left-3.5 text-[#647369] dark:text-[#9BB2A6] pointer-events-none flex items-center justify-center">
            <Icon className="w-4 h-4" />
          </div>
        )}
        <input
          ref={ref}
          id={inputId}
          type={type}
          disabled={disabled}
          className={`w-full text-sm font-medium rounded-2xl bg-white dark:bg-[#122B24] text-[#1B2420] dark:text-[#FAF8F2] border transition-all duration-200 outline-hidden focus:ring-2 focus:ring-[#176B50] dark:focus:ring-[#C6E56B] placeholder:text-[#647369]/60 dark:placeholder:text-[#9BB2A6]/50 disabled:opacity-50 disabled:cursor-not-allowed ${
            Icon ? 'pl-10' : 'pl-3.5'
          } ${rightElement ? 'pr-11' : 'pr-3.5'} py-2.5 sm:py-3 ${
            error
              ? 'border-rose-400 dark:border-rose-600 focus:ring-rose-500'
              : 'border-[#E8E2D2] dark:border-[#244B3F] hover:border-[#176B50]/50 dark:hover:border-[#238E6B]/60'
          } ${className}`}
          {...props}
        />
        {rightElement && (
          <div className="absolute right-3 flex items-center justify-center text-[#647369] dark:text-[#9BB2A6]">
            {rightElement}
          </div>
        )}
      </div>
      {error ? (
        <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400 mt-1">{error}</p>
      ) : helperText ? (
        <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6] mt-1">{helperText}</p>
      ) : null}
    </div>
  );
});

export default Input;
