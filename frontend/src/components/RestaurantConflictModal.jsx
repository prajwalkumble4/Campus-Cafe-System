import React, { useEffect } from 'react';
import { AlertCircle, Trash2, X } from 'lucide-react';
import { useCart } from '../context/CartContext';

export default function RestaurantConflictModal() {
  const { restaurantConflict, resolveConflictAndReplace, dismissConflict } = useCart();

  // Keyboard navigation: Esc to dismiss, Enter to replace
  useEffect(() => {
    if (!restaurantConflict) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        dismissConflict();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        resolveConflictAndReplace();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [restaurantConflict, dismissConflict, resolveConflictAndReplace]);

  if (!restaurantConflict) return null;

  const { currentRestaurant, newRestaurant, pendingItem } = restaurantConflict;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200 pt-safe pb-safe">
      <div className="bg-white/98 dark:bg-[#122B24]/98 border border-[#E8E2D2] dark:border-[#244B3F] rounded-3xl p-5 sm:p-6 max-w-sm w-full shadow-2xl relative space-y-4 my-auto max-h-[94dvh] overflow-y-auto">
        <button
          onClick={dismissConflict}
          className="absolute top-4 right-4 p-1.5 rounded-xl text-[#647369] hover:text-[#1B2420] dark:hover:text-[#FAF8F2] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>

        <div className="text-center space-y-1.5">
          <h3 className="font-black text-lg text-[#1B2420] dark:text-[#FAF8F2] tracking-tight">
            Replace Cart Items?
          </h3>
          <p className="text-xs text-[#647369] dark:text-[#9BB2A6] leading-relaxed font-medium">
            Your cart already contains items from{' '}
            <span className="font-bold text-[#176B50] dark:text-[#C6E56B]">
              "{currentRestaurant}"
            </span>
            . To order{' '}
            <span className="font-bold text-[#1B2420] dark:text-[#FAF8F2]">
              "{pendingItem.name}"
            </span>{' '}
            from{' '}
            <span className="font-bold text-[#176B50] dark:text-[#C6E56B]">
              "{newRestaurant}"
            </span>
            , your current cart will be cleared.
          </p>
        </div>

        <div className="flex gap-2.5 pt-2">
          <button
            onClick={dismissConflict}
            className="flex-1 py-2.5 px-3 rounded-2xl border border-[#E8E2D2] dark:border-[#244B3F] text-[#1B2420] dark:text-[#FAF8F2] font-black text-xs hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] transition-colors cursor-pointer"
          >
            Keep Cart
          </button>
          <button
            onClick={resolveConflictAndReplace}
            className="flex-1 py-2.5 px-3 rounded-2xl bg-[#123B32] hover:bg-[#176B50] text-[#FAF8F2] font-black text-xs shadow-md shadow-[#123B32]/25 transition-all cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear & Add</span>
          </button>
        </div>
      </div>
    </div>
  );
}
