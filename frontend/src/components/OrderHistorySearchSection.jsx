import React, { useState, useMemo } from 'react';
import {
  Search,
  KeyRound,
  FileText,
  ChevronDown,
  Clock,
  Store,
  User,
  Phone,
  Utensils,
  X
} from 'lucide-react';
import InvoiceModal from './InvoiceModal';

function formatOrderDateTime(order) {
  const rawTs = order?.created_at || (!isNaN(Number(order?.id)) ? Number(order.id) : Date.now());
  return new Date(rawTs).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function OrderHistorySearchSection({
  orders = [],
  role = 'USER',
  title = 'Order & Invoice History',
}) {
  const [query, setQuery] = useState('');
  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const [selectedInvoiceOrder, setSelectedInvoiceOrder] = useState(null);

  const sortedOrders = useMemo(() => {
    return [...(Array.isArray(orders) ? orders : [])].sort(
      (a, b) => new Date(b?.created_at || 0) - new Date(a?.created_at || 0)
    );
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sortedOrders;
    const qDigits = q.replace(/\D/g, '');

    return sortedOrders.filter((o) => {
      if (!o) return false;
      const otpMatch = String(o.otp || '').toLowerCase().includes(q);
      const idMatch = String(o.id || '').toLowerCase().includes(q);
      const customerNameMatch = String(o.user?.name || '').toLowerCase().includes(q);
      const rawPhone = String(o.user?.phone || '');
      const phoneDigits = rawPhone.replace(/\D/g, '');
      const phoneMatch =
        rawPhone.toLowerCase().includes(q) || (qDigits.length >= 3 && phoneDigits.includes(qDigits));
      const cafeMatch = String(o.cafe || '').toLowerCase().includes(q);
      const itemMatch = Array.isArray(o.items)
        ? o.items.some((it) =>
            String(it?.item?.name || it?.name || '')
              .toLowerCase()
              .includes(q)
          )
        : false;

      return otpMatch || idMatch || customerNameMatch || phoneMatch || cafeMatch || itemMatch;
    });
  }, [sortedOrders, query]);

  return (
    <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-[#176B50]/12 dark:bg-[#176B50]/30 text-[#176B50] dark:text-[#C6E56B] flex items-center justify-center shrink-0">
            <KeyRound className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-black text-[#1B2420] dark:text-[#FAF8F2] truncate">
              {title}
            </h2>
            <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6] font-medium">
              Search by OTP, customer name, phone number, cafe name, or food item to fetch order details &amp; invoice
            </p>
          </div>
        </div>
        <span className="self-start sm:self-auto px-2.5 py-1 rounded-full bg-[#F4F0E6] dark:bg-[#18382F] text-[11px] font-black text-[#176B50] dark:text-[#C6E56B] shrink-0">
          {filteredOrders.length} {filteredOrders.length === 1 ? 'Order' : 'Orders'}
        </span>
      </div>

      {/* Unified Multi-Field Search Input */}
      <div className="relative">
        <Search className="w-4 h-4 text-[#647369] dark:text-[#9BB2A6] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Enter OTP (e.g. 4821), Customer Name, Phone, Cafe, or Food Item..."
          className="w-full pl-10 pr-10 py-2.5 rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] text-xs sm:text-sm font-medium text-[#1B2420] dark:text-[#FAF8F2] placeholder-[#647369]/70 focus:outline-none focus:ring-2 focus:ring-[#176B50]"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="p-1 rounded-lg text-[#647369] hover:text-[#1B2420] dark:hover:text-[#FAF8F2] absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Results List (Single-Open Accordion Dropdowns) */}
      {filteredOrders.length === 0 ? (
        <div className="py-10 text-center rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-dashed border-[#E8E2D2] dark:border-[#244B3F] space-y-1.5">
          <Search className="w-6 h-6 mx-auto text-[#647369] dark:text-[#9BB2A6] opacity-60" />
          <p className="text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2]">
            No matching orders found
          </p>
          <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6]">
            Try another OTP, customer name, phone number, cafe name, or item name.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
          {filteredOrders.map((order) => {
            const isExpanded = expandedOrderId === order.id;
            const isBulk = order.is_bulk || order.order_type === 'BULK_EVENT';
            const isBulkSettled =
              !isBulk ||
              order.payment_status === 'FULLY_PAID' ||
              (order.advance_paid !== undefined && Number(order.balance_due ?? 1) <= 0);
            const hideUserOtpAndBill = role === 'USER' && isBulk && !isBulkSettled;
            const dateTimeStr = formatOrderDateTime(order);

            return (
              <div
                key={order.id}
                className="rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] transition-all"
              >
                <button
                  type="button"
                  onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                  aria-expanded={isExpanded}
                  className="w-full p-3.5 flex flex-wrap items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-black text-xs px-2 py-0.5 rounded-lg bg-[#176B50] text-[#FAF8F2] shrink-0">
                        {hideUserOtpAndBill ? 'OTP Locked' : `OTP: ${order.otp || '----'}`}
                      </span>
                      <span className="text-xs font-black text-[#1B2420] dark:text-[#FAF8F2]">
                        Order #{order.id}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase ${
                          order.status === 'CANCELLED'
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : order.status === 'COMPLETED'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {order.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#647369] dark:text-[#9BB2A6] font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[#176B50] dark:text-[#C6E56B]" />
                        {dateTimeStr}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Store className="w-3 h-3" />
                        {order.cafe || 'Campus Cafe'}
                      </span>
                      {order.user?.name && (
                        <span className="inline-flex items-center gap-1">
                          <User className="w-3 h-3" />
                          {order.user.name}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono font-black text-xs sm:text-sm text-[#176B50] dark:text-[#C6E56B] tabular-nums">
                      ₹{Number(order.total_amount || 0).toFixed(2)}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#647369] transition-transform duration-200 ${
                        isExpanded ? 'rotate-180 text-[#176B50] dark:text-[#C6E56B]' : ''
                      }`}
                    />
                  </div>
                </button>

                {isExpanded && (
                  <div className="px-3.5 pb-3.5 pt-2.5 border-t border-[#E8E2D2] dark:border-[#244B3F] space-y-2.5 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-[#647369] dark:text-[#9BB2A6]">
                      <div className="flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 shrink-0 text-[#176B50] dark:text-[#C6E56B]" />
                        <span>
                          Customer: <strong className="text-[#1B2420] dark:text-[#FAF8F2]">{order.user?.name || 'Guest'}</strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 shrink-0 text-[#176B50] dark:text-[#C6E56B]" />
                        <span>
                          Phone: <strong className="font-mono text-[#1B2420] dark:text-[#FAF8F2]">{order.user?.phone || 'N/A'}</strong>
                        </span>
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] space-y-1">
                      <div className="flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-wider text-[#647369] dark:text-[#9BB2A6]">
                        <Utensils className="w-3 h-3 text-[#176B50] dark:text-[#C6E56B]" />
                        <span>Ordered Items</span>
                      </div>
                      {(order.items || []).map((it, idx) => (
                        <div key={it.id || idx} className="flex justify-between text-[11.5px]">
                          <span className="font-semibold text-[#1B2420] dark:text-[#FAF8F2]">
                            {it.quantity || 1}x {it.item?.name || it.name || 'Item'}
                          </span>
                          <span className="font-mono font-bold text-[#176B50] dark:text-[#C6E56B]">
                            ₹{(Number(it.price_at_time || it.price || 0) * Number(it.quantity || 1)).toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] font-bold text-[#647369] dark:text-[#9BB2A6]">
                        Payment: {order.payment_method || 'UPI'} {isBulk ? '• Bulk Order' : '• Personal Order'}
                      </span>

                      {hideUserOtpAndBill ? (
                        <span className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[11px] font-black">
                          🔒 Pay 70% Balance to Unlock Invoice &amp; OTP
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setSelectedInvoiceOrder(order)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#176B50] hover:bg-[#123B32] text-white text-xs font-black shadow-xs transition-colors cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#C6E56B]" />
                          <span>View Invoice &amp; OTP</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {selectedInvoiceOrder && (
        <InvoiceModal
          order={selectedInvoiceOrder}
          isOpen={Boolean(selectedInvoiceOrder)}
          onClose={() => setSelectedInvoiceOrder(null)}
        />
      )}
    </div>
  );
}
