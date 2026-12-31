import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowLeft,
  RefreshCw,
  ShoppingBag,
  KeyRound,
  AlertCircle,
  Search,
  FileText,
  Calculator,
  CheckCircle2,
  Receipt,
  ChevronDown
} from 'lucide-react';
import { ordersApi } from '../api/orders';
import { subscribeToOrders } from '../services/cafeSyncService';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import InvoiceModal from '../components/InvoiceModal';
import OrderHistorySearchSection from '../components/OrderHistorySearchSection';
import { getBulkOtpState, getBulkOtpUnlockDateLabel } from '../utils/cafeTiming';

export default function MyOrdersPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const handleBack = () => {
    if (window.history.state && window.history.state.idx > 0) {
      navigate(-1);
    } else {
      navigate('/menu');
    }
  };

  // OTP Search & Claim State
  const [searchOtp, setSearchOtp] = useState('');
  const [selectedOrderForInvoice, setSelectedOrderForInvoice] = useState(null);
  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const [ordersSectionTab, setOrdersSectionTab] = useState('ORDERS'); // 'ORDERS' | 'HISTORY'

  const fetchOrders = async () => {
    if (!user) {
      setOrders([]);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const data = await ordersApi.getMyOrders(user);
      const safeData = Array.isArray(data) ? data : [];
      const userOrders = safeData.filter((o) => {
        if (!o || o.is_bulk || o.order_type === 'BULK_EVENT') return false;
        const matchId = user.id && o.user_id && String(o.user_id) === String(user.id);
        const matchUid = user.uid && o.user_id && String(o.user_id) === String(user.uid);
        const matchOrderUid = user.uid && o.user?.uid && String(o.user.uid) === String(user.uid);
        const matchOrderId = user.id && o.user?.id && String(o.user.id) === String(user.id);
        const matchEmail = user.email && o.user?.email && user.email.trim().toLowerCase() === o.user.email.trim().toLowerCase();
        const matchUsername = user.username && o.user?.username && user.username.trim().toLowerCase() === o.user.username.trim().toLowerCase();

        return Boolean(matchId || matchUid || matchOrderUid || matchOrderId || matchEmail || matchUsername);
      });
      setOrders(userOrders);
    } catch (err) {
      console.error('Failed to load orders:', err);
      setError('Unable to load your orders.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
    if (!user) return;
    const unsubOrders = subscribeToOrders((allOrders) => {
      if (!Array.isArray(allOrders)) return;
      const userOrders = allOrders.filter((o) => {
        if (!o || o.is_bulk || o.order_type === 'BULK_EVENT') return false;
        const matchId = user.id && o.user_id && String(o.user_id) === String(user.id);
        const matchUid = user.uid && o.user_id && String(o.user_id) === String(user.uid);
        const matchOrderUid = user.uid && o.user?.uid && String(o.user.uid) === String(user.uid);
        const matchOrderId = user.id && o.user?.id && String(o.user.id) === String(user.id);
        const matchEmail = user.email && o.user?.email && user.email.trim().toLowerCase() === o.user.email.trim().toLowerCase();
        const matchUsername = user.username && o.user?.username && user.username.trim().toLowerCase() === o.user.username.trim().toLowerCase();
        return Boolean(matchId || matchUid || matchOrderUid || matchOrderId || matchEmail || matchUsername);
      });
      setOrders(userOrders);
      setIsLoading(false);
    });
    return () => {
      if (typeof unsubOrders === 'function') unsubOrders();
    };
  }, [user?.id, user?.uid, user?.email]);

  // Total Expenses calculation so user can track and calculate cafe spending
  const totalExpenses = useMemo(() => {
    return orders.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);
  }, [orders]);

  // Filtered orders matching OTP search
  const filteredOrders = useMemo(() => {
    if (!searchOtp.trim()) return orders;
    const clean = searchOtp.trim().toLowerCase();
    return orders.filter(
      (o) =>
        String(o.otp || '').toLowerCase().includes(clean) ||
        String(o.id || '').toLowerCase().includes(clean)
    );
  }, [orders, searchOtp]);

  const claimedByOtpOrder = useMemo(() => {
    if (!searchOtp.trim() || searchOtp.trim().length < 3) return null;
    const clean = searchOtp.trim();
    return orders.find(
      (o) => String(o.otp) === clean || String(o.id) === clean
    );
  }, [orders, searchOtp]);

  return (
    <div
      data-theme="user"
      className="min-h-dvh surface-canvas premium-canvas campus-vector-bg text-[#1C1917] dark:text-[#FAF8F5] pt-8 sm:pt-10 px-4 sm:px-6 lg:px-8 pb-28 sm:pb-12 transition-colors"
    >
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Top Navigation & Header with Breathable Spacing */}
        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleBack}
              className="btn-secondary-surface inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] text-xs font-semibold cursor-pointer"
              title="Return to previous screen"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>

            <button
              onClick={fetchOrders}
              disabled={isLoading}
              className="btn-secondary-surface inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] text-xs font-semibold cursor-pointer"
              title="Refresh pickup orders"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#D95D24] ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h1 className="text-2xl font-black text-[#1B2420] dark:text-[#FAF8F2] tracking-tight">My Orders</h1>
              <p className="text-xs text-[#176B50] dark:text-[#C6E56B] font-bold mt-0.5">
                Pickup history, instant OTP claim & stored expense bills
              </p>
            </div>

            {/* Total Spending Expense Summary Card */}
            {orders.length > 0 && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-[#176B50]/10 dark:bg-[#176B50]/25 border border-[#176B50]/20 text-[#176B50] dark:text-[#C6E56B] self-start sm:self-auto">
                <Calculator className="w-4 h-4 shrink-0" />
                <div className="text-left text-xs">
                  <span className="text-[10px] uppercase font-bold text-[#647369] dark:text-[#9BB2A6] block leading-none">
                    Total Expenses
                  </span>
                  <span className="font-black text-sm">₹{totalExpenses.toFixed(2)}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Separate Section Switcher: My Orders vs Order & Invoice History */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOrdersSectionTab('ORDERS')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
              ordersSectionTab === 'ORDERS'
                ? 'bg-[#176B50] text-white shadow-xs'
                : 'bg-white dark:bg-[#122B24] text-[#647369] dark:text-[#9BB2A6] border border-[#E8E2D2] dark:border-[#244B3F]'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Active &amp; Recent Orders ({orders.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setOrdersSectionTab('HISTORY')}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
              ordersSectionTab === 'HISTORY'
                ? 'bg-[#D95D24] text-white shadow-xs'
                : 'bg-white dark:bg-[#122B24] text-[#647369] dark:text-[#9BB2A6] border border-[#E8E2D2] dark:border-[#244B3F]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Order &amp; Invoice History</span>
          </button>
        </div>

        {ordersSectionTab === 'HISTORY' ? (
          <OrderHistorySearchSection
            orders={orders}
            role="USER"
            title="My Order & Invoice History"
          />
        ) : (
        <>
        {/* 1-OTP HISTORY CLAIM & LOOKUP BAR (Point 4) */}
        <div className="p-4 rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#176B50]/15 text-[#176B50] dark:text-[#C6E56B] flex items-center justify-center">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-[#1B2420] dark:text-[#FAF8F2]">
                  1-OTP Bill Claim & Verification
                </h3>
                <p className="text-[10.5px] text-[#647369] dark:text-[#9BB2A6]">
                  Enter 4-digit OTP from any past order to instantly retrieve the complete bill
                </p>
              </div>
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#647369] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              maxLength={6}
              value={searchOtp}
              onChange={(e) => setSearchOtp(e.target.value)}
              placeholder="Enter 4-digit OTP (e.g. 4821 or Order ID)..."
              className="w-full pl-9 pr-24 py-2.5 rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] text-xs font-mono font-bold text-[#1B2420] dark:text-[#FAF8F2] focus:outline-none focus:ring-2 focus:ring-[#176B50]"
            />
            {searchOtp && (
              <button
                type="button"
                onClick={() => setSearchOtp('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#647369] hover:text-[#1B2420] dark:hover:text-[#FAF8F2]"
              >
                Clear
              </button>
            )}
          </div>

          {/* Instant Claimed Result Card */}
          {claimedByOtpOrder && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-[#07241B] border border-emerald-300 dark:border-emerald-700/60 flex items-center justify-between gap-3 animate-fade-in">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="text-xs font-black text-emerald-950 dark:text-emerald-200 truncate">
                    Found Bill for OTP {claimedByOtpOrder.otp} (Order #{claimedByOtpOrder.id})
                  </span>
                </div>
                <p className="text-[11px] text-emerald-800 dark:text-emerald-300 font-medium truncate mt-0.5">
                  {claimedByOtpOrder.cafe || 'Campus Cafe'} • Total ₹{Number(claimedByOtpOrder.total_amount).toFixed(2)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedOrderForInvoice(claimedByOtpOrder)}
                className="shrink-0 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-xs transition-colors cursor-pointer"
              >
                View Complete Bill
              </button>
            </div>
          )}
        </div>

        {/* Loading */}
        {isLoading && (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="bg-white dark:bg-[#122B24] p-5 rounded-3xl border border-[#E8E2D2] dark:border-[#244B3F] skeleton-shimmer h-28"></div>
            ))}
          </div>
        )}

        {/* Compact Error */}
        {error && (
          <div className="p-2.5 sm:p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl flex items-center justify-between text-xs text-rose-700 dark:text-rose-400">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
            <button
              onClick={fetchOrders}
              className="font-bold underline text-rose-700 dark:text-rose-300 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Empty State */}
        {!isLoading && !error && filteredOrders.length === 0 && (
          <div className="bg-white dark:bg-[#122B24] rounded-3xl border border-[#E8E2D2] dark:border-[#244B3F] p-12 text-center text-[#647369] dark:text-[#9BB2A6] shadow-xs">
            <div className="w-16 h-16 rounded-full bg-[#F4F0E6] dark:bg-[#18382F] text-[#176B50] dark:text-[#C6E56B] flex items-center justify-center mx-auto mb-3">
              <ShoppingBag className="w-8 h-8" />
            </div>
            <h3 className="text-base font-bold text-[#1B2420] dark:text-[#FAF8F2]">
              {searchOtp ? 'No Orders Match this OTP' : 'No Orders Yet'}
            </h3>
            <p className="text-xs text-[#647369] dark:text-[#9BB2A6] max-w-xs mx-auto mt-1 mb-6">
              {searchOtp
                ? 'Check the 4-digit OTP or clear the search to view all previous order receipts.'
                : "You haven't placed any pickup orders yet. Browse today's fresh cafe menu to pre-order!"}
            </p>
            {searchOtp ? (
              <button
                type="button"
                onClick={() => setSearchOtp('')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-[#176B50] text-white text-xs font-bold"
              >
                Clear Search
              </button>
            ) : (
              <Link
                to="/menu"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#123B32] hover:bg-[#176B50] text-[#FAF8F2] font-black text-xs shadow-md shadow-[#123B32]/20 transition-all cursor-pointer hover-lift"
              >
                <span>Explore Cafe Menu</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            )}
          </div>
        )}

        {/* Orders List */}
        {!isLoading && !error && filteredOrders.length > 0 && (
          <div className="space-y-3.5">
            {filteredOrders.map((order) => {
              const isActive = order.status === 'PREPARING' || order.status === 'READY_FOR_PICKUP';
              const isBulk = order.order_type === 'BULK_EVENT' || order.is_bulk;
              const isCompleted = order.status === 'COMPLETED';
              const createdDate = new Date(order.created_at).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              });

              const isExpanded = expandedOrderId === order.id;

              return (
                <div
                  key={order.id}
                  className={`bg-white dark:bg-[#122B24] rounded-3xl p-4 sm:p-5 border transition-all ${isActive
                    ? 'border-[#176B50] ring-2 ring-[#C6E56B]/30 shadow-md shadow-[#176B50]/10'
                    : 'border-[#E8E2D2] dark:border-[#244B3F] shadow-2xs hover:border-[#176B50]/50'
                    }`}
                >
                  <button
                    type="button"
                    onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                    aria-expanded={isExpanded}
                    className="w-full text-left flex flex-wrap items-center justify-between gap-2.5 cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-black text-sm text-[#1B2420] dark:text-[#FAF8F2]">
                          Order #{order.id}
                        </span>
                        <span className="text-[11px] text-[#647369] dark:text-[#9BB2A6] font-semibold">• {createdDate}</span>
                        {isBulk && (
                          <span className="px-2 py-0.5 rounded-md bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[9.5px] font-black uppercase tracking-wider">
                            🎓 {order.event_title || 'Bulk Event'}
                          </span>
                        )}
                      </div>
                      {isBulk && (order.bulk_event_date || order.event_time) && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-300 font-bold mt-0.5">
                          Event Date: {order.bulk_event_date || order.event_time}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-black text-xs sm:text-sm text-[#1B2420] dark:text-[#FAF8F2] tabular-nums">
                        ₹{Number(order.total_amount).toFixed(2)}
                      </span>
                      {isBulk ? (
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wide shrink-0 ${
                            order.status === 'CANCELLED'
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                              : isCompleted
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                              : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                          }`}
                        >
                          {order.status === 'CANCELLED'
                            ? 'CANCELLED'
                            : isCompleted
                            ? 'COMPLETED'
                            : `BOOKED • ${order.bulk_event_date || 'Scheduled'}`}
                        </span>
                      ) : (
                        <StatusBadge status={order.status} size="sm" />
                      )}
                      <ChevronDown
                        className={`w-4 h-4 text-[#647369] dark:text-[#9BB2A6] transition-transform duration-200 ${
                          isExpanded ? 'rotate-180 text-[#176B50] dark:text-[#C6E56B]' : ''
                        }`}
                      />
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="mt-3 pt-3 border-t border-[#F1EDE2] dark:border-[#1E4338] space-y-3">
                      {isBulk && (
                        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[10.5px] font-black uppercase tracking-wider shadow-2xs">
                          <span className="truncate">🎓 Bulk Event: {order.event_title || 'Institutional Event'}</span>
                          {order.department && <span className="shrink-0 opacity-90">• {order.department}</span>}
                        </div>
                      )}

                      <p className="text-xs text-[#647369] dark:text-[#9BB2A6] font-medium">
                        {(order.items || []).map((i) => `${i.quantity}x ${i.item?.name || i.name || 'Item'}`).join(', ')}
                      </p>

                      {/* Bulk 30% Advance / 70% Balance Equal-Box Summary */}
                      {isBulk && (() => {
                        const totalAmt = Number(order.total_amount || 0);
                        const advPaid = Number(order.advance_paid ?? totalAmt * 0.3);
                        const balDue = Number(order.balance_due ?? Math.max(0, totalAmt - advPaid));
                        const isSettled = order.payment_status === 'FULLY_PAID' || balDue <= 0;
                        return (
                          <div className="grid grid-cols-3 gap-2 text-xs">
                            <div className="p-2 rounded-xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F]">
                              <span className="text-[9.5px] font-bold text-[#647369] dark:text-[#9BB2A6] block">Total Bill</span>
                              <span className="font-mono font-black text-[#1B2420] dark:text-[#FAF8F2] tabular-nums">₹{totalAmt.toFixed(2)}</span>
                            </div>
                            <div className="p-2 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/60">
                              <span className="text-[9.5px] font-bold text-emerald-700 dark:text-emerald-400 block">30% Paid (UPI)</span>
                              <span className="font-mono font-black text-emerald-800 dark:text-emerald-300 tabular-nums">₹{advPaid.toFixed(2)}</span>
                            </div>
                            <div className={`p-2 rounded-xl border ${isSettled ? 'bg-emerald-50/80 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/60' : 'bg-amber-50/80 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/60'}`}>
                              <span className={`text-[9.5px] font-bold block ${isSettled ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-800 dark:text-amber-300'}`}>
                                {isSettled ? 'Balance' : '70% Due'}
                              </span>
                              <span className={`font-mono font-black tabular-nums ${isSettled ? 'text-emerald-800 dark:text-emerald-300' : 'text-amber-800 dark:text-amber-300'}`}>
                                {isSettled ? '₹0.00 (Paid)' : `₹${balDue.toFixed(2)}`}
                              </span>
                            </div>
                          </div>
                        );
                      })()}

                      {/* Order Footer & Actions */}
                      <div className="pt-2 border-t border-[#F1EDE2] dark:border-[#1E4338] flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <span className="font-black text-sm text-[#1B2420] dark:text-[#FAF8F2] tabular-nums">
                            {isBulk ? `Total ₹${Number(order.total_amount).toFixed(2)}` : `₹${Number(order.total_amount).toFixed(2)}`}
                          </span>
                          <span className="text-[10px] font-bold text-[#647369] dark:text-[#9BB2A6] uppercase tracking-wider">
                            {isBulk
                              ? order.payment_status === 'FULLY_PAID' || Number(order.balance_due ?? 0) <= 0
                                ? '100% Paid'
                                : '30% Advance Paid'
                              : order.payment_method === 'CASH'
                              ? 'Cash at Counter'
                              : 'UPI Instant'}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {/* View Digital Bill Button (Bulk orders strictly unlock bill only after 70% settlement) */}
                          {(!isBulk || order.payment_status === 'FULLY_PAID' || (order.advance_paid !== undefined && Number(order.balance_due ?? 1) <= 0)) ? (
                            <button
                              type="button"
                              onClick={() => setSelectedOrderForInvoice(order)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black shadow-2xs transition-all cursor-pointer bg-white dark:bg-[#18382F] hover:bg-[#F4F0E6] text-[#176B50] dark:text-[#C6E56B] border border-[#E8E2D2] dark:border-[#244B3F]"
                              title={isBulk ? 'View Official Stamped Bill' : 'View Personal Order Receipt'}
                            >
                              {isBulk ? <FileText className="w-3.5 h-3.5" /> : <Receipt className="w-3.5 h-3.5" />}
                              <span>{isBulk ? 'Event Bill' : 'Receipt'}</span>
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[11px] font-black">
                              🔒 Pay 70% for Bill
                            </span>
                          )}

                          {/* View Pickup Details & OTP (Bulk OTP & Bill unlock strictly after 70% final payment) */}
                          <Link
                            to={`/orders/${order.id}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#176B50] hover:bg-[#1B7E5F] text-[#FAF8F2] text-xs font-black shadow-xs transition-colors cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5 text-[#C6E56B]" />
                            <span>
                              {isBulk
                                ? !(order.payment_status === 'FULLY_PAID' || (order.advance_paid !== undefined && Number(order.balance_due ?? 1) <= 0))
                                  ? 'Pay 70% to Unlock OTP'
                                  : getBulkOtpState(order.bulk_event_date) === 'EXPIRED'
                                  ? 'OTP Expired'
                                  : getBulkOtpState(order.bulk_event_date) === 'LOCKED'
                                  ? `OTP Unlocks ${getBulkOtpUnlockDateLabel(order.bulk_event_date)}`
                                  : `OTP (${order.otp})`
                                : (order.otp_disabled || (order.status === 'CANCELLED' && order.auto_cancelled_cash_1h))
                                ? 'OTP Disabled (Expired)'
                                : `OTP (${order.otp})`}
                            </span>
                          </Link>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        </>
        )}

        {/* Embedded Invoice Modal for Viewing Digital Receipts & Stamped Bills */}
        {selectedOrderForInvoice && (
          <InvoiceModal
            order={selectedOrderForInvoice}
            isOpen={Boolean(selectedOrderForInvoice)}
            onClose={() => setSelectedOrderForInvoice(null)}
          />
        )}
      </div>
    </div>
  );
}
