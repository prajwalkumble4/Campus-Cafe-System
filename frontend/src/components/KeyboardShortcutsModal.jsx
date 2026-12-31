import React, { useEffect } from 'react';
import {
  X,
  Keyboard,
  Search,
  ShoppingBag,
  Layers,
  FileText
} from 'lucide-react';

export default function KeyboardShortcutsModal({ isOpen, onClose }) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isMac = typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.platform);
  const cmdKey = isMac ? '⌘' : 'Ctrl';
  const altKey = isMac ? '⌥' : 'Alt';

  const shortcutGroups = [
    {
      category: 'Search & Food Discovery',
      icon: <Search className="w-4 h-4 text-[#176B50] dark:text-[#C6E56B]" />,
      items: [
        {
          keys: [cmdKey, 'K'],
          description: 'Focus food search bar immediately',
        },
        {
          keys: ['/'],
          description: 'Quick-focus search (from anywhere)',
        },
        {
          keys: ['Esc'],
          description: 'Clear search query & unfocus search',
        },
        {
          keys: ['Enter'],
          description: 'Apply search & browse matching dishes',
        },
      ],
    },
    {
      category: 'Cart, Bulk Order & Handover',
      icon: <ShoppingBag className="w-4 h-4 text-[#176B50] dark:text-[#C6E56B]" />,
      items: [
        {
          keys: ['C'],
          description: 'Open or close Cart Drawer',
        },
        {
          keys: [altKey, 'B'],
          description: 'Open Bulk Event Order modal',
        },
        {
          keys: ['Enter'],
          description: 'Place Order / Confirm Checkout (in Cart)',
        },
        {
          keys: ['0 - 9'],
          description: 'Key in 4-digit pickup handover OTP',
        },
        {
          keys: ['Backspace'],
          description: 'Erase previous OTP digit',
        },
      ],
    },
    {
      category: 'Navigation & Pages',
      icon: <Layers className="w-4 h-4 text-[#176B50] dark:text-[#C6E56B]" />,
      items: [
        {
          keys: [altKey, 'M'],
          description: 'Go to Menu / Campus Cafes Discovery',
        },
        {
          keys: [altKey, 'O'],
          description: 'View My Orders history & active tokens',
        },
      ],
    },
    {
      category: 'Modals, GST Invoices & Display',
      icon: <FileText className="w-4 h-4 text-[#176B50] dark:text-[#C6E56B]" />,
      items: [
        {
          keys: ['Esc'],
          description: 'Close active modal, drawer, or dropdown',
        },
        {
          keys: [cmdKey, 'P'],
          description: 'Print / Save A4 Official GST Invoice (when open)',
        },
        {
          keys: [altKey, 'T'],
          description: 'Toggle Light / Dark mode instantly',
        },
        {
          keys: ['?'],
          description: 'Open / close this keyboard shortcuts cheatsheet',
        },
      ],
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs animate-in fade-in duration-200 pt-safe pb-safe"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl bg-white dark:bg-[#122B24] rounded-3xl shadow-2xl border border-[#E8E2D2] dark:border-[#244B3F] overflow-hidden flex flex-col max-h-[92dvh] my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#123B32] px-5 sm:px-6 py-4 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center text-[#C6E56B] shadow-inner">
              <Keyboard className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="shortcuts-modal-title" className="text-base sm:text-lg font-black tracking-tight text-white">
                  Keyboard Shortcuts
                </h2>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#C6E56B]/20 text-[#C6E56B] border border-[#C6E56B]/30">
                  PC / Mac Pro
                </span>
              </div>
              <p className="text-xs text-[#FAF8F2]/80 font-medium">
                Navigate Campus Cafe smoothly with seamless keyboard hotkeys
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts cheatsheet"
            className="p-2 rounded-2xl text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Shortcuts Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {shortcutGroups.map((group) => (
              <div
                key={group.category}
                className="bg-[#FAF8F2] dark:bg-[#0D211B] p-4 rounded-2xl border border-[#E8E2D2] dark:border-[#244B3F] space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-black text-[#123B32] dark:text-[#C6E56B] uppercase tracking-wider">
                  {group.icon}
                  <span>{group.category}</span>
                </div>

                <div className="space-y-2">
                  {group.items.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 text-xs py-1 border-b border-[#E8E2D2]/50 dark:border-[#244B3F]/50 last:border-0"
                    >
                      <span className="text-[#647369] dark:text-[#9BB2A6] font-medium leading-tight">
                        {item.description}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {item.keys.map((k, kIdx) => (
                          <React.Fragment key={kIdx}>
                            <kbd className="inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-lg bg-white dark:bg-[#18382F] border border-[#D5CFC0] dark:border-[#2D5A4C] shadow-2xs font-mono font-bold text-[11px] text-[#1B2420] dark:text-[#FAF8F2]">
                              {k}
                            </kbd>
                            {kIdx < item.keys.length - 1 && (
                              <span className="text-[10px] text-[#647369] dark:text-[#9BB2A6] font-bold">+</span>
                            )}
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="bg-[#FAF8F2] dark:bg-[#0D211B] px-5 sm:px-6 py-3 border-t border-[#E8E2D2] dark:border-[#244B3F] flex items-center justify-between text-xs text-[#647369] dark:text-[#9BB2A6] shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="font-bold">Tip:</span>
            <span>Single-letter shortcuts are paused when typing in form inputs.</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 rounded-xl bg-[#176B50] hover:bg-[#1B7E5F] text-white font-bold cursor-pointer transition-all active:scale-95 text-xs"
          >
            Got it (Esc)
          </button>
        </div>
      </div>
    </div>
  );
}
