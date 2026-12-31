import React, { useEffect, useState } from 'react';
import { X, RefreshCw, Activity, CheckCircle, Shield, HardDrive, Clock, Radio } from 'lucide-react';
import { getPwaDiagnostics, checkForAppUpdate } from '../services/pwaUpdateService';

export default function PwaDiagnosticsModal({ isOpen, onClose }) {
  const [diag, setDiag] = useState(null);
  const [isChecking, setIsChecking] = useState(false);
  const [checkResult, setCheckResult] = useState(null);

  const refreshData = async () => {
    const data = await getPwaDiagnostics();
    setDiag(data);
  };

  useEffect(() => {
    if (isOpen) {
      refreshData();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleManualCheck = async () => {
    setIsChecking(true);
    setCheckResult(null);
    try {
      const hasUpdate = await checkForAppUpdate({ forceApplyIfSafe: false });
      await refreshData();
      setCheckResult(hasUpdate ? 'New release available!' : 'App is up to date.');
    } catch {
      setCheckResult('Update check failed.');
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[#E8E2D2] dark:border-[#244B3F] pb-3">
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-[#176B50] dark:text-[#C6E56B]" />
            <h2 className="text-base sm:text-lg font-black text-[#1B2420] dark:text-[#FAF8F2]">
              PWA Health & Version Diagnostics
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 text-[#647369] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {diag ? (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div className="p-3 rounded-2xl bg-[#F4F0E6] dark:bg-[#18382F] border border-[#E8E2D2] dark:border-[#244B3F]">
                <span className="text-[10px] text-[#647369] dark:text-[#9BB2A6] font-bold block uppercase tracking-wider">
                  Running Build ID
                </span>
                <span className="font-mono font-black text-xs text-[#176B50] dark:text-[#C6E56B] break-all">
                  {diag.runningBuildId}
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-[#F4F0E6] dark:bg-[#18382F] border border-[#E8E2D2] dark:border-[#244B3F]">
                <span className="text-[10px] text-[#647369] dark:text-[#9BB2A6] font-bold block uppercase tracking-wider">
                  Server Build ID
                </span>
                <span className="font-mono font-black text-xs text-[#1B2420] dark:text-[#FAF8F2] break-all">
                  {diag.latestServerBuildId}
                </span>
              </div>
            </div>

            <div className="space-y-2 p-3 rounded-2xl bg-white dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F]">
              <div className="flex items-center justify-between py-1 border-b border-gray-100 dark:border-white/5">
                <span className="text-[#647369] dark:text-[#9BB2A6] flex items-center gap-1.5 font-medium">
                  <Shield className="w-3.5 h-3.5 text-[#176B50]" /> Release Version
                </span>
                <span className="font-bold text-[#1B2420] dark:text-[#FAF8F2]">v{diag.runningVersion}</span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-gray-100 dark:border-white/5">
                <span className="text-[#647369] dark:text-[#9BB2A6] flex items-center gap-1.5 font-medium">
                  <Radio className="w-3.5 h-3.5 text-[#176B50]" /> Service Worker Status
                </span>
                <span className="font-bold uppercase tracking-wider text-[11px] px-2 py-0.5 rounded-full bg-[#176B50]/15 text-[#176B50] dark:text-[#C6E56B]">
                  {diag.swStatus}
                </span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-gray-100 dark:border-white/5">
                <span className="text-[#647369] dark:text-[#9BB2A6] flex items-center gap-1.5 font-medium">
                  <Clock className="w-3.5 h-3.5 text-[#176B50]" /> Last Update Check
                </span>
                <span className="font-mono text-[11px] text-[#1B2420] dark:text-[#FAF8F2]">
                  {diag.lastCheckTime ? new Date(diag.lastCheckTime).toLocaleTimeString() : 'Pending'}
                </span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-gray-100 dark:border-white/5">
                <span className="text-[#647369] dark:text-[#9BB2A6] flex items-center gap-1.5 font-medium">
                  <CheckCircle className="w-3.5 h-3.5 text-[#176B50]" /> Safe-To-Update Status
                </span>
                <span className={`font-bold ${diag.isSafeToUpdate ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-500'}`}>
                  {diag.isSafeToUpdate ? 'SAFE (Ready to transition)' : 'LOCKED (Operation in progress)'}
                </span>
              </div>

              <div className="pt-1">
                <span className="text-[10px] text-[#647369] dark:text-[#9BB2A6] flex items-center gap-1 font-medium mb-1">
                  <HardDrive className="w-3.5 h-3.5 text-[#176B50]" /> Active Cache Storage Key:
                </span>
                <p className="font-mono text-[10px] text-[#1B2420] dark:text-[#FAF8F2] bg-gray-50 dark:bg-black/30 p-1.5 rounded-xl break-all">
                  {diag.activeCacheKeys}
                </p>
              </div>
            </div>

            {checkResult && (
              <div className="p-2.5 rounded-xl bg-[#176B50]/10 text-[#176B50] dark:text-[#C6E56B] text-center font-bold">
                {checkResult}
              </div>
            )}

            <div className="pt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={handleManualCheck}
                disabled={isChecking}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#176B50] hover:bg-[#123B32] text-white font-bold transition-all cursor-pointer shadow-xs active:scale-95 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
                <span>{isChecking ? 'Checking Server...' : 'Check For Updates Now'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="py-8 text-center text-sm text-[#647369] flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin" />
            <span>Reading PWA metrics...</span>
          </div>
        )}
      </div>
    </div>
  );
}
