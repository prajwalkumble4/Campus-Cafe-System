import React, { useState } from 'react';
import { Trash2, AlertTriangle, Eye, EyeOff, Loader2, X, ShieldAlert } from 'lucide-react';

export default function DeleteAccountModal({ isOpen, onClose, onConfirm }) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!password) {
      setErrorMsg('Please enter your account password to confirm deletion.');
      return;
    }
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      await onConfirm(password);
    } catch (err) {
      console.error('Delete account error:', err);
      setErrorMsg(err.message || 'Incorrect password. Account deletion could not be verified.');
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (isSubmitting) return;
    setPassword('');
    setErrorMsg(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-3.5 sm:p-5 bg-black/75 backdrop-blur-md animate-in fade-in"
    >
      <div className="relative w-full max-w-sm rounded-3xl bg-white dark:bg-[#122B24] border border-rose-200 dark:border-rose-950/60 shadow-2xl p-5 sm:p-6 space-y-4 animate-in zoom-in-95 duration-200 max-h-[92vh] overflow-y-auto">
        {/* Close Button */}
        <button
          type="button"
          disabled={isSubmitting}
          onClick={handleClose}
          className="absolute top-4 right-4 text-[#647369] hover:text-[#1B2420] dark:hover:text-[#FAF8F2] p-1 rounded-xl cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Warning Icon Badge */}
        <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50 flex items-center justify-center mx-auto shadow-xs">
          <Trash2 className="w-6 h-6" />
        </div>

        {/* Header */}
        <div className="text-center space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-black uppercase tracking-wider mb-1">
            <ShieldAlert className="w-3 h-3" />
            <span>30-Day Recovery Grace Period</span>
          </div>
          <h3 className="text-base font-black text-[#1B2420] dark:text-[#FAF8F2] tracking-tight">
            Delete Account?
          </h3>
          <p className="text-xs text-[#647369] dark:text-[#9BB2A6] leading-relaxed">
            Your account will be deactivated and scheduled for deletion in <span className="font-bold text-rose-600 dark:text-rose-400">30 days</span>.
          </p>
        </div>

        {/* Informative Guidance Box */}
        <div className="p-3 rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] text-[11px] space-y-2 text-left">
          <div className="flex items-start gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-600 mt-1.5 shrink-0"></div>
            <p className="text-[#1B2420]/80 dark:text-[#FAF8F2]/80 leading-normal">
              <strong className="text-[#176B50] dark:text-[#C6E56B]">Account Restoration:</strong> If you change your mind and log back in within 30 days, your account will be instantly restored.
            </p>
          </div>
          <div className="flex items-start gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-[#176B50] mt-1.5 shrink-0"></div>
            <p className="text-[#1B2420]/80 dark:text-[#FAF8F2]/80 leading-normal">
              <strong className="text-[#1B2420] dark:text-[#FAF8F2]">Record Preservation:</strong> Past order and billing records are kept in college analytics for cafe owners and administration.
            </p>
          </div>
        </div>

        {/* Password Confirmation Form */}
        <form onSubmit={handleSubmit} className="space-y-3 pt-1">
          <div>
            <label className="block text-[11px] font-extrabold uppercase tracking-wider text-[#1B2420] dark:text-[#FAF8F2] mb-1 text-left">
              Confirm Account Password *
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Enter current password"
                className="w-full px-3 py-2 text-xs font-bold rounded-xl bg-white dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] text-[#1B2420] dark:text-[#FAF8F2] focus:outline-none focus:ring-2 focus:ring-rose-500 pr-9"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#647369] hover:text-[#1B2420] dark:hover:text-[#FAF8F2] p-1 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-[11px] font-semibold flex items-center gap-2 text-left">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-2 pt-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleClose}
              className="w-full py-2.5 px-3 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-[#FAF8F2] dark:bg-[#0D211B] text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] transition-all cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black shadow-md shadow-rose-600/20 transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Deleting...</span>
                </>
              ) : (
                <>
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Account</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
