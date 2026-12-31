import React from 'react';

export function Card({ children, className = '', hoverEffect = false, ...props }) {
  return (
    <div
      className={`bg-white/95 dark:bg-[#122B24]/95 backdrop-blur-md rounded-3xl border border-[#E8E2D2] dark:border-[#244B3F] shadow-xs ${
        hoverEffect ? 'hover-lift' : ''
      } transition-all duration-200 ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className = '', ...props }) {
  return (
    <div className={`p-5 sm:p-6 pb-3 ${className}`} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({ children, className = '', ...props }) {
  return (
    <h3 className={`font-black text-lg sm:text-xl text-[#1B2420] dark:text-[#FAF8F2] tracking-tight ${className}`} {...props}>
      {children}
    </h3>
  );
}

export function CardDescription({ children, className = '', ...props }) {
  return (
    <p className={`text-xs sm:text-sm text-[#647369] dark:text-[#9BB2A6] mt-1 ${className}`} {...props}>
      {children}
    </p>
  );
}

export function CardContent({ children, className = '', ...props }) {
  return (
    <div className={`p-5 sm:p-6 pt-0 ${className}`} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({ children, className = '', ...props }) {
  return (
    <div className={`p-5 sm:p-6 pt-0 border-t border-[#F1EDE2] dark:border-[#1E4338] mt-4 flex items-center justify-between ${className}`} {...props}>
      {children}
    </div>
  );
}
