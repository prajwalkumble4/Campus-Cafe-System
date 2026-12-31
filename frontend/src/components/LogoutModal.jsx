import React, { useEffect } from 'react';
import { LogOut, X } from 'lucide-react';

export default function LogoutModal({ isOpen, onClose, onConfirm }) {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        onConfirm();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, onConfirm]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="logout-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-backdrop-in"
    >
      <div
        className="relative w-full max-w-sm rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-2xl p-6 sm:p-7 space-y-5 animate-modal-in"
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="absolute top-4 right-4 p-2 rounded-xl text-[#647369] dark:text-[#9BB2A6] hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Modal Icon & Header */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50 flex items-center justify-center shadow-xs">
            <LogOut className="w-7 h-7" />
          </div>

          <div className="space-y-1">
            <h2 id="logout-modal-title" className="text-lg font-black text-[#1B2420] dark:text-[#FAF8F2] tracking-tight">
              Log Out of Campus Cafe?
            </h2>
            <p className="text-xs text-[#647369] dark:text-[#9BB2A6] leading-relaxed">
              Are you sure you want to log out of your session? You will need your credentials or OTP to sign back in.
            </p>
          </div>
        </div>

        {/* Action Buttons with Comfortable Breathing Space */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-3 px-4 rounded-2xl border border-[#E8E2D2] dark:border-[#244B3F] bg-[#FAF8F2] dark:bg-[#0D211B] text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] transition-all cursor-pointer active:scale-98 shadow-2xs"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={onConfirm}
            className="w-full py-3 px-4 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black shadow-md shadow-rose-600/25 transition-all cursor-pointer tactile-btn cta-sheen flex items-center justify-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Yes, Log Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
