import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Package,
  Plus,
  Minus,
  AlertCircle,
  X,
  Loader2,
  ArrowRight,
  Calendar,
  Sparkles,
  Utensils,
  MapPinOff,
  Lock,
  Store,
  FileText,
  AlertTriangle,
  Clock,
  ChevronDown
} from 'lucide-react';
import { itemsApi } from '../api/items';
import { ordersApi } from '../api/orders';
import { useAuth } from '../context/AuthContext';
import UpiPaymentModal from './UpiPaymentModal';
import InvoiceModal from './InvoiceModal';
import CustomDropdown from './CustomDropdown';
import { getCafeTimingStatus, isBulkOtpUnlocked, getBulkOtpState, getBulkOtpUnlockDateLabel } from '../utils/cafeTiming';
import { calculateBulkDiscount } from '../utils/revenue';
import { setCriticalOperation } from '../services/pwaUpdateService';
import { getBulkCombos, fetchBulkCombosFromFirestore } from '../utils/bulkCombos';
import { subscribeToOrders } from '../services/cafeSyncService';
import { useCampusGeofence } from '../utils/campusValidation';

function formatYmd(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isBulkCancelFullRefundEligible(eventDateYmd) {
  if (!eventDateYmd || typeof eventDateYmd !== 'string') return false;
  const parts = eventDateYmd.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return false;
  const [yr, mo, dy] = parts;
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const eventMidnight = new Date(yr, mo - 1, dy).getTime();
  const daysUntilEvent = Math.round((eventMidnight - todayMidnight) / (1000 * 60 * 60 * 24));
  // Full refund if cancelled strictly before the last 1 day (i.e. >= 2 days before event date)
  return daysUntilEvent >= 2;
}

function getBulkBookingWindow() {
  const today = new Date();
  const days = [];
  for (let i = 1; i <= 7; i++) {
    const dt = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    days.push({
      ymd: formatYmd(dt),
      isSunday: dt.getDay() === 0,
      isSaturday: dt.getDay() === 6,
      label: dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }),
    });
  }
  return days;
}

export default function BulkOrderModal({ isOpen, onClose, asPage = false }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const geofence = useCampusGeofence();

  // Selected Cafe State & List of Available Outlets (never auto-selected so user explicitly chooses)
  const [cafes, setCafes] = useState([]);
  const [activeCafe, setActiveCafe] = useState('');

  // Dynamic Academic Schedule Timing for the Active Cafe Outlet
  const cafeTiming = getCafeTimingStatus(activeCafe);
  const isOutsideZone = !geofence.isInside || geofence.locationEnabled === false;
  const bookingWindowDays = useMemo(() => getBulkBookingWindow(), []);
  const [selectedEventDate, setSelectedEventDate] = useState('');
  const selectedDayMeta = useMemo(
    () => bookingWindowDays.find((d) => d.ymd === selectedEventDate) || null,
    [bookingWindowDays, selectedEventDate]
  );
  const isSelectedSaturday = Boolean(selectedDayMeta?.isSaturday);
  const isSelectedSunday = Boolean(selectedDayMeta?.isSunday);
  const [modalTab, setModalTab] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('tab') === 'orders' ? 'MY_BULK_ORDERS' : 'BOOK';
    } catch {
      return 'BOOK';
    }
  });

  useEffect(() => {
    try {
      const params = new URLSearchParams(location.search);
      setModalTab(params.get('tab') === 'orders' ? 'MY_BULK_ORDERS' : 'BOOK');
    } catch {}
  }, [location.search]);
  const [myBulkOrders, setMyBulkOrders] = useState([]);
  const [expandedBulkOrderId, setExpandedBulkOrderId] = useState(null);
  const [cancelTargetOrder, setCancelTargetOrder] = useState(null);
  const [balanceTargetOrder, setBalanceTargetOrder] = useState(null);
  const [isPayingBalance, setIsPayingBalance] = useState(false);
  const [isCancellingOrder, setIsCancellingOrder] = useState(false);
  const [cancelRefundUpi, setCancelRefundUpi] = useState('');
  const [cancelRefundError, setCancelRefundError] = useState(null);
  const [claimUpiInputs, setClaimUpiInputs] = useState({});
  const [claimingOrderId, setClaimingOrderId] = useState(null);
  const [invoiceOrder, setInvoiceOrder] = useState(null);
  const canOrderBulk = cafeTiming.isOpen && !isOutsideZone && Boolean(activeCafe);

  const [items, setItems] = useState([]);
  const [combos, setCombos] = useState(() => getBulkCombos());
  const [isLoadingItems, setIsLoadingItems] = useState(true);

  // Selected Items/Combos map: { [id]: quantity }
  const [selectedQuantities, setSelectedQuantities] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [showUpiModal, setShowUpiModal] = useState(false);

  // Institutional Event & GST Billing Metadata
  const [eventTitle] = useState('College Department Seminar / Fest');
  const [department] = useState(() => user?.studentClass || user?.userType || 'Dept of Computer Applications (MCA)');
  const [eventTime] = useState('Advance Catering (Next Day Handover)');
  const [packagingType] = useState('VIP Individual Catering Box');

  useEffect(() => {
    if (!isOpen) return;

    // 1. Fetch available cafe outlets
    const loadCafes = async () => {
      try {
        const res = await itemsApi.getCafes();
        const list = Array.isArray(res)
          ? res.filter((c) => {
              if (!c || c.is_deleted) return false;
              const name = (typeof c === 'string' ? c : c?.name || c?.cafeName || '').toLowerCase();
              return !name.includes('central food court') && !name.includes('dummy');
            })
          : [];
        setCafes(list);
        if (list.length > 0 && activeCafe) {
          const activeExists = list.some((c) => {
            const name = typeof c === 'string' ? c : c?.name || c?.cafeName || '';
            return name && name.toLowerCase() === activeCafe.toLowerCase();
          });
          if (!activeExists) {
            setActiveCafe('');
          }
        } else if (list.length === 0) {
          setActiveCafe('');
        }
      } catch (e) {
        console.warn('Failed to load cafes list for bulk order modal:', e);
        setActiveCafe('');
      }
    };
    loadCafes();

    // 2. Load active bulk combos (sync from Firestore + local)
    setCombos(getBulkCombos());
    fetchBulkCombosFromFirestore().then((res) => {
      if (Array.isArray(res)) setCombos(res);
    });

    const handleCombosUpdated = (e) => {
      if (e.detail) setCombos(e.detail);
      else setCombos(getBulkCombos());
    };
    window.addEventListener('bulk_combos_updated', handleCombosUpdated);

    // Subscribe to current user's bulk orders in real time
    const unsubOrders = subscribeToOrders((allOrders) => {
      if (!user || !Array.isArray(allOrders)) return;
      const mine = allOrders.filter((o) => {
        if (!o?.is_bulk && o?.order_type !== 'BULK_EVENT') return false;
        const matchId = user.id && o.user_id && String(o.user_id) === String(user.id);
        const matchUid = user.uid && o.user_id && String(o.user_id) === String(user.uid);
        const matchOrderUid = user.uid && o.user?.uid && String(o.user.uid) === String(user.uid);
        const matchOrderId = user.id && o.user?.id && String(o.user.id) === String(user.id);
        const matchEmail = user.email && o.user?.email && user.email.trim().toLowerCase() === o.user.email.trim().toLowerCase();
        const matchUsername = user.username && o.user?.username && user.username.trim().toLowerCase() === o.user.username.trim().toLowerCase();
        return Boolean(matchId || matchUid || matchOrderUid || matchOrderId || matchEmail || matchUsername);
      });
      setMyBulkOrders(mine);
    });

    // 3. Load items
    const loadItems = async (silent = false) => {
      if (!silent) setIsLoadingItems(true);
      try {
        const data = await itemsApi.getItems(false);
        const safe = Array.isArray(data) ? data : [];
        setItems(safe);
        if (!silent) {
          setSelectedQuantities({});
        }
      } catch (err) {
        console.error('Failed to load menu for bulk ordering:', err);
      } finally {
        if (!silent) setIsLoadingItems(false);
      }
    };

    loadItems(false);
    const interval = setInterval(() => loadItems(true), 15000);
    return () => {
      clearInterval(interval);
      window.removeEventListener('bulk_combos_updated', handleCombosUpdated);
      if (typeof unsubOrders === 'function') unsubOrders();
    };
  }, [isOpen, user?.id, user?.uid, user?.email]);

  // Scoped Items & Combos by active Cafe Outlet (shows all bulk offerings when no cafe is selected yet)
  const cafeCombos = useMemo(() => {
    if (!activeCafe) return combos;
    return combos.filter((c) => {
      const cName = c.cafe || c.cafeName || '';
      return cName.toLowerCase() === activeCafe.toLowerCase();
    });
  }, [combos, activeCafe]);

  const cafeBulkItems = useMemo(() => {
    return items.filter((item) => {
      const isBulk = Boolean(item.is_bulk_available || item.is_bulk);
      if (!isBulk) return false;
      if (!activeCafe) return true;
      if (!Array.isArray(item.cafes)) return false;
      return item.cafes.some((c) => c.toLowerCase() === activeCafe.toLowerCase());
    });
  }, [items, activeCafe]);

  // Stepper Handler: Direct Min 30 units, Max 500 units per item/combo
  const handleSetQuantity = (id, newQty) => {
    const rawVal = parseInt(newQty, 10);
    setSelectedQuantities((prev) => {
      const next = { ...prev };
      if (isNaN(rawVal) || rawVal <= 0) {
        delete next[id];
      } else {
        // Clamp to max 500
        next[id] = Math.min(500, rawVal);
      }
      return next;
    });
  };

  const handleAddDirectMin30 = (id) => {
    setSelectedQuantities((prev) => ({
      ...prev,
      [id]: 30, // Directly adds minimum 30 units as requested
    }));
  };

  const handleIncrement = (id) => {
    setSelectedQuantities((prev) => {
      const current = prev[id] || 0;
      if (current === 0) return { ...prev, [id]: 30 };
      const nextQty = Math.min(500, current + 10);
      return { ...prev, [id]: nextQty };
    });
  };

  const handleDecrement = (id) => {
    setSelectedQuantities((prev) => {
      const current = prev[id] || 0;
      const next = { ...prev };
      if (current <= 30) {
        // Decrementing at or below minimum 30 removes the item
        delete next[id];
      } else {
        next[id] = Math.max(30, current - 10);
      }
      return next;
    });
  };

  const handleBlurInput = (id, currentVal) => {
    const rawVal = parseInt(currentVal, 10);
    setSelectedQuantities((prev) => {
      const next = { ...prev };
      if (isNaN(rawVal) || rawVal === 0) {
        delete next[id];
      } else if (rawVal < 30) {
        next[id] = 30; // Clamped to min 30
      } else if (rawVal > 500) {
        next[id] = 500; // Clamped to max 500
      } else {
        next[id] = rawVal;
      }
      return next;
    });
  };

  // Calculations across Combos + Regular Items
  const selectedEntries = Object.entries(selectedQuantities);
  const totalItemUnits = selectedEntries.reduce((sum, [, qty]) => sum + qty, 0);

  const subtotal = selectedEntries.reduce((sum, [id, qty]) => {
    const foundItem = items.find((i) => String(i.id) === String(id));
    const foundCombo = combos.find((c) => String(c.id) === String(id));
    const price = foundItem?.price || foundCombo?.price || 0;
    return sum + price * qty;
  }, 0);

  // All menu prices are tax-inclusive: apply tiered bulk discount based on units & order value
  const { discountPercent, discountAmount, netTotal } = calculateBulkDiscount(subtotal, totalItemUnits);
  const grandTotal = netTotal;
  const advanceAmount = Number((grandTotal * 0.3).toFixed(2));
  const balanceDue = Number((grandTotal - advanceAmount).toFixed(2));

  const isDateInValidWindow = bookingWindowDays.some((d) => d.ymd === selectedEventDate);

  const handleConfirmOrder = async () => {
    setErrorMsg(null);
    if (!user) {
      alert('Please log in first to submit a bulk order.');
      navigate('/login');
      return;
    }

    if (!activeCafe) {
      setErrorMsg('Please select a cafe outlet from the dropdown before booking a bulk order.');
      return;
    }

    if (!selectedEventDate) {
      setErrorMsg('Please select an event / delivery date before booking a bulk order.');
      return;
    }

    if (totalItemUnits === 0) {
      setErrorMsg('Please select at least one combo or menu item for the bulk order (minimum 30 units).');
      return;
    }

    if (!isDateInValidWindow || isSelectedSunday) {
      setErrorMsg('Sunday College Holiday: Bulk orders cannot be booked for Sundays. Please select Monday–Saturday.');
      return;
    }

    if (cafeTiming.isSunday) {
      setErrorMsg('Sunday College Holiday: The app ordering service is closed on Sundays.');
      return;
    }

    if (isOutsideZone) {
      setErrorMsg(`Outside 1 km Perimeter: Bulk orders can only be placed within 1 km of ${geofence.campusName || activeCafe}.`);
      return;
    }

    setIsSubmitting(true);
    setCriticalOperation(true);
    try {
      const itemsPayload = selectedEntries.map(([id, qty]) => ({
        item_id: id,
        quantity: Number(qty),
      }));

      const extraDetails = {
        order_type: 'BULK_EVENT',
        is_bulk: true,
        cafe: activeCafe,
        total_items_count: totalItemUnits,
        event_title: eventTitle,
        department: department,
        event_time: `${selectedEventDate} • ${eventTime}`,
        bulk_event_date: selectedEventDate,
        advance_paid: advanceAmount,
        balance_due: balanceDue,
        payment_status: 'PARTIAL_ADVANCE_PAID',
        packaging_type: packagingType,
        special_instructions: `${packagingType} • Scheduled for ${selectedEventDate} • 30% Advance Paid (₹${advanceAmount.toFixed(2)})`,
        note: `Bulk order for ${totalItemUnits} units on ${selectedEventDate} (${eventTitle} - ${department})`,
      };

      const newOrder = await ordersApi.createOrder(itemsPayload, 'UPI', extraDetails, user);

      setMyBulkOrders((prev) => [newOrder, ...prev.filter((o) => String(o.id) !== String(newOrder.id))]);
      setSelectedQuantities({});
      setShowUpiModal(false);
      setModalTab('MY_BULK_ORDERS');
      window.dispatchEvent(
        new CustomEvent('campus_cafe_push_notification', {
          detail: {
            type: 'PAYMENT_SUCCESS',
            title: '30% Bulk Advance Paid',
            message: `Payment successful for Bulk Order #${newOrder.id}. Order confirmed with ${activeCafe}. Remaining 70% (₹${balanceDue.toFixed(2)}) due on or before ${selectedEventDate}.`,
            orderId: newOrder.id,
          },
        })
      );
    } catch (err) {
      console.error('Bulk order error:', err);
      setErrorMsg(err.message || 'Failed to submit bulk order.');
    } finally {
      setIsSubmitting(false);
      setCriticalOperation(false);
    }
  };

  const sanitizeUpiInput = (val) => String(val || '').toLowerCase().replace(/[^a-z0-9._@-]/g, '');
  const isValidUpiId = (val) => /^[a-z0-9._-]{2,}@[a-z0-9]{2,}(\.[a-z]{2,})?$/.test(String(val || '').trim());

  const handleConfirmCancelBulkOrder = async () => {
    if (!cancelTargetOrder) return;
    const isFullRefund = isBulkCancelFullRefundEligible(cancelTargetOrder.bulk_event_date);
    const cleanUpi = sanitizeUpiInput(cancelRefundUpi);
    if (isFullRefund && !isValidUpiId(cleanUpi)) {
      setCancelRefundError('Enter a valid lowercase UPI ID (e.g. name12@okaxis) using lowercase letters, numbers, and . _ - @ only.');
      return;
    }

    setCancelRefundError(null);
    setIsCancellingOrder(true);
    const advPaid = Number(cancelTargetOrder.advance_paid ?? Number(cancelTargetOrder.total_amount || 0) * 0.3);
    try {
      const updated = await ordersApi.updateOrderStatus(cancelTargetOrder.id, 'CANCELLED', {
        cancelled_at: new Date().toISOString(),
        refund_eligible: isFullRefund,
        refund_amount: isFullRefund ? advPaid : 0,
        refund_status: isFullRefund ? 'REQUESTED' : 'NOT_ELIGIBLE',
        refund_upi_id: isFullRefund ? cleanUpi : '',
        refund_requested_at: isFullRefund ? new Date().toISOString() : null,
      });
      setMyBulkOrders((prev) =>
        prev.map((o) => (String(o.id) === String(updated.id) ? updated : o))
      );
      setCancelTargetOrder(null);
      setCancelRefundUpi('');
    } catch (err) {
      console.error('Failed to cancel bulk order:', err);
      setErrorMsg(err.message || 'Failed to cancel bulk order.');
    } finally {
      setIsCancellingOrder(false);
    }
  };

  const handleSubmitLateRefundUpi = async (bOrder) => {
    const raw = sanitizeUpiInput(claimUpiInputs[bOrder.id] || '');
    if (!isValidUpiId(raw)) {
      setErrorMsg('Enter a valid lowercase UPI ID (e.g. name12@oksbi) using lowercase letters, numbers, and . _ - @ only.');
      return;
    }
    setErrorMsg(null);
    setClaimingOrderId(bOrder.id);
    try {
      const updated = await ordersApi.submitBulkRefundUpi(bOrder.id, raw);
      setMyBulkOrders((prev) =>
        prev.map((o) => (String(o.id) === String(updated.id) ? updated : o))
      );
    } catch (err) {
      setErrorMsg(err.message || 'Failed to submit UPI ID for refund.');
    } finally {
      setClaimingOrderId(null);
    }
  };

  const handleCompleteRemainingBalance = async () => {
    if (!balanceTargetOrder) return;
    setIsPayingBalance(true);
    try {
      const updated = await ordersApi.completeBulkBalancePayment(balanceTargetOrder.id, 'UPI', 'CONFIRM_PAID');
      setMyBulkOrders((prev) =>
        prev.map((o) => (String(o.id) === String(updated.id) ? updated : o))
      );
      window.dispatchEvent(
        new CustomEvent('campus_cafe_push_notification', {
          detail: {
            type: 'PAYMENT_SUCCESS',
            title: 'Remaining 70% Paid (UPI)',
            message: `Payment successful for Bulk Order #${updated.id}. Official bill generated!`,
            orderId: updated.id,
            isBulk: true,
          },
        })
      );
      setBalanceTargetOrder(null);
      setInvoiceOrder(updated);
    } catch (err) {
      console.error('Failed to record remaining 70% payment:', err);
      setErrorMsg(err.message || 'Failed to update balance payment.');
    } finally {
      setIsPayingBalance(false);
    }
  };

  const handleRequestCashRemainingBalance = async (bOrder) => {
    try {
      const updated = await ordersApi.completeBulkBalancePayment(bOrder.id, 'CASH', 'REQUEST_CASH');
      setMyBulkOrders((prev) =>
        prev.map((o) => (String(o.id) === String(updated.id) ? updated : o))
      );
    } catch (err) {
      console.error('Failed to request cash balance verification:', err);
      setErrorMsg(err.message || 'Failed to switch remaining 70% to Cash.');
    }
  };

  // Keyboard navigation: Esc to close
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (cancelTargetOrder) {
          setCancelTargetOrder(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, cancelTargetOrder, onClose]);

  if (!isOpen) return null;

  return (
    <>
      <div
        className={
          asPage
            ? 'min-h-dvh surface-canvas campus-vector-bg pt-6 sm:pt-8 px-3 sm:px-6 lg:px-8 pb-28 sm:pb-12 transition-colors'
            : 'fixed inset-x-0 top-14 sm:top-16 bottom-[60px] md:bottom-0 z-40 flex items-center justify-center p-2 sm:p-4 bg-black/65 backdrop-blur-sm overflow-hidden animate-fade-in'
        }
      >
        <div
          className={
            asPage
              ? 'bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] rounded-3xl max-w-4xl mx-auto w-full p-4 sm:p-6 shadow-sm text-[#1B2420] dark:text-[#FAF8F2] flex flex-col'
              : 'bg-white/98 dark:bg-[#122B24]/98 border border-[#E8E2D2] dark:border-[#244B3F] rounded-3xl max-w-4xl w-full p-3.5 sm:p-5 shadow-2xl text-[#1B2420] dark:text-[#FAF8F2] h-full max-h-full flex flex-col'
          }
        >
          
          {/* Header */}
          <div className="flex items-center justify-between pb-2.5 border-b border-[#E8E2D2] dark:border-[#244B3F] shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-black overflow-hidden flex items-center justify-center p-0.5 shadow-xs shrink-0 border border-white/10">
                <img src="/logo.png" alt="Campus Cafe Official Logo" className="w-full h-full object-contain" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="font-black text-sm sm:text-base text-[#1B2420] dark:text-[#FAF8F2] tracking-tight truncate">
                    Cafe Bulk Ordering
                  </h2>
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-[#176B50]/15 text-[#176B50] dark:text-[#C6E56B] border border-[#176B50]/30 shrink-0">
                    Advance Event Order
                  </span>
                </div>
                <p className="text-[10.5px] text-[#647369] dark:text-[#9BB2A6] font-medium truncate">
                  Readymade event combos & cafe menu • Min: 30 units • Max: 500 units per item
                </p>
              </div>
            </div>

            {!asPage && (
              <button
                onClick={onClose}
                aria-label="Close bulk order dialog"
                className="p-1.5 text-[#647369] hover:text-[#1B2420] dark:hover:text-[#FAF8F2] hover:bg-black/5 dark:hover:bg-white/5 rounded-xl transition-colors cursor-pointer shrink-0 ml-2"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Modal Tab Switcher: Book Bulk Order vs My Bulk Orders */}
          <div className="flex items-center gap-2 pt-2.5 pb-1 shrink-0">
            <button
              type="button"
              onClick={() => setModalTab('BOOK')}
              className={`px-3.5 py-2 rounded-[10px] text-xs cursor-pointer flex items-center gap-1.5 ${
                modalTab === 'BOOK' ? 'nav-pill-active' : 'nav-pill-idle bg-[#EFECE6] dark:bg-[#232329]'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Book Bulk Order</span>
            </button>
            <button
              type="button"
              onClick={() => setModalTab('MY_BULK_ORDERS')}
              className={`px-3.5 py-2 rounded-[10px] text-xs cursor-pointer flex items-center gap-1.5 ${
                modalTab === 'MY_BULK_ORDERS' ? 'nav-pill-active' : 'nav-pill-idle bg-[#EFECE6] dark:bg-[#232329]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>My Bulk Orders ({myBulkOrders.length})</span>
            </button>
          </div>

          {modalTab === 'MY_BULK_ORDERS' ? (
            <div className="flex-1 min-h-0 overflow-y-auto py-2.5 space-y-3 pr-1">
              {myBulkOrders.length === 0 ? (
                <div className="p-8 rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] text-center space-y-2">
                  <Package className="w-8 h-8 mx-auto text-[#647369] dark:text-[#9BB2A6] opacity-60" />
                  <p className="text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2]">
                    No Bulk Orders Booked Yet
                  </p>
                  <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6]">
                    Switch to Book Bulk Order to reserve catering items for tomorrow up to 7 days ahead.
                  </p>
                </div>
              ) : (
                myBulkOrders.map((bOrder) => {
                  const totalAmt = Number(bOrder.total_amount || 0);
                  const advPaid = Number(bOrder.advance_paid ?? totalAmt * 0.3);
                  const balDue = Number(bOrder.balance_due ?? Math.max(0, totalAmt - advPaid));
                  const isCancelled = bOrder.status === 'CANCELLED';
                  const isCompleted = bOrder.status === 'COMPLETED';
                  const isSettled = bOrder.payment_status === 'FULLY_PAID' || balDue <= 0;
                  const isExpanded = expandedBulkOrderId === bOrder.id;

                  return (
                    <div
                      key={bOrder.id}
                      className="p-3.5 sm:p-4 rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] space-y-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedBulkOrderId(isExpanded ? null : bOrder.id)}
                        aria-expanded={isExpanded}
                        className="w-full text-left flex flex-wrap items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-black text-sm text-[#1B2420] dark:text-[#FAF8F2]">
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
                              {isCancelled
                                ? 'CANCELLED'
                                : isCompleted
                                ? 'COMPLETED'
                                : `BOOKED • ${bOrder.bulk_event_date || 'Scheduled'}`}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#647369] dark:text-[#9BB2A6] font-semibold mt-0.5">
                            Order #{bOrder.id} • Event Date: <strong className="text-[#176B50] dark:text-[#C6E56B]">{bOrder.bulk_event_date || 'Scheduled'}</strong>
                            {bOrder.created_at && (
                              <span className="block text-[10px] opacity-85">
                                Booked: {new Date(bOrder.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-sm font-mono font-black text-[#1B2420] dark:text-[#FAF8F2]">
                            Total: ₹{totalAmt.toFixed(2)}
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-[#647369] dark:text-[#9BB2A6] transition-transform duration-200 ${
                              isExpanded ? 'rotate-180 text-[#176B50] dark:text-[#C6E56B]' : ''
                            }`}
                          />
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="pt-2.5 border-t border-[#E8E2D2] dark:border-[#244B3F] space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                            <span className="font-bold text-emerald-700 dark:text-emerald-400">
                              30% Advance Paid: ₹{advPaid.toFixed(2)}
                            </span>
                            {!isCancelled && (
                              <span
                                className={`font-bold ${
                                  bOrder.payment_status === 'FULLY_PAID' || balDue <= 0
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : bOrder.payment_status === 'CASH_BALANCE_PENDING'
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : bOrder.bulk_event_date && formatYmd(new Date()) > bOrder.bulk_event_date
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                {isSettled
                                  ? `100% Settled (${bOrder.balance_payment_method === 'CASH' ? 'Cash Verified' : 'Online UPI'})`
                                  : bOrder.payment_status === 'CASH_BALANCE_PENDING'
                                  ? 'Cash 70% Selected • Visit Cafe & Pay Cash for Owner Verification'
                                  : bOrder.bulk_event_date && formatYmd(new Date()) > bOrder.bulk_event_date
                                  ? `OVERDUE 70% Balance: ₹${balDue.toFixed(2)}`
                                  : `Remaining 70% Due (by ${bOrder.bulk_event_date || 'Event Day'}): ₹${balDue.toFixed(2)}`}
                              </span>
                            )}
                          </div>

                          <div className="text-[11px] text-[#647369] dark:text-[#9BB2A6] border-t border-[#E8E2D2] dark:border-[#244B3F] pt-2 flex flex-wrap items-center justify-between gap-2">
                        <span>
                          {(bOrder.items || []).map((it) => `${it.quantity}x ${it.item?.name || it.name || 'Item'}`).join(', ')}
                        </span>
                        {!isCancelled && !isCompleted && (() => {
                          if (!isSettled) {
                            return (
                              <span className="px-2 py-0.5 rounded-lg text-[10px] font-mono font-black shrink-0 bg-amber-500/15 text-amber-800 dark:text-amber-300">
                                🔒 OTP &amp; Bill Locked (Pay 70% Balance)
                              </span>
                            );
                          }
                          const otpState = getBulkOtpState(bOrder.bulk_event_date);
                          return (
                            <span
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-black shrink-0 ${
                                otpState === 'UNLOCKED'
                                  ? 'bg-[#176B50] text-[#FAF8F2]'
                                  : otpState === 'EXPIRED'
                                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                  : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              {otpState === 'UNLOCKED'
                                ? `OTP: ${bOrder.otp || '----'} (Valid till ${bOrder.bulk_event_date || 'event'} day-end)`
                                : otpState === 'EXPIRED'
                                ? 'OTP Expired'
                                : `OTP Unlocks ${getBulkOtpUnlockDateLabel(bOrder.bulk_event_date)}`}
                            </span>
                          );
                        })()}
                      </div>

                      {!isCancelled && !isSettled && bOrder.payment_status === 'CASH_BALANCE_PENDING' && (
                        <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-[11px] font-bold text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
                          <span>
                            Visit {bOrder.cafe || 'the cafe'} physically &amp; pay ₹{balDue.toFixed(2)} Cash. Your Official Bill &amp; OTP will unlock once the Cafe Owner marks Cash Verified.
                          </span>
                          <span className="px-2.5 py-1 rounded-lg bg-amber-500 text-white font-mono font-black shrink-0">
                            Awaiting Owner Cash Verification
                          </span>
                        </div>
                      )}

                      {isCancelled && (
                        <div className="p-3 rounded-xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] space-y-2 text-[11px]">
                          {bOrder.refund_status === 'PAID' ? (
                            <div className="flex flex-wrap items-center justify-between gap-2 text-emerald-700 dark:text-emerald-300 font-bold">
                              <span>
                                ✅ Refund of ₹{Number(bOrder.refund_amount ?? advPaid).toFixed(2)} paid to{' '}
                                <span className="font-mono">{bOrder.refund_upi_id}</span>
                              </span>
                              {bOrder.refund_txn_id && (
                                <span className="font-mono text-[10px]">Ref: {bOrder.refund_txn_id}</span>
                              )}
                            </div>
                          ) : bOrder.refund_eligible || Number(bOrder.refund_amount || 0) > 0 ? (
                            bOrder.refund_upi_id ? (
                              <div className="flex flex-wrap items-center justify-between gap-2 text-amber-800 dark:text-amber-300 font-bold">
                                <span>
                                  ⏳ Refund of ₹{Number(bOrder.refund_amount ?? advPaid).toFixed(2)} requested to{' '}
                                  <span className="font-mono">{bOrder.refund_upi_id}</span> (Pending Cafe Owner payout)
                                </span>
                              </div>
                            ) : (
                              <div className="space-y-1.5">
                                <p className="font-bold text-[#176B50] dark:text-[#C6E56B]">
                                  Enter your UPI ID to claim ₹{Number(bOrder.refund_amount ?? advPaid).toFixed(2)} refund from {bOrder.cafe || 'Cafe Owner'}:
                                </p>
                                <div className="flex items-center gap-2">
                                  <input
                                    type="text"
                                    autoCapitalize="none"
                                    autoCorrect="off"
                                    spellCheck={false}
                                    value={claimUpiInputs[bOrder.id] || ''}
                                    onChange={(e) =>
                                      setClaimUpiInputs((prev) => ({
                                        ...prev,
                                        [bOrder.id]: sanitizeUpiInput(e.target.value),
                                      }))
                                    }
                                    placeholder="name12@okaxis"
                                    className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-[#E8E2D2] dark:border-[#244B3F] bg-[#FAF8F2] dark:bg-[#0D211B] text-xs font-mono lowercase"
                                  />
                                  <button
                                    type="button"
                                    disabled={claimingOrderId === bOrder.id}
                                    onClick={() => handleSubmitLateRefundUpi(bOrder)}
                                    className="px-3 py-1.5 rounded-lg bg-[#176B50] hover:bg-[#123B32] text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-60"
                                  >
                                    {claimingOrderId === bOrder.id ? 'Saving...' : 'Claim Refund'}
                                  </button>
                                </div>
                              </div>
                            )
                          ) : (
                            <span className="text-rose-700 dark:text-rose-300 font-bold">
                              Cancelled within 1 day of event — Not eligible for advance refund. History preserved in database.
                            </span>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        {!isCancelled && balDue > 0 && bOrder.payment_status !== 'FULLY_PAID' && (
                          <>
                            <button
                              type="button"
                              onClick={() => setBalanceTargetOrder(bOrder)}
                              className="px-3 py-1.5 rounded-xl bg-[#176B50] hover:bg-[#123B32] text-white text-xs font-black shadow-xs transition-colors cursor-pointer"
                            >
                              Pay 70% via UPI (₹{balDue.toFixed(2)})
                            </button>
                            {bOrder.payment_status !== 'CASH_BALANCE_PENDING' && (
                              <button
                                type="button"
                                onClick={() => handleRequestCashRemainingBalance(bOrder)}
                                className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-xs font-black transition-colors cursor-pointer"
                              >
                                Pay 70% via Cash (At Cafe)
                              </button>
                            )}
                          </>
                        )}
                        {(bOrder.payment_status === 'FULLY_PAID' || balDue <= 0) && (
                          <button
                            type="button"
                            onClick={() => setInvoiceOrder(bOrder)}
                            className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] text-xs font-bold text-[#176B50] dark:text-[#C6E56B] hover:bg-[#F4F0E6] cursor-pointer flex items-center gap-1.5"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Official Bill</span>
                          </button>
                        )}
                        {!isCancelled && !isCompleted && (
                          <button
                            type="button"
                            onClick={() => {
                              setCancelRefundUpi('');
                              setCancelRefundError(null);
                              setCancelTargetOrder(bOrder);
                            }}
                            className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-600 text-rose-700 dark:text-rose-300 hover:text-white border border-rose-200 dark:border-rose-800 text-xs font-black transition-colors cursor-pointer"
                          >
                            Cancel Bulk Order
                          </button>
                        )}
                      </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <>
          {/* Main Scrollable Menu Viewport — Maximum Screen Optimized for Browsing Items */}
          <div className="flex-1 min-h-0 overflow-y-auto py-2.5 space-y-3.5 pr-1">
            {/* Cafe Outlet Dropdown Selector */}
            <div className="p-3 rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] space-y-1.5">
              <label
                htmlFor="bulk-cafe-select"
                className="text-xs font-black text-[#1B2420] dark:text-[#FAF8F2] flex items-center gap-1.5"
              >
                <Store className="w-4 h-4 text-[#176B50] dark:text-[#C6E56B]" />
                <span>Select Cafe Outlet *</span>
              </label>
              <CustomDropdown
                id="bulk-cafe-select"
                value={activeCafe}
                placeholder="-- Select a Cafe --"
                options={[
                  { value: '', label: '-- Select a Cafe --' },
                  ...cafes.map((c) => {
                    const cName = typeof c === 'string' ? c : (c.name || c.cafeName);
                    return { value: cName, label: cName };
                  }),
                ]}
                onChange={(nextCafe) => {
                  const val = nextCafe || '';
                  if (val.toLowerCase() !== activeCafe.toLowerCase()) {
                    setActiveCafe(val);
                    setSelectedQuantities({});
                    setErrorMsg(null);
                  }
                }}
              />
              {!activeCafe && (
                <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                  Select a cafe outlet to add event combos and bulk dishes to your order.
                </p>
              )}
            </div>

            {/* Advance Date Selector (Tomorrow to +7 Days Only — Same-Day Blocked) */}
            <div className="p-3 rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black text-[#1B2420] dark:text-[#FAF8F2] flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[#176B50] dark:text-[#C6E56B]" />
                  <span>Select Event / Delivery Date (Tomorrow – Next 7 Days Only) *</span>
                </span>
                <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                  Same-day bulk booking closed
                </span>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {bookingWindowDays.map((dayOpt) => {
                  const isPicked = selectedEventDate === dayOpt.ymd;
                  return (
                    <button
                      key={dayOpt.ymd}
                      type="button"
                      disabled={dayOpt.isSunday}
                      onClick={() => !dayOpt.isSunday && setSelectedEventDate(dayOpt.ymd)}
                      title={dayOpt.isSunday ? 'Sunday Holiday — College & Cafes Closed' : dayOpt.label}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all shrink-0 border ${
                        dayOpt.isSunday
                          ? 'bg-rose-50/70 dark:bg-rose-950/30 text-rose-400 dark:text-rose-500 border-rose-200/70 dark:border-rose-900/50 cursor-not-allowed line-through opacity-75'
                          : isPicked
                          ? 'bg-[#176B50] text-white border-[#176B50] shadow-xs cursor-pointer'
                          : 'bg-white dark:bg-[#122B24] text-[#1B2420] dark:text-[#FAF8F2] border-[#E8E2D2] dark:border-[#244B3F] hover:border-[#176B50] cursor-pointer'
                      }`}
                    >
                      {dayOpt.isSunday ? `${dayOpt.label} (Closed)` : dayOpt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Organized Policy & Schedule Notice Grid */}
            <div className={`grid grid-cols-1 ${(isSelectedSaturday || isOutsideZone || cafeTiming.isSunday) ? 'sm:grid-cols-2' : ''} gap-2.5`}>
              <div className="p-3 rounded-2xl bg-amber-500/10 dark:bg-amber-500/15 border border-amber-500/25 flex items-start gap-2.5 text-[11px] text-[#1B2420] dark:text-[#FAF8F2]">
                <Calendar className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5 leading-snug flex-1">
                  <span className="font-black text-amber-800 dark:text-amber-300 block">
                    30% Advance &amp; Cancellation Policy
                  </span>
                  <p className="text-[#57534E] dark:text-[#9BB2A6]">
                    Pay 30% advance via UPI to confirm (70% balance due on order day). Full refund if cancelled before the final 1 day; no refund within 1 day.
                  </p>
                </div>
              </div>

              {isSelectedSaturday && (
                <div className="p-3 rounded-2xl bg-[#EEF2FF]/90 dark:bg-indigo-950/35 border border-indigo-200 dark:border-indigo-800/60 flex items-start gap-2.5 text-[11px] text-[#1B2420] dark:text-[#FAF8F2]">
                  <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                  <div className="space-y-0.5 leading-snug flex-1">
                    <span className="font-black text-indigo-800 dark:text-indigo-300 block">
                      Saturday Pickup Cutoff: 1:30 PM
                    </span>
                    <p className="text-indigo-900/80 dark:text-indigo-200/80">
                      College operates half-day on Saturdays. Your bulk order must be picked up by <strong>1:30 PM</strong>.
                    </p>
                  </div>
                </div>
              )}

              {(isOutsideZone || cafeTiming.isSunday) && (
                <div className="p-3 rounded-2xl bg-rose-500/10 dark:bg-rose-500/15 border border-rose-500/25 flex items-start gap-2.5 text-[11px] text-[#1B2420] dark:text-[#FAF8F2]">
                  <MapPinOff className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <div className="space-y-0.5 leading-snug flex-1">
                    <span className="font-black text-rose-700 dark:text-rose-300 block">
                      {cafeTiming.isSunday ? 'Sunday College Holiday' : 'Outside 1 km Boundary'}
                    </span>
                    <p className="text-rose-800/85 dark:text-rose-200/85">
                      {cafeTiming.isSunday
                        ? 'College & campus cafes are closed on Sundays. Ordering is unavailable.'
                        : `Bulk ordering is active within 1 km of ${geofence.campusName || activeCafe || 'the cafe'}.`}
                    </p>
                  </div>
                </div>
              )}
            </div>
            {errorMsg && (
              <div className="p-2.5 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 rounded-xl flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300 font-bold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Empty State when Cafe has no items or combos yet */}
            {cafeCombos.length === 0 && cafeBulkItems.length === 0 && !isLoadingItems && (
              <div className="p-6 rounded-2xl bg-white dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] text-center space-y-1.5 my-2">
                <Package className="w-8 h-8 mx-auto text-[#647369] dark:text-[#9BB2A6] opacity-60" />
                <div className="font-bold text-xs text-[#1B2420] dark:text-[#FAF8F2]">
                  {activeCafe ? `No Bulk Catering Items Listed by ${activeCafe}` : 'No Bulk Catering Items Available Yet'}
                </div>
                <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6]">
                  {activeCafe ? 'Only items and custom combos added by this cafe owner appear for bulk ordering.' : 'Catering combos and food items added by cafe owners will appear here.'}
                </p>
              </div>
            )}

            {/* SECTION 1: Ready-Made Event Combos (Created by Cafe Owner) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-500 fill-amber-500" />
                  <span className="text-xs font-black uppercase tracking-wider text-[#176B50] dark:text-[#C6E56B]">
                    Ready-Made Event Combos {activeCafe ? `(${activeCafe})` : ''}
                  </span>
                </div>
                <span className="text-[11px] font-bold text-[#647369] dark:text-[#9BB2A6]">
                  {cafeCombos.length} Combos • Min 30 units
                </span>
              </div>

              {cafeCombos.length === 0 ? (
                <div className="p-3.5 rounded-2xl bg-white/60 dark:bg-[#0D211B]/60 border border-dashed border-[#E8E2D2] dark:border-[#244B3F] text-center text-xs text-[#647369] dark:text-[#9BB2A6]">
                  {activeCafe ? `No custom catering combos created by ${activeCafe} yet.` : 'No custom catering combos available.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {cafeCombos.map((combo) => {
                    const currentQty = selectedQuantities[combo.id] || 0;
                    const isSelected = currentQty > 0;

                    return (
                      <div
                        key={combo.id}
                        className={`p-3 rounded-2xl border transition-all flex flex-col justify-between gap-2.5 ${
                          !canOrderBulk ? 'opacity-70 grayscale-[25%]' : ''
                        } ${
                          isSelected
                            ? 'bg-[#176B50]/10 dark:bg-[#176B50]/25 border-[#176B50] shadow-xs'
                            : 'bg-white dark:bg-[#0D211B] border-[#E8E2D2] dark:border-[#244B3F] hover:border-[#176B50]/40'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <img
                            src={combo.image_url}
                            alt={combo.name}
                            className="w-16 h-16 rounded-xl object-cover border border-[#E8E2D2] dark:border-[#244B3F] shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                Combo Package
                              </span>
                              {combo.is_veg !== undefined && (
                                <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${
                                  combo.is_veg
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                                }`}>
                                  <span className={`w-1.5 h-1.5 rounded-full ${combo.is_veg ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                                  <span>{combo.is_veg ? 'Veg' : 'Non-Veg'}</span>
                                </span>
                              )}
                              <span className="text-[10px] text-[#647369] dark:text-[#9BB2A6] font-bold">
                                {combo.category}
                              </span>
                            </div>
                            <div className="font-black text-sm text-[#1B2420] dark:text-[#FAF8F2] leading-snug mt-0.5">
                              {combo.name}
                            </div>
                            <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6] line-clamp-2 mt-0.5 leading-tight">
                              {combo.description}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-1.5 border-t border-[#E8E2D2]/60 dark:border-[#244B3F]/60">
                          <div className="flex items-baseline gap-1">
                            {canOrderBulk ? (
                              <>
                                <span className="font-mono font-black text-sm text-[#176B50] dark:text-[#C6E56B]">
                                  ₹{combo.price}
                                </span>
                                <span className="text-[10px] text-[#647369] dark:text-[#9BB2A6] font-semibold">
                                  / person box
                                </span>
                              </>
                            ) : (
                              <div className="text-[10.5px] font-bold text-[#647369] dark:text-[#9BB2A6] italic flex items-center gap-1">
                                <Lock className="w-3 h-3 text-[#176B50] dark:text-[#C6E56B]" />
                                <span>{!activeCafe ? (combo.cafe || combo.cafeName || 'Select Cafe Above') : isOutsideZone ? 'Unavailable (Outside 1km)' : cafeTiming.isSunday ? 'Sunday Holiday' : 'Cafe Closed'}</span>
                              </div>
                            )}
                          </div>

                          {/* Quantity Controls: Directly Min 30, Max 500 or Disabled Status */}
                          {!canOrderBulk ? (
                            <span className="px-2.5 py-1 rounded-xl bg-black/5 dark:bg-white/5 text-[#647369] dark:text-[#9BB2A6] text-[10px] font-bold flex items-center gap-1 border border-[#E8E2D2] dark:border-[#244B3F] cursor-not-allowed">
                              <Lock className="w-3 h-3" />
                              <span>{!activeCafe ? 'Select Cafe Above' : isOutsideZone ? 'Outside 1 km' : 'Ordering Paused'}</span>
                            </span>
                          ) : currentQty === 0 ? (
                            <button
                              type="button"
                              onClick={() => handleAddDirectMin30(combo.id)}
                              className="px-3 py-1.5 rounded-xl bg-[#123B32] hover:bg-[#176B50] text-[#FAF8F2] text-xs font-black transition-all shadow-xs flex items-center gap-1 cursor-pointer active:scale-95"
                            >
                              <Plus className="w-3.5 h-3.5 text-[#C6E56B]" />
                              <span>Add (Min 30)</span>
                            </button>
                          ) : (
                            <div className="flex items-center border border-[#176B50] rounded-xl bg-white dark:bg-[#122B24] overflow-hidden shadow-xs">
                              <button
                                type="button"
                                onClick={() => handleDecrement(combo.id)}
                                title={currentQty <= 30 ? 'Remove item' : 'Decrease by 10'}
                                className="px-2 py-1 hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] text-[#176B50] dark:text-[#C6E56B] cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <input
                                type="number"
                                min="30"
                                max="500"
                                value={currentQty}
                                onChange={(e) => handleSetQuantity(combo.id, e.target.value)}
                                onBlur={(e) => handleBlurInput(combo.id, e.target.value)}
                                className="w-12 text-center font-black font-mono text-xs bg-transparent text-[#1B2420] dark:text-[#FAF8F2] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleIncrement(combo.id)}
                                title="Increase by 10 (Max 500)"
                                disabled={currentQty >= 500}
                                className="px-2 py-1 hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] text-[#176B50] dark:text-[#C6E56B] disabled:opacity-30 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* SECTION 2: Individual Cafe Menu Items (Enabled for Bulk Order by Cafe Owner) */}
            <div className="space-y-2.5 pt-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Utensils className="w-4 h-4 text-[#176B50] dark:text-[#C6E56B]" />
                  <span className="text-xs font-black uppercase tracking-wider text-[#176B50] dark:text-[#C6E56B]">
                    Bulk Catering Food Items {activeCafe ? `(${activeCafe})` : ''}
                  </span>
                </div>
                <span className="text-[11px] font-bold text-[#647369] dark:text-[#9BB2A6]">
                  {cafeBulkItems.length} Items Available (Min 30 units)
                </span>
              </div>

              {isLoadingItems ? (
                <div className="p-8 text-center text-[#647369] dark:text-[#9BB2A6] flex items-center justify-center gap-2">
                  <Loader2 className="w-5 h-5 animate-spin text-[#176B50]" />
                  <span>Loading cafe items...</span>
                </div>
              ) : cafeBulkItems.length === 0 ? (
                <div className="p-3.5 rounded-2xl bg-white/60 dark:bg-[#0D211B]/60 border border-dashed border-[#E8E2D2] dark:border-[#244B3F] text-center text-xs text-[#647369] dark:text-[#9BB2A6]">
                  {activeCafe ? `No individual menu items enabled for bulk catering by ${activeCafe} yet.` : 'No bulk catering menu items available.'}
                </div>
              ) : (
                <div className="divide-y divide-[#F1EDE2] dark:divide-[#1E4338] border border-[#E8E2D2] dark:border-[#244B3F] rounded-2xl overflow-hidden bg-white dark:bg-[#0D211B]">
                  {cafeBulkItems.map((item) => {
                    const currentQty = selectedQuantities[item.id] || 0;
                    const isSelected = currentQty > 0;
                    const unitPrice = item.bulk_price || item.price;

                    return (
                      <div
                        key={item.id}
                        className={`p-2.5 sm:p-3 flex items-center justify-between gap-3 transition-colors ${
                          !canOrderBulk ? 'opacity-70 grayscale-[25%]' : ''
                        } ${
                          isSelected ? 'bg-[#176B50]/10 dark:bg-[#176B50]/20' : 'hover:bg-[#FAF8F2] dark:hover:bg-[#122B24]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={item.image_url || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=120&q=80'}
                            alt={item.name}
                            className="w-11 h-11 rounded-xl object-cover border border-[#E8E2D2] dark:border-[#244B3F] shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              {item.is_veg !== undefined && (
                                <span className={`w-2 h-2 rounded-full shrink-0 ${item.is_veg ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                              )}
                              <span className="font-bold text-xs sm:text-sm text-[#1B2420] dark:text-[#FAF8F2] truncate">
                                {item.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 mt-0.5 text-xs font-mono font-bold text-[#176B50] dark:text-[#C6E56B]">
                              {canOrderBulk ? (
                                <span>₹{unitPrice} each</span>
                              ) : (
                                <div className="text-[10px] font-bold text-[#647369] dark:text-[#9BB2A6] italic flex items-center gap-1 font-sans">
                                  <Lock className="w-2.5 h-2.5 text-[#176B50] dark:text-[#C6E56B]" />
                                  <span>{isOutsideZone ? 'Unavailable (Outside 1km)' : cafeTiming.isSunday ? 'Sunday Holiday' : 'Cafe Closed'}</span>
                                </div>
                              )}
                              <span className="text-[10px] text-[#647369] dark:text-[#9BB2A6] font-sans font-medium">
                                • {item.category || 'Cafe Special'}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Quantity Controls: Directly Min 30, Max 500 or Disabled Status */}
                        <div className="shrink-0">
                          {!canOrderBulk ? (
                            <span className="px-2 py-1 rounded-xl bg-black/5 dark:bg-white/5 text-[#647369] dark:text-[#9BB2A6] text-[10px] font-bold flex items-center gap-1 border border-[#E8E2D2] dark:border-[#244B3F] cursor-not-allowed">
                              <Lock className="w-3 h-3" />
                              <span>{isOutsideZone ? 'Outside 1 km • View Only' : 'Ordering Paused'}</span>
                            </span>
                          ) : currentQty === 0 ? (
                            <button
                              type="button"
                              onClick={() => handleAddDirectMin30(item.id)}
                              className="px-2.5 py-1.5 rounded-xl bg-[#F4F0E6] hover:bg-[#E6DFC8] dark:bg-[#18382F] dark:hover:bg-[#234E42] text-[#176B50] dark:text-[#C6E56B] text-xs font-bold transition-colors cursor-pointer flex items-center gap-1 active:scale-95"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add (Min 30)</span>
                            </button>
                          ) : (
                            <div className="flex items-center border border-[#176B50] rounded-xl bg-white dark:bg-[#122B24] overflow-hidden shadow-xs">
                              <button
                                type="button"
                                onClick={() => handleDecrement(item.id)}
                                title={currentQty <= 30 ? 'Remove item' : 'Decrease by 10'}
                                className="px-2 py-1 hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] text-[#176B50] dark:text-[#C6E56B] cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <input
                                type="number"
                                min="30"
                                max="500"
                                value={currentQty}
                                onChange={(e) => handleSetQuantity(item.id, e.target.value)}
                                onBlur={(e) => handleBlurInput(item.id, e.target.value)}
                                className="w-12 text-center font-black font-mono text-xs bg-transparent text-[#1B2420] dark:text-[#FAF8F2] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleIncrement(item.id)}
                                title="Increase by 10 (Max 500)"
                                disabled={currentQty >= 500}
                                className="px-2 py-1 hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] text-[#176B50] dark:text-[#C6E56B] disabled:opacity-30 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Footer with Bulk Discount & 30% Advance Breakdown */}
          <div className="pt-2.5 border-t border-[#E8E2D2] dark:border-[#244B3F] shrink-0 space-y-2">
            {discountAmount > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs">
                <span className="font-bold text-emerald-800 dark:text-emerald-300">
                  🎉 Bulk Order Discount ({discountPercent}% Off for {totalItemUnits} units)
                </span>
                <span className="font-mono font-black text-emerald-700 dark:text-emerald-300">
                  -₹{discountAmount.toFixed(2)} (Saved!)
                </span>
              </div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-[#F4F0E6]/80 dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F]">
                <span className="text-[10px] font-bold text-[#647369] dark:text-[#9BB2A6] block leading-tight">Units</span>
                <span className="font-black text-sm text-[#1B2420] dark:text-[#FAF8F2] tabular-nums">{totalItemUnits}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F4F0E6]/80 dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F]">
                <span className="text-[10px] font-bold text-[#647369] dark:text-[#9BB2A6] block leading-tight">Grand Total (5% GST)</span>
                <span className="font-black text-sm text-[#1B2420] dark:text-[#FAF8F2] font-mono tabular-nums">₹{grandTotal.toFixed(2)}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/60">
                <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 block leading-tight">30% Advance Now</span>
                <span className="font-black text-sm text-[#176B50] dark:text-[#C6E56B] font-mono tabular-nums">₹{advanceAmount.toFixed(2)}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60">
                <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300 block leading-tight">70% Balance Later</span>
                <span className="font-black text-sm text-amber-700 dark:text-amber-400 font-mono tabular-nums">₹{balanceDue.toFixed(2)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowUpiModal(true)}
              disabled={isSubmitting || !activeCafe || !selectedEventDate || !isDateInValidWindow || isSelectedSunday || !canOrderBulk || totalItemUnits === 0}
              className="btn-primary-brand w-full py-3 px-4 rounded-[10px] font-semibold text-xs sm:text-sm shadow-md flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C6E56B]" />
                  <span>Confirming Bulk Order...</span>
                </>
              ) : !activeCafe ? (
                <span>Select a Cafe Outlet Above to Continue</span>
              ) : !selectedEventDate ? (
                <span>Select an Event / Delivery Date to Continue</span>
              ) : isOutsideZone ? (
                <span>Outside 1 km Perimeter (Bulk Ordering Disabled)</span>
              ) : totalItemUnits === 0 ? (
                <span>Select Combos or Menu Items to Place Bulk Order (Min 30 Units)</span>
              ) : (
                <>
                  <span>Pay 30% Advance Online via UPI (₹{advanceAmount.toFixed(2)}) • No Cash</span>
                  <ArrowRight className="w-4 h-4 text-[#C6E56B]" />
                </>
              )}
            </button>
          </div>
            </>
          )}
        </div>
      </div>

      {showUpiModal && (
        <UpiPaymentModal
          totalAmount={advanceAmount}
          cafeName={activeCafe || 'Campus Cafe'}
          paymentLabel="30% Advance to Confirm Bulk Order"
          onSuccess={() => handleConfirmOrder()}
          onClose={() => setShowUpiModal(false)}
          isProcessing={isSubmitting}
        />
      )}

      {balanceTargetOrder && (
        <UpiPaymentModal
          totalAmount={Number(balanceTargetOrder.balance_due ?? Number(balanceTargetOrder.total_amount || 0) * 0.7)}
          cafeName={balanceTargetOrder.cafe || activeCafe || 'Campus Cafe'}
          paymentLabel="70% Remaining Bulk Balance"
          onSuccess={() => handleCompleteRemainingBalance()}
          onClose={() => setBalanceTargetOrder(null)}
          isProcessing={isPayingBalance}
        />
      )}

      {cancelTargetOrder && (() => {
        const advPaid = Number(cancelTargetOrder.advance_paid ?? Number(cancelTargetOrder.total_amount || 0) * 0.3);
        const isFullRefund = isBulkCancelFullRefundEligible(cancelTargetOrder.bulk_event_date);
        const cafeTitle = cancelTargetOrder.cafe || 'Campus Cafe';

        return (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in"
          >
            <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-2xl p-6 space-y-4">
              <div className="flex items-start gap-3">
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
                    isFullRefund
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/50'
                      : 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-900/50'
                  }`}
                >
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-black text-[#1B2420] dark:text-[#FAF8F2]">
                    Cancel Bulk Order at {cafeTitle}?
                  </h3>
                  <p className="text-xs text-[#647369] dark:text-[#9BB2A6] leading-relaxed">
                    Bulk order <strong className="font-mono">#{cancelTargetOrder.id}</strong> booked at <strong>{cafeTitle}</strong>
                    {cancelTargetOrder.bulk_event_date ? ` for ${cancelTargetOrder.bulk_event_date}` : ''}.
                  </p>
                </div>
              </div>

              {isFullRefund ? (
                <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 space-y-2.5 text-xs">
                  <div className="font-black text-emerald-700 dark:text-emerald-300">
                    100% Full Refund Eligible (₹{advPaid.toFixed(2)})
                  </div>
                  <p className="text-emerald-800 dark:text-emerald-200 leading-snug">
                    Since you are cancelling before the final 1-day cutoff, a full refund of{' '}
                    <strong className="font-mono">₹{advPaid.toFixed(2)}</strong> will be requested from <strong>{cafeTitle}</strong>.
                  </p>
                  <div className="space-y-1 pt-1">
                    <label className="block text-[10.5px] font-black uppercase tracking-wider text-emerald-900 dark:text-emerald-200">
                      Your UPI ID to Receive Refund *
                    </label>
                    <input
                      type="text"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={cancelRefundUpi}
                      onChange={(e) => {
                        setCancelRefundUpi(sanitizeUpiInput(e.target.value));
                        if (cancelRefundError) setCancelRefundError(null);
                      }}
                      placeholder="e.g. name12@okaxis"
                      className="w-full px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-[#0D211B] text-xs font-mono lowercase font-bold text-[#1B2420] dark:text-[#FAF8F2] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                    <p className="text-[10px] text-emerald-700/80 dark:text-emerald-300/80">
                      Lowercase letters, numbers, and . _ - @ only.
                    </p>
                    {cancelRefundError && (
                      <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                        {cancelRefundError}
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800 space-y-1 text-xs">
                  <div className="font-black text-rose-700 dark:text-rose-300">
                    No Refund Policy (Within Last 1 Day)
                  </div>
                  <p className="text-rose-800 dark:text-rose-200 leading-snug">
                    Because this cancellation is within 1 day of the event, no refund will be provided for the advance amount of{' '}
                    <strong className="font-mono">₹{advPaid.toFixed(2)}</strong> paid to confirm this bulk order at <strong>{cafeTitle}</strong>.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  disabled={isCancellingOrder}
                  onClick={() => setCancelTargetOrder(null)}
                  className="w-full py-2.5 px-4 rounded-2xl border border-[#E8E2D2] dark:border-[#244B3F] bg-[#FAF8F2] dark:bg-[#0D211B] text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#F4F0E6] cursor-pointer disabled:opacity-50"
                >
                  Keep Order
                </button>
                <button
                  type="button"
                  disabled={isCancellingOrder}
                  onClick={handleConfirmCancelBulkOrder}
                  className={`w-full py-2.5 px-4 rounded-2xl text-white text-xs font-black shadow-md cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-60 ${
                    isFullRefund
                      ? 'bg-[#176B50] hover:bg-[#123B32] shadow-[#176B50]/25'
                      : 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/25'
                  }`}
                >
                  {isCancellingOrder ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Cancelling...</span>
                    </>
                  ) : (
                    <span>{isFullRefund ? 'Confirm Cancel (Full Refund)' : 'Confirm Cancel (No Refund)'}</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {invoiceOrder && (
        <InvoiceModal
          order={invoiceOrder}
          isOpen={Boolean(invoiceOrder)}
          onClose={() => setInvoiceOrder(null)}
        />
      )}
    </>
  );
}
