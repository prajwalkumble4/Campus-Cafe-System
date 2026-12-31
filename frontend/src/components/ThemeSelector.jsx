import React, { useState, useRef, useEffect } from 'react';
import { Sun, Moon, Laptop, ChevronDown, Check } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

export default function ThemeSelector({ compact = false }) {
  const { themeMode, setThemeMode, isDark, isSystem } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  // Close when clicking outside or pressing Escape
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
      document.addEventListener('touchstart', handleOutsideClick);
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const options = [
    {
      id: 'light',
      label: 'Light mode',
      icon: Sun,
      hint: 'Warm Ivory • Crisp & vibrant',
    },
    {
      id: 'dark',
      label: 'Dark mode',
      icon: Moon,
      hint: 'Botanical Noir',
    },
    {
      id: 'system',
      label: 'Device default',
      icon: Laptop,
      hint: isDark ? 'Auto (Dark)' : 'Auto (Light)',
    },
  ];

  const currentOption = options.find((o) => o.id === themeMode) || options[0];
  const CurrentIcon = currentOption.icon;

  return (
    <div className="relative inline-block text-left" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="true"
        aria-expanded={isOpen}
        title={`Theme: ${currentOption.label}`}
        className={`flex items-center gap-1.5 rounded-2xl border transition-all cursor-pointer select-none ${
          compact
            ? 'p-2 bg-[#F4F0E6] dark:bg-[#122B24] border-[#E8E2D2] dark:border-[#244B3F] text-[#1B2420] dark:text-[#FAF8F2] hover:border-[#176B50]'
            : 'px-3 py-1.5 bg-white/95 dark:bg-[#122B24]/95 backdrop-blur-md border-[#E8E2D2] dark:border-[#244B3F] text-[#1B2420] dark:text-[#FAF8F2] hover:border-[#176B50] shadow-2xs'
        }`}
      >
        <CurrentIcon className="w-4 h-4 text-[#176B50] dark:text-[#C6E56B] shrink-0" />
        <span className="text-xs font-bold hidden sm:inline truncate max-w-[95px]">
          {isSystem ? 'Device default' : currentOption.label}
        </span>
        <ChevronDown className="w-3 h-3 text-[#647369] dark:text-[#9BB2A6] shrink-0 opacity-70" />
      </button>

      {/* 3-Option Popover Menu */}
      {isOpen && (
        <div className="absolute right-0 mt-1.5 w-48 rounded-2xl bg-white/98 dark:bg-[#122B24]/98 backdrop-blur-md border border-[#E8E2D2] dark:border-[#244B3F] shadow-xl shadow-black/10 p-1.5 z-50 animate-scale">
          <div className="px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-[#647369] dark:text-[#9BB2A6] border-b border-[#F1EDE2] dark:border-[#1E4338] mb-1">
            Display Theme
          </div>

          <div className="space-y-0.5">
            {options.map((opt) => {
              const Icon = opt.icon;
              const isSelected = themeMode === opt.id;

              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setThemeMode(opt.id);
                    setIsOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#176B50] text-[#FAF8F2] shadow-2xs'
                      : 'text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#F4F0E6] dark:hover:bg-[#18382F]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Icon className={`w-3.5 h-3.5 ${isSelected ? 'text-white' : 'text-[#176B50] dark:text-[#C6E56B]'}`} />
                    <div className="text-left">
                      <div>{opt.label}</div>
                      <div className={`text-[10px] font-medium ${isSelected ? 'text-[#C6E56B]' : 'text-[#647369] dark:text-[#9BB2A6]'}`}>
                        {opt.hint}
                      </div>
                    </div>
                  </div>
                  {isSelected && <Check className="w-3.5 h-3.5 text-[#C6E56B] shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
