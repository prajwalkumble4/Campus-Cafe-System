import React, { useState, useEffect } from 'react';

export default function SplashScreen({ onComplete }) {
  // Guard: Only display on cold initial app startup per session, never repeat on route changes or re-renders
  const [isVisible, setIsVisible] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return !sessionStorage.getItem('campus_cafe_splash_shown');
    } catch {
      return false;
    }
  });
  const [isFading, setIsFading] = useState(false);

  useEffect(() => {
    const preOverlay = document.getElementById('startup-splash-overlay');

    if (!isVisible) {
      if (preOverlay && preOverlay.parentNode) {
        preOverlay.parentNode.removeChild(preOverlay);
      }
      return;
    }

    try {
      sessionStorage.setItem('campus_cafe_splash_shown', 'true');
    } catch {}

    // Cleanly remove initial pre-render splash overlay from index.html
    if (preOverlay) {
      preOverlay.style.opacity = '0';
      setTimeout(() => {
        if (preOverlay && preOverlay.parentNode) {
          preOverlay.parentNode.removeChild(preOverlay);
        }
      }, 200);
    }

    // Snappy, professional startup timing: 800ms hold -> 300ms smooth fade
    const fadeTimer = setTimeout(() => {
      setIsFading(true);
    }, 800);

    const completeTimer = setTimeout(() => {
      setIsVisible(false);
      if (onComplete) onComplete();
    }, 1100);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(completeTimer);
    };
  }, [isVisible, onComplete]);

  if (!isVisible) return null;

  return (
    <div
      id="campus-cafe-splash-screen"
      className={`fixed inset-0 z-[999999] bg-[#000000] flex items-center justify-center select-none transition-opacity duration-300 ease-out ${
        isFading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{ backgroundColor: '#000000' }}
      aria-hidden="true"
    >
      {/* Official Campus Cafe Logo centered on pure black background - no shadows, no captions */}
      <div className="flex items-center justify-center p-6">
        <img
          src="/logo.png"
          alt="Campus Cafe Official Logo"
          className="w-48 sm:w-64 max-w-[80vw] h-auto object-contain animate-splash-logo"
        />
      </div>
    </div>
  );
}
