import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { subscribePwaStatus } from '../services/pwaUpdateService';

export default function PwaUpdateIndicator() {
  const [updateStatus, setUpdateStatus] = useState(null);

  useEffect(() => {
    const unsubscribe = subscribePwaStatus((status) => {
      if (status.state === 'APPLYING' || status.state === 'UPDATE_AVAILABLE') {
        setUpdateStatus(status);
      } else {
        // Auto dismiss after brief moment
        const timer = setTimeout(() => {
          setUpdateStatus(null);
        }, 1500);
        return () => clearTimeout(timer);
      }
    });

    return unsubscribe;
  }, []);

  if (!updateStatus || updateStatus.state !== 'APPLYING') {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-[9999] pointer-events-none animate-in fade-in slide-in-from-top duration-200"
    >
      <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#123B32] text-[#C6E56B] shadow-lg shadow-black/25 border border-[#176B50] text-xs font-bold">
        <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#C6E56B]" />
        <span>Applying latest update...</span>
      </div>
    </div>
  );
}
