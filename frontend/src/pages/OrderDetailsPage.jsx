import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Clock,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  ArrowLeft,
  RefreshCw,
  ChefHat,
  PackageCheck,
  Award,
  FileText,
  MapPin,
  Sparkles,
  Banknote,
  Smartphone
} from 'lucide-react';
import { ordersApi } from '../api/orders';
import { subscribeToOrders } from '../services/cafeSyncService';
import StatusBadge from '../components/StatusBadge';
import InvoiceModal from '../components/InvoiceModal';
import { getBulkOtpState, getBulkOtpUnlockDateLabel } from '../utils/cafeTiming';

export default function OrderDetailsPage() {
  const navigate = useNavigate();
  const { orderId } = useParams();
  const [order, setOrder] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);

  const handleBack = () => {
    if (window.history.state && window.history.state.idx > 0) {
      navigate(-1);
    } else {
      navigate('/menu');
    }
  };

  const orderStatusRef = useRef(order?.status);
  useEffect(() => {
    orderStatusRef.current = order?.status;
  }, [order?.status]);

  const fetchOrder = async (showLoading = true) => {
    if (showLoading) setIsLoading(true);
    try {
      const data = await ordersApi.getOrderById(orderId);
      setOrder(data);
    } catch (err) {
      console.error('Failed to fetch order token:', err);
      setError('Unable to load order pickup details.');
    } finally {
      if (showLoading) setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchOrder(true);

    // Real-time Firestore listener for instant status/OTP updates without manual refresh
    const unsubOrders = subscribeToOrders((allOrders) => {
      const liveMatch = Array.isArray(allOrders)
        ? allOrders.find((o) => String(o.id) === String(orderId))
        : null;
      if (liveMatch) {
        setOrder(liveMatch);
        setIsLoading(false);
      }
    });

    return () => {
      if (typeof unsubOrders === 'function') unsubOrders();
    };
  }, [orderId]);

  const handleCopyOtp = () => {
    if (!order?.otp) return;
    try {
      navigator.clipboard.writeText(String(order.otp));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      console.warn('Clipboard write failed:', e);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#FAF8F2] dark:bg-[#091A16] campus-vector-bg flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-[#176B50] border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-xs font-black uppercase tracking-wider text-[#176B50] dark:text-[#C6E56B]">
            Loading your Pickup Token...
          </p>
        </div>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="min-h-screen bg-[#FAF8F2] dark:bg-[#091A16] campus-vector-bg flex items-center justify-center p-4">
        <div className="bg-white/95 dark:bg-[#122B24]/95 border border-[#E8E2D2] dark:border-[#244B3F] p-8 rounded-3xl max-w-md w-full text-center shadow-xl shadow-black/5">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto mb-3" />
          <h2 className="text-lg font-black text-[#1B2420] dark:text-[#FAF8F2]">Order Token Not Found</h2>
          <p className="text-xs text-[#647369] dark:text-[#9BB2A6] mt-1 font-medium">{error || 'This order could not be located.'}</p>
          <Link
            to="/menu"
            className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 bg-[#123B32] hover:bg-[#176B50] text-[#FAF8F2] rounded-2xl text-xs font-black shadow-md shadow-[#123B32]/20 transition-all cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Menu</span>
          </Link>
        </div>
      </div>
    );
  }

  const isPreparing = order.status === 'PREPARING';
  const isReady = order.status === 'READY_FOR_PICKUP';
  const isCompleted = order.status === 'COMPLETED';
  const isBulk = Boolean(order.order_type === 'BULK_EVENT' || order.is_bulk);

  return (
    <div className="min-h-dvh bg-[#FAF8F2] dark:bg-[#091A16] campus-vector-bg text-[#1B2420] dark:text-[#FAF8F2] pt-safe pb-safe py-6 px-4 sm:px-6 lg:px-8 pb-24 sm:pb-8 transition-colors">
      <div className="max-w-xl mx-auto space-y-5">
        {/* Top Back / Status Bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleBack}
              aria-label="Back to previous page"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#176B50] dark:text-[#C6E56B] hover:text-[#123B32] dark:hover:text-white bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] px-3.5 py-1.5 rounded-2xl shadow-2xs hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] transition-all cursor-pointer min-h-[38px] active:scale-95"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>

            <Link
              to="/my-orders"
              aria-label="View All Orders"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#176B50] dark:text-[#C6E56B] hover:text-[#123B32] dark:hover:text-white bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] px-3.5 py-1.5 rounded-2xl shadow-2xs hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] transition-all cursor-pointer min-h-[38px]"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>My Orders</span>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-[#647369] dark:text-[#9BB2A6]">Order #{order.id}</span>
            <button
              onClick={() => fetchOrder(false)}
              aria-label="Refresh order status"
              className="p-2 text-[#647369] hover:text-[#176B50] dark:hover:text-[#C6E56B] rounded-xl hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer touch-target flex items-center justify-center"
              title="Refresh status"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Live Notification Alert when Ready (Personal Orders Only) */}
        {!isBulk && isReady && (
          <div className="p-4 rounded-3xl bg-[#176B50] text-[#FAF8F2] shadow-lg shadow-[#176B50]/30 flex items-center gap-3.5 animate-bounce-subtle border border-[#C6E56B]/30">
            <div className="w-12 h-12 rounded-2xl bg-[#C6E56B] text-[#123B32] flex items-center justify-center shrink-0 shadow-md font-black">
              <Sparkles className="w-7 h-7" />
            </div>
            <div>
              <h3 className="font-black text-sm uppercase tracking-wide text-[#C6E56B]">
                Hot & Ready for Pickup!
              </h3>
              <p className="text-xs font-bold text-white mt-0.5">
                Head to the express pickup counter now and show your 4-digit OTP.
              </p>
            </div>
          </div>
        )}

        {/* HERO CARD: MASSIVE 4-DIGIT OTP DISPLAY */}
        <div className="bg-white/95 dark:bg-[#122B24]/95 rounded-3xl p-6 sm:p-8 border border-[#E8E2D2] dark:border-[#244B3F] shadow-xl shadow-black/5 text-center relative overflow-hidden backdrop-blur-md">
          {/* Priority Tier Indicator for Faculty & Staff */}
          {(order.user?.userType?.includes('Faculty') || order.user?.userType?.includes('Staff') || order.user?.isPriorityStaff) && (
            <div className="mb-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-black uppercase shadow-2xs">
              <Award className="w-4 h-4 text-amber-600 shrink-0" />
              <span>⚡ Express Counter Priority: Faculty & Staff Tier</span>
            </div>
          )}

          {/* Top Pill */}
          <div className="flex flex-wrap items-center justify-center gap-2 mb-4">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#176B50]/12 dark:bg-[#176B50]/30 border border-[#176B50]/25 text-[#176B50] dark:text-[#C6E56B] text-xs font-black">
              <ChefHat className="w-3.5 h-3.5" />
              <span>Campus Cafe Pickup Token</span>
            </div>
            {(order.user?.studentClass || order.user?.userType) && (
              <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-[#F4F0E6] dark:bg-[#18382F] text-[#1B2420] dark:text-[#FAF8F2] border border-[#E8E2D2] dark:border-[#244B3F]">
                🎓 {order.user?.studentClass || order.user?.userType}
              </span>
            )}
          </div>

          <h2 className="text-xs uppercase tracking-widest text-[#647369] dark:text-[#9BB2A6] font-black">
            Your Instant Pickup Code
          </h2>

          {/* MASSIVE OTP (Bulk OTP & Bill unlock strictly after 70% final payment + valid delivery window) */}
          {isBulk && !(order.payment_status === 'FULLY_PAID' || (order.advance_paid !== undefined && Number(order.balance_due ?? 1) <= 0)) ? (
            <div className="my-5 p-4 rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-amber-300 dark:border-amber-700/60 space-y-1.5 max-w-sm mx-auto">
              <div className="text-xs font-black text-amber-800 dark:text-amber-300 uppercase tracking-wider">
                🔒 Bulk Pickup OTP &amp; Official Bill Locked
              </div>
              <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6] font-medium">
                {order.payment_status === 'CASH_BALANCE_PENDING'
                  ? `Please visit ${order.cafe || 'the cafe'} counter physically to pay the remaining 70% Cash. Once the Cafe Owner marks Cash Verified, your OTP and Official Bill will unlock automatically.`
                  : 'Pay the remaining 70% balance via UPI (under Bulk Event → My Bulk Orders) or pay Cash at the cafe counter to unlock your 4-digit OTP and Official Bill.'}
              </p>
            </div>
          ) : isBulk && getBulkOtpState(order.bulk_event_date) !== 'UNLOCKED' ? (
            <div className="my-5 p-4 rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-amber-300 dark:border-amber-700/60 space-y-1.5 max-w-sm mx-auto">
              {getBulkOtpState(order.bulk_event_date) === 'EXPIRED' ? (
                <>
                  <div className="text-xs font-black text-rose-700 dark:text-rose-300 uppercase tracking-wider">
                    ⏱️ Bulk Pickup OTP Expired
                  </div>
                  <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6] font-medium">
                    This bulk order&apos;s OTP was valid until the end of {order.bulk_event_date} and has expired.
                  </p>
                </>
              ) : (
                <>
                  <div className="text-xs font-black text-amber-800 dark:text-amber-300 uppercase tracking-wider">
                    🔒 Bulk Pickup OTP Unlocks {getBulkOtpUnlockDateLabel(order.bulk_event_date)}
                  </div>
                  <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6] font-medium">
                    Your 4-digit handover OTP will be generated 1 day before {order.bulk_event_date} and remain valid until the end of {order.bulk_event_date}.
                  </p>
                </>
              )}
            </div>
          ) : (!isBulk && (order.otp_disabled || (order.status === 'CANCELLED' && order.auto_cancelled_cash_1h))) ? (
            <div className="my-5 p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/35 border border-rose-300 dark:border-rose-700/60 space-y-1.5 max-w-sm mx-auto">
              <div className="text-xs font-black text-rose-700 dark:text-rose-300 uppercase tracking-wider">
                ⏱️ OTP Disabled (Expired after 1 hr)
              </div>
              <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6] font-medium">
                {order.cancellation_reason || 'This Cash order was automatically cancelled because it was not collected within 1 hour.'}
              </p>
            </div>
          ) : (
            <>
              <div className="my-5 flex items-center justify-center gap-2 sm:gap-3">
                {String(order?.otp || '1234')
                  .replace(/\D/g, '')
                  .padStart(4, '0')
                  .slice(-4)
                  .split('')
                  .map((char, index) => (
                    <div
                      key={index}
                      className="w-13 h-18 sm:w-16 sm:h-24 rounded-2xl bg-[#0B2620] text-[#C6E56B] flex items-center justify-center text-3xl sm:text-5xl font-black font-mono shadow-lg shadow-black/20 border-b-4 border-[#176B50] select-all tracking-wider"
                    >
                      {char}
                    </div>
                  ))}
              </div>

              <div className="flex items-center justify-center gap-2">
                <button
                  onClick={handleCopyOtp}
                  aria-label="Copy pickup OTP code"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-xs font-black text-[#176B50] dark:text-[#C6E56B] hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] transition-colors cursor-pointer min-h-[40px]"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Copied OTP' : 'Copy Code'}</span>
                </button>
              </div>
            </>
          )}

          <div className="mt-2 text-center space-y-0.5">
            <p className="text-xs font-black text-[#1B2420] dark:text-[#FAF8F2]">
              {order.cafe || 'Campus Cafe'}
            </p>
            <div className="flex items-center justify-center gap-1 text-[11px] font-bold text-[#176B50] dark:text-[#C6E56B]">
              <MapPin className="w-3 h-3 shrink-0" />
              <span>{order.cafe_address || 'Centenary Block, Ground Floor, St. Agnes College (Autonomous), Mangaluru'}</span>
            </div>
            <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6] pt-1 font-medium max-w-xs mx-auto">
              Show this 4-digit code to the counter staff when collecting your order.
            </p>
          </div>

          {/* Auto Refresh Indicator */}
          <div className="mt-5 pt-4 border-t border-[#E8E2D2] dark:border-[#244B3F] flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#647369] dark:text-[#9BB2A6]">
            <span className="w-2 h-2 rounded-full bg-[#176B50] dark:bg-[#C6E56B] animate-pulse"></span>
            <span>Live status auto-refreshing every 5 seconds</span>
          </div>
        </div>

        {/* ORDER PROGRESS STEPPER (Personal) OR BULK BOOKING SUMMARY */}
        {isBulk ? (
          <div className="bg-white/95 dark:bg-[#122B24]/95 rounded-3xl p-5 border border-[#E8E2D2] dark:border-[#244B3F] shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#647369] dark:text-[#9BB2A6]">
                Bulk Event Booking Status
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                {order.status === 'CANCELLED'
                  ? 'CANCELLED'
                  : isCompleted
                  ? 'COMPLETED'
                  : `BOOKED • ${order.bulk_event_date || 'Scheduled'}`}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F]">
                <span className="text-[10px] font-bold text-[#647369] dark:text-[#9BB2A6] block">Total Bill</span>
                <span className="font-mono font-black text-[#1B2420] dark:text-[#FAF8F2] tabular-nums">
                  ₹{Number(order.total_amount || 0).toFixed(2)}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/60">
                <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 block">30% Paid (UPI)</span>
                <span className="font-mono font-black text-emerald-800 dark:text-emerald-300 tabular-nums">
                  ₹{Number(order.advance_paid ?? Number(order.total_amount || 0) * 0.3).toFixed(2)}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60">
                <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300 block">70% Balance</span>
                <span className="font-mono font-black text-amber-800 dark:text-amber-300 tabular-nums">
                  {order.payment_status === 'FULLY_PAID' || Number(order.balance_due ?? 0) <= 0
                    ? '₹0.00 (Paid)'
                    : `₹${Number(order.balance_due ?? Number(order.total_amount || 0) * 0.7).toFixed(2)}`}
                </span>
              </div>
            </div>
          </div>
        ) : (
        <div className="bg-white/95 dark:bg-[#122B24]/95 rounded-3xl p-6 border border-[#E8E2D2] dark:border-[#244B3F] shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#647369] dark:text-[#9BB2A6]">
              Kitchen Preparation Status
            </h3>
            <StatusBadge status={order.status} size="sm" />
          </div>

          {/* Stepper Steps */}
          <div className="grid grid-cols-3 gap-2 text-center pt-2">
            {/* Step 1: In Kitchen */}
            <div className="flex flex-col items-center">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center text-xs font-black transition-all ${isPreparing
                  ? 'bg-amber-500 text-white ring-4 ring-amber-100 dark:ring-amber-950 scale-105 shadow-sm'
                  : isReady || isCompleted
                    ? 'bg-[#176B50] text-[#FAF8F2]'
                    : 'bg-[#F4F0E6] dark:bg-[#18382F] text-[#647369]'
                  }`}
              >
                {isReady || isCompleted ? <CheckCircle2 className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
              </div>
              <span className={`text-[11px] font-bold mt-2 ${isPreparing ? 'text-amber-700 dark:text-amber-400' : 'text-[#1B2420] dark:text-[#FAF8F2]'}`}>
                1. Cooking
              </span>
              <span className="text-[10px] text-[#647369] dark:text-[#9BB2A6] leading-tight">In Kitchen</span>
            </div>

            {/* Step 2: Ready */}
            <div className="flex flex-col items-center">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center text-xs font-black transition-all ${isReady
                  ? 'bg-[#C6E56B] text-[#123B32] ring-4 ring-[#C6E56B]/30 scale-105 shadow-sm animate-pulse'
                  : isCompleted
                    ? 'bg-[#176B50] text-[#FAF8F2]'
                    : 'bg-[#F4F0E6] dark:bg-[#18382F] text-[#647369]'
                  }`}
              >
                {isCompleted ? <CheckCircle2 className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
              </div>
              <span className={`text-[11px] font-bold mt-2 ${isReady ? 'text-[#176B50] dark:text-[#C6E56B]' : 'text-[#1B2420] dark:text-[#FAF8F2]'}`}>
                2. Ready
              </span>
              <span className="text-[10px] text-[#647369] dark:text-[#9BB2A6] leading-tight">At Counter</span>
            </div>

            {/* Step 3: Picked Up */}
            <div className="flex flex-col items-center">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center text-xs font-black transition-all ${isCompleted
                  ? 'bg-[#123B32] text-white ring-4 ring-[#176B50]/20'
                  : 'bg-[#F4F0E6] dark:bg-[#18382F] text-[#647369]'
                  }`}
              >
                <PackageCheck className="w-5 h-5" />
              </div>
              <span className={`text-[11px] font-bold mt-2 ${isCompleted ? 'text-[#123B32] dark:text-[#C6E56B]' : 'text-[#647369]'}`}>
                3. Picked Up
              </span>
              <span className="text-[10px] text-[#647369] dark:text-[#9BB2A6] leading-tight">Handed over</span>
            </div>
          </div>
        </div>
        )}

        {/* PAYMENT SUMMARY & CASH ALERT */}
        <div className="bg-white/95 dark:bg-[#122B24]/95 rounded-3xl p-6 border border-[#E8E2D2] dark:border-[#244B3F] shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#647369] dark:text-[#9BB2A6]">
              Payment & Order Items
            </h3>
            <div className="flex items-center gap-1.5">
              {order.payment_method === 'CASH' ? (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300">
                  <Banknote className="w-3.5 h-3.5" />
                  <span>Cash on Pickup</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black bg-[#176B50]/15 dark:bg-[#176B50]/30 text-[#176B50] dark:text-[#C6E56B]">
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Paid via UPI</span>
                </span>
              )}
            </div>
          </div>

          {/* Cash Payment Notice for Student */}
          {order.payment_method === 'CASH' && !isCompleted && (
            <div className="p-2 sm:p-2.5 rounded-xl bg-amber-500/10 dark:bg-amber-950/40 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-semibold flex items-center gap-2">
              <Banknote className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                Please keep <strong>₹{Number(order.total_amount || 0).toFixed(0)} exact cash</strong> ready at the counter with your OTP.
              </span>
            </div>
          )}

          {/* Items Breakdown */}
          <div className="divide-y divide-[#F1EDE2] dark:divide-[#1E4338]">
            {(order.items || []).map((orderItem, idx) => {
              const price = Number(orderItem.price_at_time ?? orderItem.price ?? orderItem.item?.price ?? 0);
              const qty = Number(orderItem.quantity ?? 1);
              return (
                <div key={orderItem.id || idx} className="py-2.5 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-[#F4F0E6] dark:bg-[#18382F] font-black text-[#176B50] dark:text-[#C6E56B] flex items-center justify-center text-[11px]">
                      {qty}x
                    </span>
                    <div>
                      <div className="font-bold text-[#1B2420] dark:text-[#FAF8F2]">{orderItem.item?.name || orderItem.name || 'Cafe Item'}</div>
                      <div className="text-[11px] text-[#647369] dark:text-[#9BB2A6]">
                        ₹{price.toFixed(0)} each
                      </div>
                    </div>
                  </div>
                  <span className="font-bold text-[#1B2420] dark:text-[#FAF8F2]">
                    ₹{(price * qty).toFixed(0)}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Total */}
          <div className="pt-3 border-t border-[#E8E2D2] dark:border-[#244B3F] flex items-baseline justify-between">
            <div>
              <span className="text-sm font-bold text-[#647369] dark:text-[#9BB2A6]">Total Billed</span>
              <p className="text-[10px] text-[#176B50] dark:text-[#C6E56B] font-bold">Inclusive of 5% GST (CGST 2.5% + SGST 2.5%)</p>
            </div>
            <span className="text-2xl font-black text-[#176B50] dark:text-[#C6E56B]">₹{Number(order.total_amount || 0).toFixed(2)}</span>
          </div>

          {/* GST-Compliant Commercial Invoice / Bill of Supply Trigger */}
          <div className="pt-3 border-t border-[#E8E2D2] dark:border-[#244B3F]">
            <button
              type="button"
              onClick={() => setShowInvoiceModal(true)}
              className="w-full py-3 px-4 rounded-2xl bg-[#176B50] hover:bg-[#123B32] text-[#FAF8F2] text-xs font-black shadow-md shadow-[#176B50]/20 flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95"
            >
              <FileText className="w-4 h-4 text-[#C6E56B]" />
              <span>{isBulk ? 'View & Download Event GST Invoice (A4 Bill)' : 'View & Print Official GST Bill'}</span>
            </button>
            <p className="text-[10.5px] text-center text-[#647369] dark:text-[#9BB2A6] mt-1.5 font-medium">
              Official institutional tax invoice for college management submission & reimbursement
            </p>
          </div>
        </div>

        {/* Bottom Navigation */}
        <div className="text-center pt-2">
          <Link
            to="/my-orders"
            className="text-xs font-bold text-[#176B50] dark:text-[#C6E56B] hover:underline cursor-pointer"
          >
            View all my orders history →
          </Link>
        </div>
      </div>

      {/* GST Commercial Invoice Modal */}
      <InvoiceModal
        order={order}
        isOpen={showInvoiceModal}
        onClose={() => setShowInvoiceModal(false)}
      />
    </div>
  );
}
