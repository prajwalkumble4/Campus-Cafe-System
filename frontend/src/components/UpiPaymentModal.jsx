import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  ShieldCheck,
  CheckCircle2,
  Check,
  Loader2,
  Smartphone,
  ArrowRight,
  Store,
  Lock
} from 'lucide-react';
import { fetchCafesFromFirestore } from '../services/cafeSyncService';

function GooglePayLogo() {
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0" aria-hidden="true">
      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
      <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
    </svg>
  );
}

function PhonePeLogo() {
  return (
    <svg viewBox="0 0 32 32" className="w-7 h-7 shrink-0" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#5F259F" />
      <text x="16" y="21.5" textAnchor="middle" fill="#FFFFFF" fontSize="15" fontWeight="900" fontFamily="sans-serif">
        पे
      </text>
    </svg>
  );
}

function PaytmLogo() {
  return (
    <svg viewBox="0 0 32 32" className="w-7 h-7 shrink-0" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#002970" />
      <rect x="3" y="10" width="26" height="12" rx="4" fill="#00BAF2" />
      <text x="16" y="18.5" textAnchor="middle" fill="#FFFFFF" fontSize="7.2" fontWeight="900" fontFamily="sans-serif">
        Paytm
      </text>
    </svg>
  );
}

function BhimLogo() {
  return (
    <svg viewBox="0 0 32 32" className="w-7 h-7 shrink-0" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#FFFFFF" stroke="#E5E7EB" />
      <polygon points="10,7 22,16 10,25 14,16" fill="#F47920" />
      <polygon points="15,7 25,16 15,25 18.5,16" fill="#008B45" />
    </svg>
  );
}

const PROCESSING_STEPS = [
  'Connecting to simulated UPI gateway...',
  'Authorizing payment amount...',
  'Confirming transaction & generating receipt...',
];

export default function UpiPaymentModal({
  isOpen = true,
  onClose,
  amount,
  totalAmount,
  cafeName = 'Campus Cafe',
  paymentLabel,
  onPaymentSuccess,
  onSuccess,
  isProcessing: externalProcessing,
}) {
  const [selectedApp, setSelectedApp] = useState('GPAY');
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [processingStepIdx, setProcessingStepIdx] = useState(0);
  const [progressPct, setProgressPct] = useState(0);
  const [isPaymentVerified, setIsPaymentVerified] = useState(false);
  const [txnId, setTxnId] = useState('');
  const [isSubmittingOtp, setIsSubmittingOtp] = useState(false);
  const [upiId, setUpiId] = useState('');
  const [errorMsg, setErrorMsg] = useState(null);

  const hasCompletedRef = useRef(false);
  const timersRef = useRef([]);

  const rawAmount = Number(amount ?? totalAmount ?? 0);
  const finalAmount = Number.isFinite(rawAmount) && rawAmount > 0 ? Number(rawAmount.toFixed(2)) : 0;
  const formattedAmount = finalAmount.toFixed(2);
  const handleSuccess = onPaymentSuccess || onSuccess;
  const activeCafeName = (cafeName || 'Campus Cafe').replace(/^"|"$/g, '').trim();

  const clearAllTimers = () => {
    timersRef.current.forEach((id) => {
      clearTimeout(id);
      clearInterval(id);
    });
    timersRef.current = [];
  };

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    hasCompletedRef.current = false;

    const loadLatestUpi = async () => {
      try {
        const cafes = await fetchCafesFromFirestore(false);
        const match = Array.isArray(cafes)
          ? cafes.find((c) => c?.name && c.name.trim().toLowerCase() === activeCafeName.toLowerCase())
          : null;
        if (!cancelled && match?.upiId && match.upiId.trim()) {
          const freshUpi = match.upiId.trim();
          setUpiId(freshUpi);
          try {
            localStorage.setItem(`campus_cafe_upi_${activeCafeName}`, freshUpi);
          } catch { }
          return;
        }
      } catch { }

      if (!cancelled) {
        const storedUpi = localStorage.getItem(`campus_cafe_upi_${activeCafeName}`);
        if (storedUpi && storedUpi.trim()) {
          setUpiId(storedUpi.trim());
        } else {
          const fallbackVpa = `${activeCafeName.toLowerCase().replace(/[^a-z0-9]/g, '')}@campuspay`;
          setUpiId(fallbackVpa);
        }
      }
    };

    loadLatestUpi();
    setSelectedApp('GPAY');
    setIsProcessingPayment(false);
    setProcessingStepIdx(0);
    setProgressPct(0);
    setIsPaymentVerified(false);
    setIsSubmittingOtp(false);
    setTxnId('');
    setErrorMsg(null);

    return () => {
      cancelled = true;
      clearAllTimers();
    };
  }, [activeCafeName, isOpen]);

  const triggerOrderCompletion = (refId) => {
    if (hasCompletedRef.current) return;
    hasCompletedRef.current = true;
    setIsSubmittingOtp(true);
    const t = setTimeout(() => {
      setIsSubmittingOtp(false);
      if (handleSuccess) handleSuccess({ utr: refId });
    }, 350);
    timersRef.current.push(t);
  };

  const handleStartSimulatedPayment = () => {
    if (isProcessingPayment || isPaymentVerified || externalProcessing) return;
    if (finalAmount <= 0) {
      setErrorMsg('Invalid payment amount (₹0.00). Please return to your cart and verify items.');
      return;
    }

    setErrorMsg(null);
    setIsProcessingPayment(true);
    setProcessingStepIdx(0);
    setProgressPct(10);

    const startTime = Date.now();
    const durationMs = 3000;

    const progressTimer = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const pct = Math.min(98, Math.round((elapsed / durationMs) * 100));
      setProgressPct(pct);
    }, 60);

    const step1Timer = setTimeout(() => setProcessingStepIdx(1), 1000);
    const step2Timer = setTimeout(() => setProcessingStepIdx(2), 2000);

    const completeTimer = setTimeout(() => {
      clearInterval(progressTimer);
      setProgressPct(100);
      const generatedRef = `SIMUPI${String(Date.now()).slice(-8)}`;
      setTxnId(generatedRef);
      setIsProcessingPayment(false);
      setIsPaymentVerified(true);

      // Automatically proceed to place order & show OTP after displaying the still green tick icon
      const autoContinueTimer = setTimeout(() => {
        triggerOrderCompletion(generatedRef);
      }, 1500);
      timersRef.current.push(autoContinueTimer);
    }, durationMs);

    timersRef.current.push(progressTimer, step1Timer, step2Timer, completeTimer);
  };

  useEffect(() => {
    if (isOpen === false) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (!isProcessingPayment && !isSubmittingOtp && !externalProcessing) {
          e.preventDefault();
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isProcessingPayment, isSubmittingOtp, externalProcessing, onClose]);

  if (isOpen === false) return null;

  const paymentModes = [
    { key: 'GPAY', label: 'Google Pay', sub: 'Simulated UPI', Logo: GooglePayLogo },
    { key: 'PHONEPE', label: 'PhonePe', sub: 'Simulated UPI', Logo: PhonePeLogo },
    { key: 'PAYTM', label: 'Paytm', sub: 'Simulated UPI', Logo: PaytmLogo },
    { key: 'BHIM', label: 'BHIM UPI', sub: 'Simulated UPI', Logo: BhimLogo },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs animate-backdrop-in overflow-y-auto pt-safe pb-safe">
      <div className="relative w-full max-w-md bg-white dark:bg-[#122B24] rounded-3xl shadow-2xl overflow-hidden border border-[#E8E2D2] dark:border-[#244B3F] transition-colors my-auto max-h-[94dvh] flex flex-col animate-modal-in">
        {/* Header */}
        <div className="bg-[#123B32] px-5 py-4 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-white/15 flex items-center justify-center backdrop-blur-xs">
              <Smartphone className="w-5 h-5 text-[#C6E56B]" />
            </div>
            <div>
              <h2 className="font-black text-sm sm:text-base leading-tight">Campus UPI Payment</h2>
              <div className="flex items-center gap-1 text-[11px] text-[#C6E56B] font-bold">
                <Store className="w-3 h-3" />
                <span className="truncate max-w-[210px]">{activeCafeName}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close UPI payment dialog"
            disabled={isProcessingPayment || isSubmittingOtp || externalProcessing}
            className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Amount Banner */}
        <div className="bg-[#FAF8F2] dark:bg-[#0D211B] border-b border-[#E8E2D2] dark:border-[#244B3F] px-5 py-3 text-center shrink-0">
          <span className="text-[10px] font-black text-[#647369] dark:text-[#9BB2A6] uppercase tracking-wider">
            {paymentLabel || `Total Payable to ${activeCafeName}`}
          </span>
          <div className="text-3xl font-black text-[#1B2420] dark:text-[#FAF8F2] mt-0.5 tabular-nums">
            ₹{formattedAmount}
          </div>
          <div className="inline-flex items-center gap-1 text-[10.5px] font-black text-[#176B50] dark:text-[#C6E56B] bg-[#176B50]/12 dark:bg-[#176B50]/30 px-3 py-0.5 rounded-full mt-1 border border-[#176B50]/25">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Demo Payment Mode • Instant Pickup OTP</span>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-5 space-y-3.5 flex-1 min-h-0 overflow-y-auto">
          {isProcessingPayment ? (
            /* 3-Second Realistic Amount Processing Animation */
            <div className="py-6 px-4 rounded-3xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] text-center space-y-4">
              <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border-4 border-[#176B50]/20 dark:border-[#C6E56B]/20" />
                <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-[#176B50] dark:border-t-[#C6E56B] animate-spin" />
                <span className="text-sm font-black text-[#176B50] dark:text-[#C6E56B] tabular-nums">
                  {progressPct}%
                </span>
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-black text-[#1B2420] dark:text-[#FAF8F2]">
                  Processing ₹{formattedAmount}
                </h3>
                <p className="text-xs font-semibold text-[#647369] dark:text-[#9BB2A6]">
                  {PROCESSING_STEPS[processingStepIdx]}
                </p>
              </div>

              <div className="w-full max-w-xs mx-auto h-2 rounded-full bg-[#E8E2D2] dark:bg-[#18382F] overflow-hidden">
                <div
                  className="h-full rounded-full bg-linear-to-r from-[#123B32] via-[#176B50] to-[#10B981] transition-all duration-100"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <p className="text-[10.5px] font-bold text-[#647369] dark:text-[#9BB2A6] flex items-center justify-center gap-1">
                <Lock className="w-3 h-3" />
                <span>Please do not close or refresh this window</span>
              </p>
            </div>
          ) : isPaymentVerified ? (
            /* STILL GREEN TICK ICON DISPLAYED AFTER PAYMENT */
            <div className="flex flex-col items-center justify-center p-6 rounded-3xl bg-emerald-50/90 dark:bg-[#07241B] border-2 border-emerald-500 text-center shadow-lg">
              {/* STILL GREEN TICK MARK (STATIC, NON-ANIMATED) */}
              <div className="w-20 h-20 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25 mb-3.5">
                <Check className="w-12 h-12 stroke-[3.5]" />
              </div>

              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-600 text-white text-[10.5px] font-black uppercase tracking-wider mb-2">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Payment Successful</span>
              </span>

              <h3 className="text-xl font-black text-emerald-950 dark:text-emerald-100 tabular-nums">
                ₹{formattedAmount} Paid
              </h3>
              <p className="text-xs text-emerald-800 dark:text-emerald-300 font-bold mt-1">
                Confirmed for {activeCafeName}. Generating your order &amp; Pickup OTP...
              </p>

              <div className="mt-3.5 p-2.5 rounded-xl bg-white/95 dark:bg-[#0D2E24] border border-emerald-200 dark:border-emerald-800 text-[11px] font-mono font-bold text-emerald-900 dark:text-emerald-200 w-full">
                <span>Ref ID: </span>
                <span className="text-[#176B50] dark:text-[#C6E56B]">{txnId}</span>
              </div>
            </div>
          ) : (
            <>
              <div className="p-3 rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-[#647369] dark:text-[#9BB2A6] block">
                  Payee UPI ID (Simulated Gateway)
                </span>
                <span className="text-xs font-mono font-black text-[#123B32] dark:text-[#C6E56B] truncate block">
                  {upiId || 'campuspay@local'}
                </span>
                <p className="text-[10px] text-[#647369] dark:text-[#9BB2A6] leading-snug pt-0.5">
                  No real bank debit occurs. Select any payment mode below and click Pay to simulate an instant UPI transfer.
                </p>
              </div>

              <div className="space-y-2">
                <label className="block text-[11px] font-black uppercase tracking-wider text-[#1B2420] dark:text-[#FAF8F2]">
                  Choose Payment Mode
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {paymentModes.map(({ key, label, sub, Logo }) => {
                    const isSelected = selectedApp === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSelectedApp(key)}
                        className={`p-3 rounded-2xl border flex items-center gap-2.5 text-left transition-all cursor-pointer active:scale-95 shadow-2xs ${isSelected
                          ? 'border-[#176B50] dark:border-[#C6E56B] bg-[#ECFDF5] dark:bg-[#18382F] ring-2 ring-[#176B50]/20'
                          : 'border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#0D211B] hover:border-[#176B50]/50'
                          }`}
                      >
                        <div className="w-8 h-8 rounded-xl bg-white dark:bg-[#122B24] flex items-center justify-center shrink-0 border border-[#E8E2D2] dark:border-[#244B3F]">
                          <Logo />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2] truncate">
                            {label}
                          </div>
                          <div className="text-[10px] text-[#647369] dark:text-[#9BB2A6]">
                            {sub}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {errorMsg && (
                <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                  {errorMsg}
                </p>
              )}
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 border-t border-[#E8E2D2] dark:border-[#244B3F] bg-[#FAF8F2]/60 dark:bg-[#0D211B]/80 shrink-0">
          {isPaymentVerified ? (
            <button
              type="button"
              onClick={() => triggerOrderCompletion(txnId)}
              disabled={isSubmittingOtp || externalProcessing}
              className="w-full py-3.5 rounded-2xl font-black text-sm shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer bg-[#123B32] hover:bg-[#176B50] text-[#FAF8F2] ring-2 ring-[#C6E56B] disabled:opacity-70"
            >
              {isSubmittingOtp || externalProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#C6E56B]" />
                  <span>Generating Pickup OTP &amp; Receipt...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 text-[#C6E56B]" />
                  <span>View Pickup OTP &amp; Invoice</span>
                  <ArrowRight className="w-4 h-4 text-[#C6E56B]" />
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStartSimulatedPayment}
              disabled={isProcessingPayment || externalProcessing || finalAmount <= 0}
              className="w-full py-3.5 rounded-2xl premium-btn-primary cta-sheen font-black text-sm shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isProcessingPayment ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span>Processing ₹{formattedAmount}...</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4 text-white" />
                  <span>Pay ₹{formattedAmount} Securely</span>
                  <ArrowRight className="w-4 h-4 text-white" />
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
