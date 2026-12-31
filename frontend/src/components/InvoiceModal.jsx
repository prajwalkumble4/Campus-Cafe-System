import React, { useEffect } from 'react';
import {
  Printer,
  X,
  Clock,
  Coffee,
  FileText,
  Receipt,
  MapPin
} from 'lucide-react';
import CafeSeal from './CafeSeal';
import { getBulkOtpState, getBulkOtpUnlockDateLabel } from '../utils/cafeTiming';

/**
 * Converts a number into Indian Rupees words.
 */
function numberToWordsINR(amount) {
  const num = Math.round(Number(amount) || 0);
  if (num === 0) return 'Zero Rupees Only';

  const a = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function inWords(n) {
    if (n < 20) return a[n];
    if (n < 100) return b[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + a[n % 10] : '');
    if (n < 1000) return a[Math.floor(n / 100)] + ' Hundred' + (n % 100 !== 0 ? ' and ' + inWords(n % 100) : '');
    if (n < 100000) return inWords(Math.floor(n / 1000)) + ' Thousand' + (n % 1000 !== 0 ? ' ' + inWords(n % 1000) : '');
    if (n < 10000000) return inWords(Math.floor(n / 100000)) + ' Lakh' + (n % 100000 !== 0 ? ' ' + inWords(n % 100000) : '');
    return inWords(Math.floor(n / 10000000)) + ' Crore' + (n % 10000000 !== 0 ? ' ' + inWords(n % 10000000) : '');
  }

  return `${inWords(num)} Rupees Only`;
}

export default function InvoiceModal({ order, isOpen, onClose }) {
  // Universal keyboard shortcuts: Esc to close, Ctrl+P / Cmd+P to print (for bulk orders only)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P')) {
        const isBulk = order?.order_type === 'BULK_EVENT' || order?.is_bulk;
        if (isBulk && order?.status === 'COMPLETED') {
          e.preventDefault();
          window.print();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, order]);

  if (!isOpen || !order) return null;

  const isBulk = order.order_type === 'BULK_EVENT' || order.is_bulk;
  const isCompleted = order.status === 'COMPLETED';
  const isPaid = isBulk
    ? (order.payment_status === 'FULLY_PAID' || Number(order.balance_due ?? 0) <= 0)
    : (order.payment_status === 'PAID' || isCompleted || order.payment_method === 'UPI');

  // Financial Calculations
  const grandTotal = Number(order.total_amount || 0);
  // 5% GST inclusive: CGST 2.5% + SGST 2.5%
  const totalGst = Number(((grandTotal * 5) / 105).toFixed(2));
  const cgstAmount = Number((totalGst / 2).toFixed(2));
  const sgstAmount = Number((totalGst - cgstAmount).toFixed(2));
  const taxableSubtotal = Number((grandTotal - totalGst).toFixed(2));

  const invoiceNumber =
    order.invoice_number ||
    `INV-CC-${new Date(order.created_at || Date.now()).getFullYear()}-${String(order.id).slice(-6)}`;
  const cafeName = order.cafe || 'Campus Cafe';
  const cafeGstin = order.cafe_gstin || '29AABCU9603R1ZM';

  const customCafeLoc = (() => {
    try {
      const stored = localStorage.getItem(`campus_cafe_location_${cafeName}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        return parsed.campus_address || parsed.location;
      }
    } catch {}
    return null;
  })();

  const cafeAddress =
    order.cafe_address || customCafeLoc || 'Centenary Block, Ground Floor, St. Agnes College (Autonomous), Mangaluru';

  const buyerName = order.user?.name || order.user_name || 'Campus Student / Faculty';
  const buyerId =
    order.user?.studentClass ||
    order.user?.collegeId ||
    order.user?.rollNo ||
    order.user_id ||
    'Registered Member';
  const buyerPhone = order.user?.phone || order.phone || 'N/A';
  const departmentName = order.department || order.user?.department || 'Academic Department';
  const eventTitle = order.event_title || (isBulk ? 'Institutional College Event' : 'Campus Food Order');

  const handlePrint = () => {
    window.print();
  };

  // Bulk orders strictly generate the official bill ONLY after the remaining 70% final payment is completed
  const isFinalSettled =
    order.payment_status === 'FULLY_PAID' ||
    (order.advance_paid !== undefined && Number(order.balance_due ?? 1) <= 0);
  if (isBulk && !isFinalSettled) {
    const remainingDue = Number(order.balance_due ?? Math.max(0, grandTotal - Number(order.advance_paid || 0)));
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fade-in pt-safe pb-safe">
        <div className="bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] rounded-3xl max-w-md w-full p-6 shadow-2xl text-[#1B2420] dark:text-[#FAF8F2] space-y-4">
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2.5 py-0.5 rounded-full border border-amber-500/20">
              Bulk Order #{order.id} • 30% Advance Paid
            </span>
            <h3 className="text-lg font-black mt-2">Official Bill Available After Final 70% Payment</h3>
            <p className="text-xs text-[#647369] dark:text-[#9BB2A6] mt-1.5 leading-relaxed font-medium">
              The official Institutional GST Bill with the certified Cafe Seal is generated strictly after the remaining
              70% balance (<strong className="font-mono text-[#176B50] dark:text-[#C6E56B]">₹{remainingDue.toFixed(2)}</strong>) is paid via UPI or Cash (OTP verified).
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#F4F0E6] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-[#647369] dark:text-[#9BB2A6]">Cafe:</span>
              <span className="font-bold">{cafeName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#647369] dark:text-[#9BB2A6]">Event:</span>
              <span className="font-bold">{eventTitle}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#647369] dark:text-[#9BB2A6]">Total Bill:</span>
              <span className="font-black text-[#1B2420] dark:text-[#FAF8F2]">₹{grandTotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-emerald-700 dark:text-emerald-400">30% Advance Paid:</span>
              <span className="font-black text-emerald-700 dark:text-emerald-400">₹{Number(order.advance_paid || 0).toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-amber-700 dark:text-amber-400">Remaining 70% Due:</span>
              <span className="font-black text-amber-700 dark:text-amber-400">₹{remainingDue.toFixed(2)}</span>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-full py-2.5 rounded-2xl bg-[#123B32] hover:bg-[#176B50] text-[#FAF8F2] font-black text-xs transition-colors cursor-pointer"
          >
            Understood
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 print:p-0 print:bg-white animate-fade-in pt-safe pb-safe">
      <div className="bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] rounded-3xl max-w-2xl sm:max-w-3xl w-full p-4 sm:p-7 shadow-2xl my-auto text-[#1B2420] dark:text-[#FAF8F2] max-h-[94dvh] overflow-y-auto print:border-none print:shadow-none print:p-2 print:max-w-none print:rounded-none print:max-h-none">
        
        {/* Top Action Bar (Hidden when printing) */}
        <div className="flex items-center justify-between pb-4 border-b border-[#E8E2D2] dark:border-[#244B3F] mb-5 print:hidden">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-2xl bg-[#176B50] text-[#FAF8F2] flex items-center justify-center shadow-xs">
              {isBulk ? <FileText className="w-5 h-5 text-[#C6E56B]" /> : <Receipt className="w-5 h-5 text-[#C6E56B]" />}
            </div>
            <div>
              <h2 className="text-base font-black tracking-tight text-[#1B2420] dark:text-[#FAF8F2]">
                {isBulk ? 'Institutional Event GST Invoice' : 'Personal Food Order Receipt'}
              </h2>
              <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6]">
                {isBulk
                  ? 'Official St. Agnes College Bill with Certified Cafe Seal for reimbursement'
                  : 'Saved permanently in your personal order history'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Print/PDF is strictly enabled ONLY for Bulk Orders as requested in Point 2 */}
            {isBulk && (
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#176B50] hover:bg-[#123B32] text-white text-xs font-black shadow-xs transition-all cursor-pointer active:scale-95"
                title="Print Official Bill or Save as PDF"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Bill</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-[#647369] hover:text-[#1B2420] dark:hover:text-[#FAF8F2] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
              aria-label="Close invoice"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ----------------- BULK ORDER INVOICE BODY (OFFICIAL GST BILL + CAFE SEAL) ----------------- */}
        {isBulk ? (
          <div id="printable-invoice" className="bg-white text-[#1B2420] p-4 sm:p-6 rounded-2xl border border-slate-200 print:border-none print:p-0">
            {/* Header Row */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b-2 border-[#123B32]">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-[#123B32] text-white flex items-center justify-center font-black">
                    <Coffee className="w-4 h-4 text-[#C6E56B]" />
                  </div>
                  <h1 className="text-xl font-black text-[#123B32] tracking-tight uppercase">
                    {cafeName}
                  </h1>
                </div>
                <p className="text-xs font-bold text-slate-700">
                  St. Agnes College (Autonomous) Campus Food & Catering Services
                </p>
                <p className="text-[11px] text-slate-600 max-w-sm leading-snug">
                  {cafeAddress}
                </p>
                <div className="pt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono font-bold text-slate-700">
                  <span>GSTIN: {cafeGstin}</span>
                  <span>FSSAI: 21223005000412</span>
                </div>
              </div>

              <div className="sm:text-right space-y-1 bg-slate-50 sm:bg-transparent p-3 sm:p-0 rounded-xl">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#123B32] text-white text-[10px] font-black uppercase tracking-wider">
                  Tax Invoice / Bill of Supply
                </span>
                <p className="text-xs font-mono font-black text-slate-900 mt-1">
                  Invoice No: {invoiceNumber}
                </p>
                <p className="text-xs text-slate-600">
                  Date &amp; Time:{' '}
                  <span className="font-bold">
                    {new Date(order.created_at || Date.now()).toLocaleString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </p>
                <p className="text-xs text-slate-600">
                  Order ID: <span className="font-mono font-bold">#{order.id}</span>
                </p>
              </div>
            </div>

            {/* Billed To / Department / Event Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-4 border-b border-slate-200 text-xs">
              <div>
                <p className="font-black text-slate-500 uppercase tracking-wider text-[10px]">
                  Billed To / Authorized Representative:
                </p>
                <p className="font-black text-slate-900 text-sm mt-0.5">{buyerName}</p>
                <p className="text-slate-700 font-bold">College ID / Reg No: {buyerId}</p>
                <p className="text-slate-700">Contact Number: {buyerPhone}</p>
                <p className="text-slate-700">Department: {departmentName}</p>
              </div>

              <div className="sm:text-right space-y-1">
                <p className="font-black text-slate-500 uppercase tracking-wider text-[10px]">
                  Institutional Purpose:
                </p>
                <p className="font-black text-[#176B50] text-sm mt-0.5">{eventTitle}</p>
                {order.event_time && (
                  <p className="text-slate-700 font-semibold">Scheduled Handover: {order.event_time}</p>
                )}
                <p className="text-slate-700 font-bold">
                  Payment Status:{' '}
                  <span className="text-emerald-700 uppercase font-black">
                    {isBulk
                      ? order.payment_status === 'FULLY_PAID' || Number(order.balance_due || 0) <= 0
                        ? '100% PAID & VERIFIED'
                        : order.payment_status === 'CASH_BALANCE_PENDING'
                        ? '30% UPI PAID • 70% CASH PENDING OTP'
                        : '30% UPI PAID • 70% BALANCE DUE'
                      : isPaid
                      ? 'PAID & VERIFIED'
                      : 'PENDING'}
                  </span>
                </p>
                <p className="text-slate-700 font-bold">
                  Generated OTP:{' '}
                  <span className="font-mono font-black text-[#123B32]">
                    {order.otp || 'N/A'}
                  </span>
                  {getBulkOtpState(order.bulk_event_date) === 'EXPIRED' && (
                    <span className="ml-1 text-[10px] text-rose-600 font-bold">(Expired)</span>
                  )}
                  {getBulkOtpState(order.bulk_event_date) === 'LOCKED' && (
                    <span className="ml-1 text-[10px] text-amber-700 font-bold">
                      (Unlocks {getBulkOtpUnlockDateLabel(order.bulk_event_date)})
                    </span>
                  )}
                </p>
                <p className="text-slate-700 font-bold">
                  Payment Mode:{' '}
                  <span className="text-slate-900 font-black">
                    {isBulk
                      ? `30% Advance: Online UPI | 70% Final: ${
                          order.payment_status === 'FULLY_PAID' || Number(order.balance_due || 0) <= 0
                            ? order.balance_payment_method === 'CASH'
                              ? 'Cash (Verified via OTP)'
                              : 'Online UPI'
                            : order.payment_status === 'CASH_BALANCE_PENDING'
                            ? 'Cash (Pending OTP Verification)'
                            : 'Pending (UPI / Cash)'
                        }`
                      : order.payment_method === 'CASH'
                      ? 'Cash on Pickup'
                      : 'Online UPI'}
                  </span>
                </p>
              </div>
            </div>

            {/* Items Table with Full Item Names, Quantities & GST */}
            <div className="py-4">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-slate-300 text-slate-700 font-black uppercase text-[10px] tracking-wider">
                    <th className="py-2 w-8 text-center">#</th>
                    <th className="py-2">Item Description</th>
                    <th className="py-2 text-center w-16">HSN/SAC</th>
                    <th className="py-2 text-center w-14">Qty</th>
                    <th className="py-2 text-right w-20">Unit Rate</th>
                    <th className="py-2 text-right w-24">Amount (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(order.items || []).map((it, idx) => {
                    const name = it.item?.name || it.name || 'Food Item';
                    const qty = Number(it.quantity || 1);
                    const price = Number(it.price_at_time || it.price || 0);
                    const total = qty * price;
                    return (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="py-2.5 text-center font-mono text-slate-500">{idx + 1}</td>
                        <td className="py-2.5 font-bold text-slate-900">{name}</td>
                        <td className="py-2.5 text-center font-mono text-slate-500">996331</td>
                        <td className="py-2.5 text-center font-black">{qty}</td>
                        <td className="py-2.5 text-right font-mono">₹{price.toFixed(2)}</td>
                        <td className="py-2.5 text-right font-mono font-bold">₹{total.toFixed(2)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Financial Summary & Bottom-Right Official Cafe Seal */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-6 pt-4 border-t-2 border-slate-200">
              {/* Left Side: Amount in Words & College Authority Disclaimer */}
              <div className="space-y-3 flex-1">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Amount Chargeable (in words):
                  </p>
                  <p className="text-xs font-bold text-slate-800 italic mt-0.5">
                    {numberToWordsINR(grandTotal)}
                  </p>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 max-w-sm text-[10px] text-slate-600 leading-snug">
                  <p className="font-bold text-slate-800">College Administration Reimbursement Note:</p>
                  <p>
                    Certified official tax voucher issued for institutional events and official faculty functions.
                    Verified in Campus Cafe System records.
                  </p>
                </div>
              </div>

              {/* Right Side: Tax Calculation & Official Cafe Seal Stamp */}
              <div className="w-full sm:w-72 space-y-3">
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600 font-medium">
                    <span>Taxable Subtotal:</span>
                    <span className="font-mono">₹{taxableSubtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600 font-medium">
                    <span>Central GST (CGST @ 2.5%):</span>
                    <span className="font-mono">₹{cgstAmount.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600 font-medium">
                    <span>State GST (SGST @ 2.5%):</span>
                    <span className="font-mono">₹{sgstAmount.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-[#176B50] font-bold">
                    <span>Total GST (5%):</span>
                    <span className="font-mono">₹{totalGst.toFixed(2)}</span>
                  </div>
                  {Number(order.discount_amount || 0) > 0 && (
                    <div className="flex justify-between text-emerald-700 font-bold">
                      <span>Bulk Order Discount ({order.discount_percent || 0}%):</span>
                      <span className="font-mono">-₹{Number(order.discount_amount).toFixed(2)}</span>
                    </div>
                  )}
                  <div className="pt-2 border-t-2 border-[#123B32] flex justify-between items-baseline">
                    <span className="text-sm font-black text-slate-900 uppercase">Grand Total (INR):</span>
                    <span className="text-xl font-black text-[#123B32] font-mono">
                      ₹{grandTotal.toFixed(2)}
                    </span>
                  </div>
                  {Number(order.advance_paid || 0) > 0 && (
                    <div className="pt-1.5 space-y-1 text-xs">
                      <div className="flex justify-between text-emerald-700 font-bold">
                        <span>30% Advance Paid (Confirmed):</span>
                        <span className="font-mono">₹{Number(order.advance_paid).toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-amber-700 font-bold">
                        <span>Balance Due on Order Day:</span>
                        <span className="font-mono">
                          ₹{Number(order.balance_due ?? Math.max(0, grandTotal - Number(order.advance_paid))).toFixed(2)}
                        </span>
                      </div>
                      {order.bulk_event_date && (
                        <div className="flex justify-between text-slate-600 font-semibold">
                          <span>Scheduled Event Date:</span>
                          <span className="font-mono">{order.bulk_event_date}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* OFFICIAL SEAL OF THE RESPECTIVE CAFE (Bottom Right - No Official Signatures) */}
                <div className="pt-4 flex justify-end">
                  <CafeSeal cafeName={cafeName} orderId={order.id} date={order.created_at} />
                </div>
              </div>
            </div>

            {/* Footer Note */}
            <div className="mt-6 pt-3 border-t border-slate-200 text-center text-[10px] text-slate-500">
              {cafeName} • Campus Cafe System • Official Digital Tax Invoice
            </div>
          </div>
        ) : (
          /* ----------------- PERSONAL ORDER BASIC RECEIPT (NO SIGNATURES, NO PRINT PDF) ----------------- */
          <div className="bg-[#FAF8F2] dark:bg-[#0D211B] p-5 sm:p-6 rounded-2xl border border-[#E8E2D2] dark:border-[#244B3F] space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E8E2D2] dark:border-[#244B3F]">
              <div className="flex items-center gap-2">
                <Coffee className="w-5 h-5 text-[#176B50] dark:text-[#C6E56B] shrink-0" />
                <div>
                  <h3 className="text-base font-black text-[#1B2420] dark:text-[#FAF8F2] uppercase">
                    {cafeName}
                  </h3>
                  <div className="flex items-center gap-1 text-[11px] font-bold text-[#176B50] dark:text-[#C6E56B] mt-0.5">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span>{cafeAddress}</span>
                  </div>
                </div>
              </div>
              <span className="text-xs font-mono font-bold text-[#647369] dark:text-[#9BB2A6]">
                Order #{order.id}
              </span>
            </div>

            {/* Customer & Timestamp Info */}
            <div className="flex flex-wrap justify-between gap-2 text-xs">
              <div>
                <span className="text-[#647369] dark:text-[#9BB2A6]">Customer: </span>
                <strong className="text-[#1B2420] dark:text-[#FAF8F2]">{buyerName}</strong>
              </div>
              <div>
                <span className="text-[#647369] dark:text-[#9BB2A6]">Date &amp; Time: </span>
                <strong className="text-[#1B2420] dark:text-[#FAF8F2]">
                  {new Date(order.created_at || Date.now()).toLocaleString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </strong>
              </div>
            </div>

            {/* Mandatory Generated Pickup OTP */}
            <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#176B50]/10 dark:bg-[#176B50]/25 border border-[#176B50]/30 text-xs">
              <span className="font-bold text-[#176B50] dark:text-[#C6E56B]">Generated Pickup OTP:</span>
              <span className="font-mono text-base font-black tracking-widest text-[#123B32] dark:text-[#C6E56B]">
                {order.otp || 'N/A'}
              </span>
            </div>

            {/* Simple Items List */}
            <div className="divide-y divide-[#E8E2D2]/60 dark:divide-[#244B3F]/60 text-xs">
              {(order.items || []).map((it, idx) => {
                const name = it.item?.name || it.name || 'Item';
                const qty = it.quantity || 1;
                const price = it.price_at_time || it.price || 0;
                return (
                  <div key={idx} className="py-2 flex justify-between items-center">
                    <div>
                      <span className="font-bold text-[#1B2420] dark:text-[#FAF8F2]">{name}</span>
                      <span className="text-[#647369] dark:text-[#9BB2A6] ml-2">x{qty} @ ₹{price}</span>
                    </div>
                    <span className="font-mono font-bold text-[#176B50] dark:text-[#C6E56B]">
                      ₹{(qty * price).toFixed(2)}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Grand Total & Payment Method */}
            <div className="pt-3 border-t-2 border-[#123B32] dark:border-[#C6E56B] flex justify-between items-baseline">
              <span className="text-sm font-black uppercase text-[#1B2420] dark:text-[#FAF8F2]">Total Paid:</span>
              <span className="text-2xl font-black text-[#176B50] dark:text-[#C6E56B] font-mono">
                ₹{grandTotal.toFixed(2)}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs pt-2">
              <span className="text-[#647369] dark:text-[#9BB2A6]">Payment Mode:</span>
              <span className="font-black text-[#176B50] dark:text-[#C6E56B]">
                {order.payment_method === 'CASH' ? 'Cash at Counter' : 'Instant UPI'} ({isPaid ? 'Paid' : 'Pending'})
              </span>
            </div>

            <div className="p-3 rounded-xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] text-center">
              <p className="text-[10.5px] text-[#647369] dark:text-[#9BB2A6] font-medium">
                Receipt saved permanently in your Campus Cafe account. Check anytime under My Orders to calculate expenses.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
