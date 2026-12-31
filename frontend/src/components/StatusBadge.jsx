import React from 'react';
import { Clock, CheckCircle2, AlertCircle, Sparkles } from 'lucide-react';

export default function StatusBadge({ status, size = 'md' }) {
  const isLg = size === 'lg';

  switch (status) {
    case 'PREPARING':
      return (
        <span
          className={`inline-flex items-center gap-1.5 font-semibold tracking-wide uppercase rounded-full bg-[#FFFBEB] text-[#B45309] dark:bg-amber-950/70 dark:text-amber-300 border border-[#FDE68A] dark:border-amber-800 select-none ${
            isLg ? 'px-4 py-1.5 text-xs shadow-xs' : 'px-2.5 py-1 text-[10.5px]'
          }`}
        >
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-500 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-600"></span>
          </span>
          <Clock className={isLg ? 'w-3.5 h-3.5 text-[#B45309] dark:text-amber-400' : 'w-3 h-3 text-[#B45309] dark:text-amber-400'} />
          <span>In Kitchen</span>
        </span>
      );

    case 'READY_FOR_PICKUP':
      return (
        <span
          className={`inline-flex items-center gap-1.5 font-bold tracking-wide uppercase rounded-full bg-[#ECFDF5] text-[#047857] dark:bg-emerald-950/70 dark:text-emerald-300 border border-[#A7F3D0] dark:border-emerald-800 shadow-xs select-none ${
            isLg ? 'px-4 py-1.5 text-xs ring-2 ring-[#A7F3D0]/60' : 'px-2.5 py-1 text-[10.5px]'
          }`}
        >
          <Sparkles className={isLg ? 'w-3.5 h-3.5 text-[#047857] dark:text-emerald-300' : 'w-3 h-3 text-[#047857] dark:text-emerald-300'} />
          <span>Ready for Pickup</span>
        </span>
      );

    case 'COMPLETED':
      return (
        <span
          className={`inline-flex items-center gap-1.5 font-semibold tracking-wide uppercase rounded-full bg-[#EFECE6] text-[#18181B] dark:bg-[#232329] dark:text-[#FAF8F5] border border-[#D4D4D8] dark:border-white/15 select-none ${
            isLg ? 'px-4 py-1.5 text-xs' : 'px-2.5 py-1 text-[10.5px]'
          }`}
        >
          <CheckCircle2 className={isLg ? 'w-3.5 h-3.5 text-[#047857] dark:text-emerald-400' : 'w-3 h-3 text-[#047857] dark:text-emerald-400'} />
          <span>Picked Up</span>
        </span>
      );

    case 'CANCELLED':
      return (
        <span
          className={`inline-flex items-center gap-1.5 font-semibold tracking-wide uppercase rounded-full bg-[#FFF1F2] dark:bg-rose-950/70 text-[#BE123C] dark:text-rose-300 border border-[#FECDD3] dark:border-rose-800 select-none ${
            isLg ? 'px-4 py-1.5 text-xs' : 'px-2.5 py-1 text-[10.5px]'
          }`}
        >
          <AlertCircle className={isLg ? 'w-3.5 h-3.5 text-[#BE123C]' : 'w-3 h-3 text-[#BE123C]'} />
          <span>Cancelled</span>
        </span>
      );

    default:
      return (
        <span
          className={`inline-flex items-center gap-1.5 font-bold tracking-wide uppercase rounded-full bg-slate-100 dark:bg-[#18382F] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-[#244B3F] select-none ${
            isLg ? 'px-4 py-1.5 text-xs' : 'px-2.5 py-1 text-[10.5px]'
          }`}
        >
          <span>{status}</span>
        </span>
      );
  }
}
