/**
 * Revenue helpers for calculating collected revenue across personal and bulk orders.
 * Ensures confirmed bulk order advance bookings (30% UPI) are included in revenue,
 * while accurately accounting for 70% balance settlements and refunded cancellations.
 */

export function getOrderCollectedRevenue(order) {
  if (!order) return 0;
  const total = Number(order.total_amount) || 0;
  const isBulk = order.order_type === 'BULK_EVENT' || Boolean(order.is_bulk);

  if (!isBulk) {
    return order.status === 'CANCELLED' ? 0 : total;
  }

  const advPaid = Number(order.advance_paid ?? total * 0.3) || 0;
  const balDue = Number(order.balance_due ?? Math.max(0, total - advPaid)) || 0;
  const isFullyPaid =
    order.payment_status === 'FULLY_PAID' ||
    (order.status === 'COMPLETED' && balDue <= 0);

  if (order.status === 'CANCELLED') {
    if (order.refund_status === 'PAID') {
      const refunded = Number(order.refund_amount ?? advPaid) || 0;
      return Math.max(0, advPaid - refunded);
    }
    return advPaid;
  }

  return isFullyPaid ? total : advPaid;
}

export function getBulkAdvanceCollected(order) {
  if (!order) return 0;
  const isBulk = order.order_type === 'BULK_EVENT' || Boolean(order.is_bulk);
  if (!isBulk) return 0;

  const total = Number(order.total_amount) || 0;
  const advPaid = Number(order.advance_paid ?? total * 0.3) || 0;

  if (order.status === 'CANCELLED' && order.refund_status === 'PAID') {
    const refunded = Number(order.refund_amount ?? advPaid) || 0;
    return Math.max(0, advPaid - refunded);
  }

  return advPaid;
}

export function getOrderPaymentBreakdown(order) {
  const collected = getOrderCollectedRevenue(order);
  if (collected <= 0) return { upi: 0, cash: 0 };

  const isBulk = order.order_type === 'BULK_EVENT' || Boolean(order.is_bulk);
  if (!isBulk) {
    return (order.payment_method || 'CASH') === 'CASH'
      ? { upi: 0, cash: collected }
      : { upi: collected, cash: 0 };
  }

  const total = Number(order.total_amount) || 0;
  const advPaid = Math.min(collected, Number(order.advance_paid ?? total * 0.3) || 0);
  const remainingCollected = Math.max(0, collected - advPaid);

  if (remainingCollected > 0 && order.balance_payment_method === 'CASH') {
    return { upi: advPaid, cash: remainingCollected };
  }

  return { upi: collected, cash: 0 };
}

/**
 * Business-standard tiered bulk discount based on total units and order subtotal.
 * Preserves confidential Cafe Owner profit margins while giving fair bulk savings to users.
 */
export function calculateBulkDiscount(grossSubtotal, totalUnits = 0) {
  const gross = Number(grossSubtotal) || 0;
  const units = Number(totalUnits) || 0;
  if (gross <= 0 || units < 30) {
    return { discountPercent: 0, discountAmount: 0, netTotal: Math.round(gross * 100) / 100 };
  }

  let discountPercent = 5;
  if (units >= 250 && gross >= 15000) {
    discountPercent = 12;
  } else if (units >= 250 || gross >= 15000) {
    discountPercent = 10;
  } else if (units >= 100 || gross >= 5000) {
    discountPercent = 8;
  }

  const discountAmount = Math.round(gross * (discountPercent / 100) * 100) / 100;
  const netTotal = Math.max(0, Math.round((gross - discountAmount) * 100) / 100);
  return { discountPercent, discountAmount, netTotal };
}

