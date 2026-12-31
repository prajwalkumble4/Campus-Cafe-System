import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShoppingBag,
  X,
  Trash2,
  Plus,
  Minus,
  ArrowRight,
  Banknote,
  Smartphone,
  ShieldCheck,
  AlertCircle,
  Loader2,
  Clock,
  MapPin,
  Package,
  ChevronDown,
  FileText
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { ordersApi } from '../api/orders';
import { subscribeToOrders } from '../services/cafeSyncService';
import UpiPaymentModal from './UpiPaymentModal';
import InvoiceModal from './InvoiceModal';
import { MIN_ORDER_AMOUNT, getCafeTimingStatus, getBulkOtpState, getBulkOtpUnlockDateLabel } from '../utils/cafeTiming';
import { getCampusGeofenceStatus, validateActiveCollegeEnrollment } from '../utils/campusValidation';
import { setCriticalOperation } from '../services/pwaUpdateService';

export default function CartDrawer() {
  const {
    cartItems,
    isCartOpen,
    setIsCartOpen,
    removeFromCart,
    updateQuantity,
    clearCart,
    cartSubtotal,
    _cartTax,
    cartTotal,
    totalItemsCount,
  } = useCart();

  const { user } = useAuth();
  const navigate = useNavigate();

  const [paymentMethod, setPaymentMethod] = useState('UPI'); // Default UPI as requested
  const [cartSection, setCartSection] = useState('PERSONAL'); // 'PERSONAL' | 'BULK'
  const [bulkOrders, setBulkOrders] = useState([]);
  const [expandedBulkId, setExpandedBulkId] = useState(null);
  const [selectedBulkInvoice, setSelectedBulkInvoice] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [showUpiModal, setShowUpiModal] = useState(false);
  const [_timingTick, setTimingTick] = useState(0);

  // Campus Geofence State
  const [geofenceStatus, setGeofenceStatus] = useState({
    isInside: true,
    distance: 35,
    message: 'Verified Inside St. Agnes College Grounds (GPS Active)',
  });

  useEffect(() => {
    if (isCartOpen) {
      getCampusGeofenceStatus().then(setGeofenceStatus);
    }
  }, [isCartOpen]);

  // Load & subscribe to user's Bulk Orders when CartDrawer is open
  useEffect(() => {
    if (!isCartOpen || !user) {
      if (!user) setBulkOrders([]);
      return;
    }

    const filterUserBulk = (list) => {
      if (!Array.isArray(list)) return [];
      const uEmail = (user.email || '').trim().toLowerCase();
      const uUsername = (user.username || '').trim().toLowerCase();
      return list
        .filter((o) => {
          if (!o || (!o.is_bulk && o.order_type !== 'BULK_EVENT')) return false;
          const matchId = user.id && o.user_id && String(o.user_id) === String(user.id);
          const matchUid = user.uid && o.user_id && String(o.user_id) === String(user.uid);
          const matchEmail = uEmail && (o.user?.email || '').trim().toLowerCase() === uEmail;
          const matchUsername = uUsername && (o.user?.username || '').trim().toLowerCase() === uUsername;
          return matchId || matchUid || matchEmail || matchUsername;
        })
        .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
    };

    ordersApi.getMyOrders(user).then((res) => setBulkOrders(filterUserBulk(res))).catch(() => {});
    const unsub = subscribeToOrders((live) => {
      setBulkOrders(filterUserBulk(live));
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [isCartOpen, user]);

  const currentCartRestaurant =
    cartItems[0]?.restaurant ||
    localStorage.getItem('campus_cafe_cart_restaurant') ||
    localStorage.getItem('campus_cafe_selected_cafe') ||
    'Campus Cafe';

  const cafeTiming = getCafeTimingStatus(currentCartRestaurant);
  const minOrderDeficit = Math.max(0, MIN_ORDER_AMOUNT - (cartSubtotal || 0));
  const isMinOrderMet = minOrderDeficit <= 0;
  const isCafeOpen = cafeTiming.isOpen;

  const handleToggleGeofenceTest = () => {
    const nextMode = geofenceStatus.isInside ? 'OUTSIDE_SIMULATED' : 'INSIDE_SIMULATED';
    localStorage.setItem('campus_geofence_mode', nextMode);
    getCampusGeofenceStatus().then(setGeofenceStatus);
  };

  const handleToggleForceOpen = () => {
    const nextStatus = cafeTiming.manualStatus === 'FORCE_OPEN' ? null : 'FORCE_OPEN';
    const now = new Date();
    const todayYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    localStorage.setItem(
      `campus_cafe_timing_${currentCartRestaurant}`,
      JSON.stringify({
        openTime: cafeTiming.openTime,
        closeTime: cafeTiming.closeTime,
        providesBreakfast: cafeTiming.providesBreakfast,
        manualStatus: nextStatus,
        manualUpdatedDate: nextStatus ? todayYmd : null,
      })
    );
    setTimingTick((_prev) => _prev + 1);
  };

  // Universal PC/Mac Keyboard shortcuts: Esc to close, Enter to proceed with order
  useEffect(() => {
    if (!isCartOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsCartOpen(false);
      } else if (e.key === 'Enter') {
        if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName)) return;
        if (!isSubmitting && cartItems.length > 0 && isCafeOpen && isMinOrderMet) {
          e.preventDefault();
          if (paymentMethod === 'UPI') {
            setShowUpiModal(true);
          } else {
            handleCheckoutProcess('CASH');
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCartOpen, isSubmitting, cartItems, isCafeOpen, isMinOrderMet, paymentMethod]);

  if (!isCartOpen) return null;

  const handleCheckoutProcess = async (resolvedPaymentMethod = paymentMethod) => {
    setErrorMsg(null);
    setIsSubmitting(true);
    setCriticalOperation(true);

    try {
      if (!user) {
        setIsCartOpen(false);
        navigate('/login');
        return;
      }

      // 1. Campus Active Enrollment Validation
      const enrollment = validateActiveCollegeEnrollment(user);
      if (!enrollment.valid) {
        throw new Error(enrollment.message);
      }

      // 2. Campus Geofence Validation
      const geo = await getCampusGeofenceStatus();
      if (!geo.isInside) {
        throw new Error(
          `Location Notice: You must be present within 1 km of ${geo.campusName || currentCartRestaurant} to place an order (${geo.distanceKm || (geo.distance / 1000).toFixed(2)} km away).`
        );
      }

      if (cartItems.length === 0) {
        throw new Error('Your cart is empty. Add items first.');
      }

      if (!isCafeOpen) {
        throw new Error(`${currentCartRestaurant} is currently closed. Operating hours: ${cafeTiming.timingDisplay}.`);
      }

      if (!isMinOrderMet) {
        throw new Error(`Minimum order value is ₹${MIN_ORDER_AMOUNT} per cafe. Please add ₹${minOrderDeficit.toFixed(0)} more.`);
      }

      const orderPayload = cartItems.map((item) => ({
        item_id: item.id,
        quantity: item.quantity,
      }));

      const newOrder = await ordersApi.createOrder(orderPayload, resolvedPaymentMethod, { cafe: currentCartRestaurant });

      if (resolvedPaymentMethod === 'UPI') {
        window.dispatchEvent(
          new CustomEvent('campus_cafe_push_notification', {
            detail: {
              type: 'PAYMENT_SUCCESS',
              title: 'Payment Successful',
              message: `Payment successful for Order #${newOrder.id} (${currentCartRestaurant}). Pickup OTP: ${newOrder.otp || ''}`,
              orderId: newOrder.id,
            },
          })
        );
      } else {
        window.dispatchEvent(
          new CustomEvent('campus_cafe_push_notification', {
            detail: {
              type: 'ORDER_CONFIRMED',
              title: 'Order Confirmed',
              message: `Order #${newOrder.id} confirmed at ${currentCartRestaurant}. Pickup OTP: ${newOrder.otp || ''}`,
              orderId: newOrder.id,
            },
          })
        );
      }

      clearCart();
      setIsCartOpen(false);
      setShowUpiModal(false);

      // Navigate to Order Details (Pickup Token Page)
      navigate(`/orders/${newOrder.id}`);
    } catch (err) {
      console.error('Checkout error:', err);
      setErrorMsg(err.message || 'Unable to place order. Please try again.');
    } finally {
      setIsSubmitting(false);
      setCriticalOperation(false);
    }
  };

  const handleInitiateCheckout = () => {
    if (!geofenceStatus.isInside) {
      setErrorMsg(`You are outside the 1 km perimeter of ${geofenceStatus.campusName || currentCartRestaurant}. Orders can only be placed while nearby.`);
      return;
    }
    if (!isCafeOpen) {
      setErrorMsg(`${currentCartRestaurant} is currently closed. Operating hours are ${cafeTiming.timingDisplay}.`);
      return;
    }
    if (!isMinOrderMet) {
      setErrorMsg(`Minimum order value is ₹${MIN_ORDER_AMOUNT} per cafe. Please add items worth at least ₹${minOrderDeficit.toFixed(0)} more.`);
      return;
    }
    if (paymentMethod === 'UPI') {
      setShowUpiModal(true);
    } else {
      handleCheckoutProcess('CASH');
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 overflow-hidden bg-black/60 backdrop-blur-xs animate-fade-in">
        <div className="fixed inset-y-0 right-0 max-w-full flex pl-0 sm:pl-10">
          <div className="w-screen max-w-md bg-white/98 dark:bg-[#122B24]/98 backdrop-blur-md text-[#1B2420] dark:text-[#FAF8F2] shadow-2xl flex flex-col transition-colors border-l border-[#E8E2D2] dark:border-[#244B3F] pt-safe">
            {/* Header */}
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-[#E8E2D2] dark:border-[#244B3F] flex items-center justify-between bg-[#F4F0E6]/80 dark:bg-[#0D211B] shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-[#176B50] text-[#FAF8F2] flex items-center justify-center shadow-xs">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-black text-[#1B2420] dark:text-[#FAF8F2] tracking-tight">Your Pickup Cart</h2>
                  <p className="text-xs text-[#176B50] dark:text-[#C6E56B] font-bold">
                    {cartItems.length > 0 && cartItems[0]?.restaurant
                      ? `From: ${cartItems[0].restaurant} • ${totalItemsCount} item${totalItemsCount === 1 ? '' : 's'}`
                      : `${totalItemsCount} ${totalItemsCount === 1 ? 'item' : 'items'} selected`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {cartSection === 'PERSONAL' && cartItems.length > 0 && (
                  <button
                    onClick={clearCart}
                    className="text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 px-2.5 py-1 rounded-xl transition-colors cursor-pointer"
                  >
                    Clear
                  </button>
                )}
                <button
                  onClick={() => setIsCartOpen(false)}
                  className="p-1.5 rounded-xl text-[#647369] hover:text-[#1B2420] dark:hover:text-[#FAF8F2] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* 2-Section Pill Switcher: Personal vs Bulk */}
            <div className="px-4 sm:px-6 pt-3 pb-2 border-b border-[#E8E2D2]/70 dark:border-[#244B3F]/70 bg-white/80 dark:bg-[#122B24]/80 flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCartSection('PERSONAL')}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  cartSection === 'PERSONAL'
                    ? 'bg-[#176B50] text-white shadow-xs'
                    : 'bg-[#F4F0E6] dark:bg-[#18382F] text-[#647369] dark:text-[#9BB2A6] hover:text-[#1B2420] dark:hover:text-[#FAF8F2]'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Personal ({totalItemsCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setCartSection('BULK')}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  cartSection === 'BULK'
                    ? 'bg-[#D95D24] text-white shadow-xs'
                    : 'bg-[#F4F0E6] dark:bg-[#18382F] text-[#647369] dark:text-[#9BB2A6] hover:text-[#1B2420] dark:hover:text-[#FAF8F2]'
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                <span>Bulk ({bulkOrders.length})</span>
              </button>
            </div>

            {/* Compact Error Banner */}
            {errorMsg && (
              <div className="mx-4 sm:mx-6 mt-2 p-2 bg-rose-500/10 dark:bg-rose-950/40 border border-rose-500/30 rounded-xl flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300 shrink-0 font-semibold animate-in fade-in">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                <span className="truncate">{errorMsg}</span>
              </div>
            )}

            {/* Cart Items List (Personal vs Bulk) */}
            {cartSection === 'BULK' ? (
              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-3">
                {bulkOrders.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-[#647369] dark:text-[#9BB2A6] py-12">
                    <div className="w-16 h-16 rounded-3xl bg-amber-50 dark:bg-amber-950/40 flex items-center justify-center mb-3 text-amber-600 dark:text-amber-400">
                      <Package className="w-8 h-8" />
                    </div>
                    <h3 className="font-black text-[#1B2420] dark:text-[#FAF8F2] text-base">No Bulk Orders Yet</h3>
                    <p className="text-xs text-[#647369] dark:text-[#9BB2A6] max-w-xs mt-1 font-medium">
                      Book event combos or catering orders for college events from the Bulk Event section.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCartOpen(false);
                        navigate('/bulk-order');
                      }}
                      className="mt-5 px-5 py-2.5 rounded-2xl bg-[#D95D24] hover:bg-[#c24d1a] text-white font-black text-xs transition-colors shadow-sm cursor-pointer"
                    >
                      Book Bulk Order
                    </button>
                  </div>
                ) : (
                  bulkOrders.map((bOrder) => {
                    const totalAmt = Number(bOrder.total_amount || 0);
                    const advPaid = Number(bOrder.advance_paid ?? totalAmt * 0.3);
                    const balDue = Number(bOrder.balance_due ?? Math.max(0, totalAmt - advPaid));
                    const isCancelled = bOrder.status === 'CANCELLED';
                    const isCompleted = bOrder.status === 'COMPLETED';
                    const isSettled = bOrder.payment_status === 'FULLY_PAID' || balDue <= 0;
                    const isExpanded = expandedBulkId === bOrder.id;
                    const otpState = getBulkOtpState(bOrder.bulk_event_date);

                    return (
                      <div
                        key={bOrder.id}
                        className="p-3.5 rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] space-y-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedBulkId(isExpanded ? null : bOrder.id)}
                          aria-expanded={isExpanded}
                          className="w-full text-left flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-black text-xs sm:text-sm text-[#1B2420] dark:text-[#FAF8F2] truncate">
                                {bOrder.cafe || 'Campus Cafe'}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase ${
                                  isCancelled
                                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                    : isCompleted
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                {isCancelled ? 'CANCELLED' : isCompleted ? 'COMPLETED' : `BOOKED • ${bOrder.bulk_event_date || 'Scheduled'}`}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#647369] dark:text-[#9BB2A6] font-semibold mt-0.5">
                              Order #{bOrder.id}
                              {bOrder.created_at && (
                                <span className="block text-[10px] opacity-85">
                                  Booked: {new Date(bOrder.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="font-mono font-black text-xs sm:text-sm text-[#1B2420] dark:text-[#FAF8F2]">
                              ₹{totalAmt.toFixed(2)}
                            </span>
                            <ChevronDown
                              className={`w-4 h-4 text-[#647369] dark:text-[#9BB2A6] transition-transform duration-200 ${
                                isExpanded ? 'rotate-180 text-[#176B50] dark:text-[#C6E56B]' : ''
                              }`}
                            />
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="pt-2.5 border-t border-[#E8E2D2] dark:border-[#244B3F] space-y-2 text-[11px]">
                            <div className="text-[#647369] dark:text-[#9BB2A6]">
                              {(bOrder.items || []).map((it) => `${it.quantity}x ${it.item?.name || it.name || 'Item'}`).join(', ')}
                            </div>
                            <div className="flex flex-wrap justify-between gap-2 font-mono">
                              <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                                30% Advance: ₹{advPaid.toFixed(2)}
                              </span>
                              {!isCancelled && (
                                <span className={`font-bold ${isSettled ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                                  {isSettled ? '100% Settled' : `70% Due: ₹${balDue.toFixed(2)}`}
                                </span>
                              )}
                            </div>

                            {!isCancelled && !isCompleted && (
                              <div className="pt-1">
                                {!isSettled ? (
                                  <span className="inline-block px-2 py-1 rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-mono font-black">
                                    🔒 OTP &amp; Official Bill Locked (Pay 70% Balance)
                                  </span>
                                ) : (
                                  <span className="inline-block px-2 py-1 rounded-lg bg-[#176B50] text-[#FAF8F2] text-[10px] font-mono font-black">
                                    {otpState === 'UNLOCKED'
                                      ? `OTP: ${bOrder.otp || '----'}`
                                      : otpState === 'EXPIRED'
                                      ? 'OTP Expired'
                                      : `OTP Unlocks ${getBulkOtpUnlockDateLabel(bOrder.bulk_event_date)}`}
                                  </span>
                                )}
                              </div>
                            )}

                            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                              {isSettled && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedBulkInvoice(bOrder)}
                                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] text-xs font-bold text-[#176B50] dark:text-[#C6E56B] cursor-pointer flex items-center gap-1"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  <span>Official Bill</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setIsCartOpen(false);
                                  navigate('/bulk-order?tab=orders');
                                }}
                                className="px-3 py-1.5 rounded-xl bg-[#176B50] hover:bg-[#123B32] text-white text-xs font-bold cursor-pointer"
                              >
                                Manage Order
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 divide-y divide-[#F1EDE2] dark:divide-[#1E4338]">
              {cartItems.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-[#647369] dark:text-[#9BB2A6] py-12">
                  <div className="w-16 h-16 rounded-3xl bg-[#F4F0E6] dark:bg-[#18382F] flex items-center justify-center mb-3 text-[#176B50] dark:text-[#C6E56B]">
                    <ShoppingBag className="w-8 h-8" />
                  </div>
                  <h3 className="font-black text-[#1B2420] dark:text-[#FAF8F2] text-base">Your cart is empty</h3>
                  <p className="text-xs text-[#647369] dark:text-[#9BB2A6] max-w-xs mt-1 font-medium">
                    Add fresh food and drinks from campus cafes to skip the waiting line!
                  </p>
                  <button
                    onClick={() => setIsCartOpen(false)}
                    className="mt-5 px-5 py-2.5 rounded-2xl bg-[#123B32] hover:bg-[#176B50] text-[#FAF8F2] font-black text-xs transition-colors shadow-sm cursor-pointer"
                  >
                    Browse Campus Menu
                  </button>
                </div>
              ) : (
                cartItems.map((item) => (
                  <div key={item.id} className="p-3 mb-2 rounded-2xl bg-[#F4F0E6]/50 dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] flex items-center justify-between gap-2.5 transition-all shadow-2xs">
                    {/* Item Thumbnail */}
                    <div className="w-12 h-12 rounded-xl bg-white dark:bg-[#122B24] overflow-hidden shrink-0 border border-[#E8E2D2] dark:border-[#244B3F]">
                      <img
                        src={
                          item.image_url ||
                          'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=300&q=80'
                        }
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                    </div>

                    {/* Details */}
                    <div className="flex-1 min-w-0">
                      <h4 className="text-xs sm:text-sm font-black text-[#1B2420] dark:text-[#FAF8F2] truncate">{item.name}</h4>
                      <div className="flex items-center gap-2 mt-0.5 text-xs font-black">
                        <span className="text-[#176B50] dark:text-[#C6E56B]">
                          ₹{Number(item.price * item.quantity).toFixed(0)}
                        </span>
                        <span className="text-[10px] text-[#647369] dark:text-[#9BB2A6] font-normal">
                          (₹{Number(item.price).toFixed(0)} each)
                        </span>
                      </div>
                    </div>

                    {/* Quantity Controls */}
                    <div className="flex items-center gap-1 bg-white dark:bg-[#18382F] border border-[#E8E2D2] dark:border-[#244B3F] p-0.5 rounded-xl shadow-2xs shrink-0">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.id, item.quantity - 1)}
                        className="w-6 h-6 rounded-lg text-[#176B50] dark:text-[#C6E56B] hover:bg-[#176B50] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                        aria-label={`Decrease quantity of ${item.name}`}
                      >
                        <Minus className="w-3 h-3 stroke-[2.5]" />
                      </button>
                      <span className="w-5 text-center text-xs font-black text-[#1B2420] dark:text-[#FAF8F2]">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={item.stock_quantity !== undefined && item.quantity >= item.stock_quantity}
                        onClick={() => updateQuantity(item.id, item.quantity + 1)}
                        className={`w-6 h-6 rounded-lg flex items-center justify-center transition-colors ${
                          item.stock_quantity !== undefined && item.quantity >= item.stock_quantity
                            ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                            : 'text-[#176B50] dark:text-[#C6E56B] hover:bg-[#176B50] hover:text-white cursor-pointer'
                        }`}
                        aria-label={`Increase quantity of ${item.name}`}
                      >
                        <Plus className="w-3 h-3 stroke-[2.5]" />
                      </button>
                    </div>

                    {/* Remove button */}
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.id)}
                      className="p-1.5 text-[#647369] hover:text-rose-600 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
                      title="Remove"
                      aria-label={`Remove ${item.name} from cart`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
            )}

            {/* Footer & Checkout Section (Personal Cart only) */}
            {cartSection === 'PERSONAL' && cartItems.length > 0 && (
              <div className="p-4 sm:p-6 pb-safe border-t border-[#E8E2D2] dark:border-[#244B3F] bg-[#F4F0E6]/50 dark:bg-[#0D211B]/90 space-y-3 sm:space-y-4 shrink-0">
                {/* Payment Method Selector */}
                <div>
                  <label className="text-xs font-extrabold uppercase tracking-wider text-[#1B2420] dark:text-[#FAF8F2] block mb-2">
                    Payment Method
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {/* Cash Option */}
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('CASH')}
                      className={`p-3 rounded-2xl border text-left flex items-start gap-2.5 transition-all cursor-pointer ${
                        paymentMethod === 'CASH'
                          ? 'border-[#176B50] bg-white dark:bg-[#18382F] ring-2 ring-[#176B50]/30 shadow-xs'
                          : 'border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#122B24] hover:border-[#176B50]/50'
                      }`}
                    >
                      <div className="p-2 rounded-xl bg-[#176B50]/15 text-[#176B50] dark:text-[#C6E56B] shrink-0">
                        <Banknote className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-black text-[#1B2420] dark:text-[#FAF8F2]">Cash at Pickup</div>
                        <div className="text-[10px] text-[#647369] dark:text-[#9BB2A6] font-medium">Pay counter at OTP handover</div>
                      </div>
                    </button>

                    {/* UPI Option */}
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('UPI')}
                      className={`p-3 rounded-2xl border text-left flex items-start gap-2.5 transition-all cursor-pointer ${
                        paymentMethod === 'UPI'
                          ? 'border-[#176B50] bg-white dark:bg-[#18382F] ring-2 ring-[#176B50]/30 shadow-xs'
                          : 'border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#122B24] hover:border-[#176B50]/50'
                      }`}
                    >
                      <div className="p-2 rounded-xl bg-[#176B50]/15 text-[#176B50] dark:text-[#C6E56B] shrink-0">
                        <Smartphone className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-black text-[#1B2420] dark:text-[#FAF8F2]">Instant UPI</div>
                        <div className="text-[10px] text-[#647369] dark:text-[#9BB2A6] font-medium">GPay, PhonePe, Paytm, BHIM</div>
                      </div>
                    </button>
                  </div>
                </div>

                {paymentMethod === 'CASH' && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-700/60 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                    <p className="font-semibold leading-snug">
                      Order must be collected in 1 hour, if failed to collect then order will be cancelled automatically.
                    </p>
                  </div>
                )}

                {/* Compact Cafe Operating Hours Alert if Closed */}
                {!isCafeOpen && (
                  <div className="p-2 sm:p-2.5 rounded-xl bg-orange-500/10 dark:bg-orange-950/40 border border-orange-500/30 text-orange-800 dark:text-orange-200 text-xs animate-in fade-in">
                    <div className="flex items-center justify-between font-bold">
                      <span className="flex items-center gap-1.5 text-[11px] sm:text-xs">
                        <Clock className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0" />
                        <span>{currentCartRestaurant} Closed • Opens at {cafeTiming.open12}</span>
                      </span>
                      <button
                        type="button"
                        onClick={handleToggleForceOpen}
                        className="text-[10px] font-bold text-[#176B50] dark:text-[#C6E56B] underline hover:opacity-80 cursor-pointer shrink-0"
                      >
                        {cafeTiming.manualStatus === 'FORCE_OPEN' ? 'Revert Clock' : 'Test Mode'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Minimum Order Value Progress Bar (₹50) */}
                {!isMinOrderMet && (
                  <div className="p-2.5 rounded-xl bg-[#F4F0E6] dark:bg-[#18382F] border border-[#E8E2D2] dark:border-[#244B3F] space-y-1 animate-in fade-in">
                    <div className="flex items-center justify-between text-xs font-black">
                      <span className="text-[#1B2420] dark:text-[#FAF8F2] flex items-center gap-1 text-[11px]">
                        <span>⚡ Min. Order: ₹{MIN_ORDER_AMOUNT}</span>
                      </span>
                      <span className="text-[#176B50] dark:text-[#C6E56B] text-[11px] font-bold">
                        Add ₹{minOrderDeficit.toFixed(0)} more
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#E6DFC8] dark:bg-[#0D211B] overflow-hidden">
                      <div
                        style={{ width: `${Math.min(100, Math.round(((cartSubtotal || 0) / MIN_ORDER_AMOUNT) * 100))}%` }}
                        className="h-full bg-[#176B50] dark:bg-[#C6E56B] rounded-full transition-all duration-300"
                      ></div>
                    </div>
                  </div>
                )}

                {/* Campus Geofence Location Status Banner (1 km College Radius) */}
                <div className={`p-2 rounded-xl border text-xs transition-all ${
                  geofenceStatus.isInside
                    ? 'bg-[#176B50]/10 dark:bg-[#176B50]/20 border-[#176B50]/30 text-[#123B32] dark:text-[#C6E56B]'
                    : 'bg-red-500/10 dark:bg-red-950/40 border-red-500/30 text-red-900 dark:text-red-200'
                }`}>
                  <div className="flex items-center justify-between font-bold">
                    <span className="flex items-center gap-1.5 text-[11px]">
                      <MapPin className={`w-3.5 h-3.5 shrink-0 ${geofenceStatus.isInside ? 'text-[#176B50] dark:text-[#C6E56B]' : 'text-red-600'}`} />
                      <span>{geofenceStatus.isInside ? 'Within 1 km College Zone' : 'Outside 1 km (Ordering Locked)'}</span>
                    </span>
                    <button
                      type="button"
                      onClick={handleToggleGeofenceTest}
                      className="text-[10px] font-bold underline hover:opacity-100 cursor-pointer text-[#176B50] dark:text-[#C6E56B] shrink-0"
                    >
                      {geofenceStatus.isInside ? 'Simulate Outside' : 'Simulate Inside'}
                    </button>
                  </div>
                </div>

                {/* Price Breakdown - Tax Inclusive Transparent Pricing */}
                <div className="space-y-1.5 text-xs font-semibold">
                  <div className="flex justify-between text-[#647369] dark:text-[#9BB2A6]">
                    <span>Items Total</span>
                    <span>₹{(cartSubtotal || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between items-center text-[#176B50] dark:text-[#C6E56B] text-[11px] font-bold">
                    <span>Applicable Taxes</span>
                    <span className="bg-[#176B50]/10 dark:bg-[#C6E56B]/20 text-[#176B50] dark:text-[#C6E56B] px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider">
                      Included in Price (₹0.00 Extra)
                    </span>
                  </div>
                  <div className="pt-2 border-t border-[#E8E2D2] dark:border-[#244B3F] flex justify-between items-baseline">
                    <div>
                      <span className="text-sm font-black text-[#1B2420] dark:text-[#FAF8F2]">Grand Total</span>
                      <p className="text-[10px] text-[#647369] dark:text-[#9BB2A6] font-medium">
                        All-inclusive menu pricing • Zero checkout fee
                      </p>
                    </div>
                    <span className="text-xl font-bold text-[#D95D24] tabular-nums">
                      ₹{(cartTotal || cartSubtotal || 0).toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* Checkout Trigger Button */}
                <button
                  type="button"
                  onClick={handleInitiateCheckout}
                  disabled={isSubmitting || !isCafeOpen || !isMinOrderMet || !geofenceStatus.isInside}
                  className={`w-full py-3.5 px-4 rounded-[10px] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer ${
                    !isCafeOpen || !geofenceStatus.isInside || !isMinOrderMet
                      ? 'bg-slate-300 dark:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-not-allowed'
                      : 'btn-primary-brand shadow-md'
                  }`}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-[#C6E56B]" />
                      <span>Placing Your Order...</span>
                    </>
                  ) : !geofenceStatus.isInside ? (
                    <>
                      <MapPin className="w-4 h-4" />
                      <span>Outside 1 km College Zone • Ordering Disabled</span>
                    </>
                  ) : !isCafeOpen ? (
                    <>
                      <Clock className="w-4 h-4" />
                      <span>Cafe Closed • Opens at {cafeTiming.open12}</span>
                    </>
                  ) : !isMinOrderMet ? (
                    <>
                      <span>Add ₹{minOrderDeficit.toFixed(0)} More (Min ₹50 Order)</span>
                      <ArrowRight className="w-4 h-4 text-[#C6E56B]" />
                    </>
                  ) : (
                    <>
                      <span>
                        {paymentMethod === 'UPI' ? 'Proceed to UPI Payment' : 'Confirm Order & Get OTP'}
                      </span>
                      <ArrowRight className="w-4 h-4 text-[#C6E56B]" />
                    </>
                  )}
                </button>

                <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#647369] dark:text-[#9BB2A6] font-medium">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#176B50] dark:text-[#C6E56B]" />
                  <span>Server-Validated Pricing • Instant 4-Digit Pickup Token</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Dynamic UPI Modal */}
      {showUpiModal && (
        <UpiPaymentModal
          totalAmount={cartTotal}
          cafeName={currentCartRestaurant}
          onSuccess={() => handleCheckoutProcess('UPI')}
          onClose={() => setShowUpiModal(false)}
          isProcessing={isSubmitting}
        />
      )}

      {/* Bulk Official Bill Modal */}
      {selectedBulkInvoice && (
        <InvoiceModal
          order={selectedBulkInvoice}
          isOpen={Boolean(selectedBulkInvoice)}
          onClose={() => setSelectedBulkInvoice(null)}
        />
      )}
    </>
  );
}
