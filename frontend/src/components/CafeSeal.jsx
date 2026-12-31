import React from 'react';

/**
 * Official Dynamic Circular Seal Stamp for Campus Cafes
 * Automatically generated when a cafe is registered on the platform.
 * Used exclusively on Bulk Event Order Official Invoices.
 */
export default function CafeSeal({ cafeName = 'Campus Cafe', orderId, date }) {
  const displayCafe = (cafeName || 'CAMPUS CAFE').toUpperCase();
  const year = date ? new Date(date).getFullYear() : new Date().getFullYear();
  const serialCode = orderId ? `SEC-${String(orderId).slice(-4)}` : 'SEC-9603';

  return (
    <div className="relative inline-flex flex-col items-center select-none pointer-events-none transform -rotate-3 hover:rotate-0 transition-transform">
      <svg
        width="140"
        height="140"
        viewBox="0 0 160 160"
        className="text-[#123B32] drop-shadow-xs"
        style={{ filter: 'contrast(120%)' }}
      >
        {/* Outer Outer Thin Circle */}
        <circle cx="80" cy="80" r="76" fill="none" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.8" />
        
        {/* Outer Beaded / Dashed Ring */}
        <circle
          cx="80"
          cy="80"
          r="71"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeDasharray="4 2"
          strokeOpacity="0.9"
        />

        {/* Inner Solid Circle */}
        <circle cx="80" cy="80" r="50" fill="none" stroke="currentColor" strokeWidth="1.8" strokeOpacity="0.85" />
        <circle cx="80" cy="80" r="46" fill="none" stroke="currentColor" strokeWidth="0.8" strokeOpacity="0.5" />

        {/* Curved Path for Cafe Name (Top Arc) */}
        <path
          id="sealTopPath"
          d="M 22 80 A 58 58 0 0 1 138 80"
          fill="none"
        />
        <text className="fill-current text-[10px] font-black uppercase tracking-[0.16em]">
          <textPath href="#sealTopPath" startOffset="50%" textAnchor="middle">
            ★ {displayCafe} ★
          </textPath>
        </text>

        {/* Curved Path for College Name (Bottom Arc) */}
        <path
          id="sealBottomPath"
          d="M 138 80 A 58 58 0 0 1 22 80"
          fill="none"
        />
        <text className="fill-current text-[8.5px] font-extrabold uppercase tracking-[0.18em]">
          <textPath href="#sealBottomPath" startOffset="50%" textAnchor="middle">
            ST. AGNES COLLEGE (AUTONOMOUS)
          </textPath>
        </text>

        {/* Center Content: Seal Emblem & Verification Code */}
        <g className="fill-current text-center" transform="translate(80, 80)">
          {/* Coffee Cup / Institutional Crown Motif */}
          <path
            d="M -9 -14 L 9 -14 L 8 -5 C 8 2 2 6 -9 -2 Z M 9 -12 C 12 -12 14 -10 14 -8 C 14 -6 12 -4 9 -4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <text
            y="7"
            textAnchor="middle"
            className="text-[7.5px] font-black tracking-wider uppercase fill-current"
          >
            OFFICIAL SEAL
          </text>
          <text
            y="17"
            textAnchor="middle"
            className="text-[6.5px] font-mono font-bold tracking-widest uppercase fill-current opacity-85"
          >
            {year} • {serialCode}
          </text>
        </g>
      </svg>
      <span className="text-[9px] font-black uppercase tracking-wider text-[#123B32] mt-1 font-mono">
        Official Vendor Seal
      </span>
    </div>
  );
}
