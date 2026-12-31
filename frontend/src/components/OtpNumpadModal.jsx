import React, { useState, useEffect, useCallback } from 'react';
import {
  X, Delete, CheckCircle2, AlertCircle,
  Loader2, Banknote, Smartphone, PackageCheck
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { ordersApi } from '../api/orders';

export default function OtpNumpadModal({ isOpen, onClose, onOrderCompleted, initialOtp = '' }) {
  const [otp, setOtp] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [verificationResult, setVerificationResult] = useState(null);
  const [isCompleting, setIsCompleting] = useState(false);

  const verifyCode = useCallback(async (codeToVerify) => {
    setIsVerifying(true);
    setErrorMsg(null);
    try {
      const res = await ordersApi.verifyOtp(codeToVerify);
      if (res.valid) {
        setVerificationResult(res);
        try {
          confetti({ particleCount: 40, spread: 60, origin: { y: 0.6 } });
        } catch {}
      } else {
        setErrorMsg(res.message || 'Invalid OTP code. Please check and re-enter.');
        setOtp('');
        if (res.already_collected || String(res.message || '').toLowerCase().includes('already been collected')) {
          setTimeout(() => {
            onClose();
          }, 2000);
        }
      }
    } catch (err) {
      console.error('OTP check error:', err);
      setErrorMsg(err.message || 'Failed to verify OTP with server.');
      setOtp('');
    } finally {
      setIsVerifying(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      const cleaned = String(initialOtp || '').replace(/\D/g, '').slice(0, 4);
      setOtp(cleaned);
      setErrorMsg(null);
      setVerificationResult(null);
      setIsVerifying(false);
      setIsCompleting(false);
      if (cleaned.length === 4) {
        verifyCode(cleaned);
      }
    }
  }, [isOpen, initialOtp, verifyCode]);

  const handleDigitClick = useCallback((digit) => {
    if (otp.length < 4 && !verificationResult) {
      const nextOtp = otp + digit;
      setOtp(nextOtp);
      setErrorMsg(null);

      // Auto-trigger verification when 4th digit is keyed in!
      if (nextOtp.length === 4) {
        verifyCode(nextOtp);
      }
    }
  }, [otp, verificationResult, verifyCode]);

  const handleBackspace = useCallback(() => {
    if (!verificationResult) {
      setOtp((prev) => prev.slice(0, -1));
      setErrorMsg(null);
    }
  }, [verificationResult]);

  const handleClear = () => {
    setOtp('');
    setErrorMsg(null);
    setVerificationResult(null);
  };

  const handleConfirmHandover = useCallback(async () => {
    if (!verificationResult?.order?.id) return;
    setIsCompleting(true);
    try {
      const updatedOrder = await ordersApi.completeHandover(verificationResult.order.id);
      try {
        confetti({ particleCount: 70, spread: 80, origin: { y: 0.5 } });
      } catch {}

      if (onOrderCompleted) {
        onOrderCompleted(updatedOrder);
      }
      setTimeout(() => {
        onClose();
      }, 700);
    } catch (err) {
      console.error('Handover completion error:', err);
      setErrorMsg(err.message || 'Failed to complete handover.');
    } finally {
      setIsCompleting(false);
    }
  }, [verificationResult, onOrderCompleted, onClose]);

  // Support physical and Bluetooth/touch keyboards on tablets and mobile
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (verificationResult) {
        if (e.key === 'Enter') {
          handleConfirmHandover();
        } else if (e.key === 'Escape') {
          onClose();
        }
        return;
      }

      if (e.key >= '0' && e.key <= '9') {
        handleDigitClick(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      } else if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, verificationResult, handleConfirmHandover, handleDigitClick, handleBackspace, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/75 backdrop-blur-xs animate-fade-in overflow-y-auto pt-safe pb-safe">
      <div className="relative w-full max-w-lg landscape:max-w-xl bg-white dark:bg-[#122B24] rounded-3xl shadow-2xl overflow-hidden border border-[#E8E2D2] dark:border-[#244B3F] transition-colors my-auto max-h-[92dvh] flex flex-col">
        {/* Header */}
        <div className="bg-[#123B32] text-white px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between border-b border-[#244B3F] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-2xl bg-[#176B50] flex items-center justify-center font-black text-[#C6E56B] shadow-xs">
              #
            </div>
            <div>
              <h2 className="font-black text-sm sm:text-base leading-tight">Verify Student OTP</h2>
              <p className="text-[11px] sm:text-xs text-[#C6E56B] font-bold">Match 4-digit code for instant handover</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-full text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-3.5 sm:p-6 flex-1 min-h-0 overflow-y-auto">
          {!verificationResult ? (
            /* STEP 1: Enter OTP with Touch Numpad */
            <div className="flex flex-col landscape:flex-row landscape:items-center landscape:justify-center gap-3 sm:gap-4 landscape:gap-6">
              {/* Left Side: Slots and Status */}
              <div className="flex-1 flex flex-col items-center justify-center">
                {/* OTP Slots Display */}
                <div className="flex items-center justify-center gap-2 sm:gap-3 mb-3 sm:mb-4">
                  {[0, 1, 2, 3].map((idx) => {
                    const digit = otp[idx] || '';
                    const isCurrent = otp.length === idx;

                    return (
                      <div
                        key={idx}
                        className={`w-12 h-14 sm:w-16 sm:h-18 rounded-2xl flex items-center justify-center text-2xl sm:text-4xl font-black font-mono transition-all duration-150 ${
                          digit
                            ? 'bg-[#176B50]/15 dark:bg-[#176B50]/30 border-2 border-[#176B50] text-[#123B32] dark:text-[#C6E56B] shadow-xs'
                            : isCurrent
                            ? 'bg-white dark:bg-[#18382F] border-2 border-[#176B50] dark:border-[#C6E56B] ring-4 ring-[#176B50]/20'
                            : 'bg-[#F4F0E6] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] text-[#647369]'
                        }`}
                      >
                        {digit}
                      </div>
                    );
                  })}
                </div>

                {/* Status / Error feedback */}
                {isVerifying ? (
                  <div className="mb-2 py-1.5 px-3 rounded-xl bg-[#176B50]/15 dark:bg-[#176B50]/30 border border-[#176B50]/30 text-center flex items-center justify-center gap-2 text-xs font-bold text-[#176B50] dark:text-[#C6E56B] animate-pulse">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Checking token...</span>
                  </div>
                ) : errorMsg ? (
                  <div className="mb-2 py-1.5 px-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-center flex items-center justify-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-400 animate-shake">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                ) : (
                  <p className="text-center text-xs text-[#647369] dark:text-[#9BB2A6] font-medium mb-1">
                    Ask student for 4-digit pickup code
                  </p>
                )}
              </div>

              {/* Right Side: Numpad Grid */}
              <div className="w-full max-w-xs mx-auto">
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((digit) => (
                    <button
                      key={digit}
                      type="button"
                      onClick={() => handleDigitClick(String(digit))}
                      className="h-11 sm:h-14 landscape:h-10 sm:landscape:h-12 rounded-2xl bg-[#F4F0E6] dark:bg-[#18382F] hover:bg-[#E6DFC8] dark:hover:bg-[#234E42] active:bg-[#176B50] active:text-white font-black text-xl sm:text-2xl text-[#1B2420] dark:text-[#FAF8F2] flex items-center justify-center transition-all shadow-2xs cursor-pointer select-none"
                    >
                      {digit}
                    </button>
                  ))}

                  {/* Clear Button */}
                  <button
                    type="button"
                    onClick={handleClear}
                    className="h-11 sm:h-14 landscape:h-10 sm:landscape:h-12 rounded-2xl bg-[#E6DFC8]/60 dark:bg-[#0D211B] hover:bg-rose-100 dark:hover:bg-rose-950 hover:text-rose-700 font-black text-[11px] uppercase tracking-wider text-[#647369] dark:text-[#9BB2A6] flex items-center justify-center transition-all cursor-pointer"
                  >
                    Clear
                  </button>

                  {/* Digit 0 */}
                  <button
                    type="button"
                    onClick={() => handleDigitClick('0')}
                    className="h-11 sm:h-14 landscape:h-10 sm:landscape:h-12 rounded-2xl bg-[#F4F0E6] dark:bg-[#18382F] hover:bg-[#E6DFC8] dark:hover:bg-[#234E42] active:bg-[#176B50] active:text-white font-black text-xl sm:text-2xl text-[#1B2420] dark:text-[#FAF8F2] flex items-center justify-center transition-all shadow-2xs cursor-pointer select-none"
                  >
                    0
                  </button>

                  {/* Backspace Button */}
                  <button
                    type="button"
                    onClick={handleBackspace}
                    className="h-11 sm:h-14 landscape:h-10 sm:landscape:h-12 rounded-2xl bg-[#E6DFC8]/60 dark:bg-[#0D211B] hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] text-[#176B50] dark:text-[#C6E56B] flex items-center justify-center transition-all cursor-pointer"
                    aria-label="Backspace"
                  >
                    <Delete className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* STEP 2: OTP MATCHED - SHOW ORDER VERIFICATION CARD & CASH COLLECTION */
            <div className="space-y-4 animate-scale-up">
              <div className="p-4 rounded-3xl bg-[#176B50]/15 dark:bg-[#176B50]/30 border border-[#176B50]/30 flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#176B50] text-white flex items-center justify-center shrink-0 shadow-md">
                  <CheckCircle2 className="w-7 h-7 text-[#C6E56B]" />
                </div>
                <div>
                  <span className="text-[11px] font-black uppercase tracking-wider text-[#176B50] dark:text-[#C6E56B]">
                    OTP Verified Successfully!
                  </span>
                  <h3 className="text-base font-black text-[#1B2420] dark:text-[#FAF8F2]">
                    Order #{verificationResult.order.id}
                  </h3>
                </div>
              </div>

              {/* CRITICAL CASH COLLECTION WARNING */}
              {verificationResult.collect_cash ? (
                <div className="p-4 rounded-3xl bg-amber-500 text-white shadow-md animate-pulse">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-white text-amber-600 flex items-center justify-center shrink-0 shadow-xs">
                      <Banknote className="w-6 h-6" />
                    </div>
                    <div>
                      <span className="text-xs uppercase tracking-wider font-extrabold text-amber-100 block">
                        Action Required: Collect Cash
                      </span>
                      <span className="text-2xl font-black">
                        Collect ₹{verificationResult.cash_amount}
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-amber-100 font-semibold mt-2">
                    Student selected Cash on Pickup. Verify cash in hand before handing over items!
                  </p>
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl bg-[#176B50]/15 dark:bg-[#176B50]/30 border border-[#176B50]/30 flex items-center gap-2.5 text-xs font-bold text-[#176B50] dark:text-[#C6E56B]">
                  <Smartphone className="w-4 h-4 text-[#176B50] dark:text-[#C6E56B] shrink-0" />
                  <span>Payment already settled via UPI QR Code. No cash to collect.</span>
                </div>
              )}

              {/* Order Items to Pack */}
              <div className="p-4 rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] max-h-48 overflow-y-auto">
                <span className="text-xs font-black text-[#647369] dark:text-[#9BB2A6] block mb-2 uppercase tracking-wider">
                  Items to Hand Over:
                </span>
                <div className="divide-y divide-[#E8E2D2] dark:divide-[#244B3F]">
                  {verificationResult.order.items.map((item) => (
                    <div key={item.id} className="py-2 flex items-center justify-between text-xs">
                      <span className="font-bold text-[#1B2420] dark:text-[#FAF8F2]">
                        {item.quantity}x {item.item?.name || 'Item'}
                      </span>
                      <span className="text-[#647369] dark:text-[#9BB2A6] font-semibold">
                        ₹{(item.price_at_time * item.quantity).toFixed(0)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Handover & Complete Button */}
              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={handleClear}
                  className="px-4 py-3 rounded-2xl bg-[#F4F0E6] dark:bg-[#18382F] hover:bg-[#E6DFC8] text-[#1B2420] dark:text-[#FAF8F2] font-black text-xs transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmHandover}
                  disabled={isCompleting}
                  className="flex-1 py-3 px-4 rounded-2xl bg-[#123B32] hover:bg-[#176B50] text-[#FAF8F2] font-black text-sm shadow-md shadow-[#123B32]/25 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                >
                  {isCompleting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-[#C6E56B]" />
                      <span>Updating Order...</span>
                    </>
                  ) : (
                    <>
                      <PackageCheck className="w-5 h-5 text-[#C6E56B]" />
                      <span>Confirm Items Handed Over</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
