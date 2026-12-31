import { apiRequest } from './client';
import {
  saveOrderToFirestore,
  fetchOrdersFromFirestore,
  decrementItemStocksInFirestore,
  fetchItemsFromFirestore,
} from '../services/cafeSyncService';

/**
 * Builds user isolation headers ensuring order requests are strictly bound
 * to the authenticated student/faculty session.
 */
function getUserHeaders(explicitUser = null) {
  let user = explicitUser;
  if (!user && typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem('campus_cafe_user');
      if (saved) user = JSON.parse(saved);
    } catch {}
  }
  const headers = {};
  if (user) {
    const uid = user.uid || user.id;
    if (uid) headers['X-User-Id'] = String(uid);
    if (user.email) headers['X-User-Email'] = user.email;
    if (user.username) headers['X-User-Username'] = user.username;
  }
  return headers;
}

export const ordersApi = {
  /**
   * STRICT SERVER-SIDE MATH:
   * Only sends [{ item_id, quantity }] and payment_method.
   * Total is calculated strictly by the server / offline engine from current item prices.
   * Supports extraDetails for College Event Bulk Orders.
   */
  createOrder: async (items, paymentMethod = 'CASH', extraDetails = {}, explicitUser = null) => {
    try {
      await fetchItemsFromFirestore();
    } catch {}
    const payload = {
      items: items.map((i) => {
        const rawId = i.item_id || i.id;
        const numId = Number(rawId);
        return {
          item_id: !isNaN(numId) && String(numId) === String(rawId).trim() ? numId : rawId,
          quantity: Number(i.quantity),
        };
      }),
      payment_method: paymentMethod,
      ...extraDetails,
    };
    const createdOrder = await apiRequest('/orders/', {
      method: 'POST',
      headers: getUserHeaders(explicitUser),
      body: JSON.stringify(payload),
    });
    try {
      await saveOrderToFirestore(createdOrder);
    } catch (e) {
      console.warn('Firestore saveOrder sync warning:', e);
    }
    // Atomically decrement ordered item stock in Cloud Firestore in real time for all users & cafe owners
    try {
      await decrementItemStocksInFirestore(
        createdOrder?.items || payload.items,
        createdOrder?.cafe || extraDetails?.cafe
      );
    } catch (e) {
      console.warn('Firestore stock sync warning:', e);
    }
    return createdOrder;
  },

  getMyOrders: async (explicitUser = null) => {
    try {
      await fetchOrdersFromFirestore();
    } catch {}
    return apiRequest('/orders/my-orders', {
      method: 'GET',
      headers: getUserHeaders(explicitUser),
    });
  },

  getOrderById: async (orderId, explicitUser = null) => {
    try {
      await fetchOrdersFromFirestore();
    } catch {}
    return apiRequest(`/orders/${orderId}`, {
      method: 'GET',
      headers: getUserHeaders(explicitUser),
    });
  },

  getAllOrdersAdmin: async () => {
    try {
      return await fetchOrdersFromFirestore();
    } catch {
      return apiRequest('/orders/all', { method: 'GET' });
    }
  },

  getAllOrders: async () => {
    try {
      return await fetchOrdersFromFirestore();
    } catch {
      return apiRequest('/orders/all', { method: 'GET' });
    }
  },

  updateOrderStatus: async (orderId, newStatus, extraFields = null) => {
    const res = await apiRequest(`/orders/${orderId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status: newStatus, ...(extraFields ? { extraFields } : {}) }),
    });
    try {
      await saveOrderToFirestore(res);
    } catch {}
    return res;
  },

  submitBulkRefundUpi: async (orderId, refundUpiId) => {
    const res = await apiRequest(`/orders/${orderId}/bulk-refund`, {
      method: 'PUT',
      body: JSON.stringify({ action: 'SUBMIT_UPI', refund_upi_id: String(refundUpiId || '').trim() }),
    });
    try {
      await saveOrderToFirestore(res);
    } catch {}
    return res;
  },

  markBulkRefundPaid: async (orderId, refundTxnId = '') => {
    const res = await apiRequest(`/orders/${orderId}/bulk-refund`, {
      method: 'PUT',
      body: JSON.stringify({ action: 'MARK_PAID', refund_txn_id: refundTxnId }),
    });
    try {
      await saveOrderToFirestore(res);
    } catch {}
    return res;
  },

  completeBulkBalancePayment: async (orderId, paymentMethod = 'UPI', action = 'CONFIRM_PAID') => {
    const res = await apiRequest(`/orders/${orderId}/bulk-balance`, {
      method: 'PUT',
      body: JSON.stringify({ payment_method: paymentMethod, action }),
    });
    try {
      await saveOrderToFirestore(res);
    } catch {}
    return res;
  },

  verifyOtp: async (otp) => {
    try {
      await fetchOrdersFromFirestore();
    } catch {}
    const res = await apiRequest('/orders/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ otp: String(otp).trim() }),
    });
    if (res?.order) {
      try {
        await saveOrderToFirestore(res.order);
      } catch {}
    }
    return res;
  },

  completeHandover: async (orderId) => {
    const res = await apiRequest(`/orders/${orderId}/complete-handover`, {
      method: 'POST',
    });
    if (res?.order) {
      try {
        await saveOrderToFirestore(res.order);
      } catch {}
    }
    return res;
  },
};
