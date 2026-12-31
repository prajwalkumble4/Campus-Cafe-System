import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check } from 'lucide-react';

export default function CustomDropdown({
  value,
  onChange,
  placeholder = '-- Select --',
  options = [],
  groups = null,
  hasError = false,
  className = '',
  disabled = false,
}) {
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

  // Find label of currently selected item
  let selectedLabel = '';
  if (groups) {
    for (const g of groups) {
      const found = g.items.find((item) => item.value === value);
      if (found) {
        selectedLabel = found.label;
        break;
      }
    }
  } else if (options) {
    const found = options.find((opt) => (typeof opt === 'string' ? opt === value : opt.value === value));
    if (found) {
      selectedLabel = typeof found === 'string' ? found : found.label;
    }
  }

  const handleSelect = (val) => {
    onChange(val);
    setIsOpen(false);
  };

  return (
    <div className={`relative w-full ${className}`} ref={containerRef}>
      {/* Trigger Button */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className={`w-full px-3.5 py-2.5 text-xs sm:text-sm font-bold rounded-xl bg-white dark:bg-[#122B24] border transition-all duration-150 flex items-center justify-between text-left cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed select-none ${
          hasError
            ? 'border-[#E11D48] ring-[3px] ring-[#E11D48]/15 animate-field-shake'
            : isOpen
            ? 'border-[#176B50] dark:border-[#C6E56B] ring-[3px] ring-[#176B50]/20 dark:ring-[#C6E56B]/20'
            : 'border-[#E8E2D2] dark:border-[#244B3F] hover:border-[#176B50]/50 dark:hover:border-[#C6E56B]/50'
        }`}
      >
        <span
          className={`truncate pr-2 ${
            selectedLabel
              ? 'text-[#1B2420] dark:text-[#FAF8F2]'
              : 'text-[#647369] dark:text-[#9BB2A6] font-medium'
          }`}
        >
          {selectedLabel || placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[#176B50] dark:text-[#C6E56B] shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Popover Dropdown Menu */}
      {isOpen && (
        <div
          role="listbox"
          className="surface-elevated absolute left-0 right-0 top-full mt-1.5 z-50 p-1.5 rounded-2xl max-h-56 sm:max-h-64 overflow-y-auto animate-in fade-in zoom-in-95 duration-150 border border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#122B24] shadow-xl"
        >
          {/* Grouped Options (e.g. UG and PG) */}
          {groups ? (
            <div className="space-y-2">
              {groups.map((group) => (
                <div key={group.group} className="space-y-0.5">
                  <div className="px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-wider text-[#C24D18] dark:text-[#EC7B38] bg-[#FFF5EE] dark:bg-[#D95D24]/15 rounded-lg">
                    {group.group}
                  </div>
                  {group.items.map((item) => {
                    const isSelected = item.value === value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => handleSelect(item.value)}
                        className={`w-full text-left px-2.5 py-2 text-xs font-semibold rounded-[10px] flex items-center justify-between gap-2 transition-all duration-150 cursor-pointer ${
                          isSelected
                            ? 'nav-pill-active'
                            : 'text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#FAF8F2] dark:hover:bg-[#18382F]'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-white shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          ) : (
            /* Flat Options */
            <div className="space-y-0.5">
              {options.map((opt) => {
                const optVal = typeof opt === 'string' ? opt : opt.value;
                const optLabel = typeof opt === 'string' ? opt : opt.label;
                const isSelected = optVal === value;

                return (
                  <button
                    key={optVal}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(optVal)}
                    className={`w-full text-left px-2.5 py-2 text-xs font-semibold rounded-[10px] flex items-center justify-between gap-2 transition-all duration-150 cursor-pointer ${
                      isSelected
                        ? 'nav-pill-active'
                        : 'text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#FAF8F2] dark:hover:bg-[#18382F]'
                    }`}
                  >
                    <span className="truncate">{optLabel}</span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-white shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
