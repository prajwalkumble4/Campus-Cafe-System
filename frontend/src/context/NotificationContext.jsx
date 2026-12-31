import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from './AuthContext';
import { subscribeToOrders } from '../services/cafeSyncService';

const NotificationContext = createContext(null);

const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

function getLocalYmd(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getUserKey(user) {
  if (!user) return '';
  return String(user.uid || user.id || user.email || user.username || '')
    .trim()
    .toLowerCase();
}

function orderBelongsToUser(order, user) {
  if (!order || !user) return false;
  const matchId = user.id && order.user_id && String(order.user_id) === String(user.id);
  const matchUid = user.uid && order.user_id && String(order.user_id) === String(user.uid);
  const matchOrderUid = user.uid && order.user?.uid && String(order.user.uid) === String(user.uid);
  const matchOrderId = user.id && order.user?.id && String(order.user.id) === String(user.id);
  const matchEmail =
    user.email &&
    order.user?.email &&
    user.email.trim().toLowerCase() === order.user.email.trim().toLowerCase();
  const matchUsername =
    user.username &&
    order.user?.username &&
    user.username.trim().toLowerCase() === order.user.username.trim().toLowerCase();
  return Boolean(matchId || matchUid || matchOrderUid || matchOrderId || matchEmail || matchUsername);
}

export function NotificationProvider({ children }) {
  const { user } = useAuth();
  const userKey = getUserKey(user);

  const [notifications, setNotifications] = useState([]);
  const [hangingNotification, setHangingNotification] = useState(null);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);

  const hangingTimerRef = useRef(null);
  const liveOrdersRef = useRef([]);

  // Load persisted notifications for current user
  useEffect(() => {
    if (!userKey) {
      setNotifications([]);
      setHangingNotification(null);
      return;
    }
    try {
      const raw = localStorage.getItem(`campus_cafe_notifications_${userKey}`);
      const parsed = raw ? JSON.parse(raw) : [];
      setNotifications(Array.isArray(parsed) ? parsed : []);
    } catch {
      setNotifications([]);
    }
  }, [userKey]);

  const persistNotifications = useCallback(
    (nextList) => {
      if (!userKey) return;
      try {
        localStorage.setItem(`campus_cafe_notifications_${userKey}`, JSON.stringify(nextList.slice(0, 80)));
      } catch {}
    },
    [userKey]
  );

  const dismissHanging = useCallback(() => {
    if (hangingTimerRef.current) {
      clearTimeout(hangingTimerRef.current);
      hangingTimerRef.current = null;
    }
    setHangingNotification(null);
  }, []);

  const addNotification = useCallback(
    ({ type = 'INFO', title, message, orderId = null, isBulk = false }) => {
      if (!userKey || !title || !message) return;

      const newEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type,
        title,
        message,
        orderId,
        isBulk,
        createdAt: new Date().toISOString(),
        read: false,
      };

      setNotifications((prev) => {
        // Avoid duplicate identical notifications within 15 seconds (except reminders)
        const nowMs = Date.now();
        const isDuplicate =
          type !== 'BULK_BALANCE_REMINDER' &&
          prev.some(
            (item) =>
              item.type === type &&
              String(item.orderId || '') === String(orderId || '') &&
              item.title === title &&
              nowMs - new Date(item.createdAt).getTime() < 15000
          );
        if (isDuplicate) return prev;
        const updated = [newEntry, ...prev].slice(0, 80);
        persistNotifications(updated);
        return updated;
      });

      setHangingNotification(newEntry);
      if (hangingTimerRef.current) clearTimeout(hangingTimerRef.current);
      hangingTimerRef.current = setTimeout(() => {
        setHangingNotification(null);
      }, 5000);
    },
    [userKey, persistNotifications]
  );

  // Listen to immediate UI notification events (UPI payment, order placement, etc.)
  useEffect(() => {
    const handlePush = (e) => {
      if (e?.detail) {
        addNotification(e.detail);
      }
    };
    window.addEventListener('campus_cafe_push_notification', handlePush);
    return () => window.removeEventListener('campus_cafe_push_notification', handlePush);
  }, [addNotification]);

  // Check overdue 70% bulk order balances every 2 hours once event date has passed
  const checkOverdueBulkReminders = useCallback(
    (ordersList) => {
      if (!userKey || !Array.isArray(ordersList) || ordersList.length === 0) return;
      const todayYmd = getLocalYmd(new Date());
      const reminderKey = `campus_cafe_bulk_reminders_${userKey}`;
      let reminderMap = {};
      try {
        reminderMap = JSON.parse(localStorage.getItem(reminderKey) || '{}') || {};
      } catch {
        reminderMap = {};
      }

      let changed = false;
      const nowMs = Date.now();

      for (const order of ordersList) {
        const isBulk = Boolean(order.is_bulk || order.order_type === 'BULK_EVENT');
        if (!isBulk || order.status === 'CANCELLED') continue;
        const balDue = Number(order.balance_due ?? 0);
        if (order.payment_status === 'FULLY_PAID' || balDue <= 0) continue;
        if (!order.bulk_event_date || todayYmd <= order.bulk_event_date) continue;

        const lastReminded = Number(reminderMap[order.id] || 0);
        if (nowMs - lastReminded >= TWO_HOURS_MS) {
          addNotification({
            type: 'BULK_BALANCE_REMINDER',
            title: 'Pending 70% Bulk Balance',
            message: `Reminder: Remaining ₹${balDue.toFixed(2)} for Bulk Order #${order.id} (Event: ${order.bulk_event_date}) is overdue. Please pay online.`,
            orderId: order.id,
            isBulk: true,
          });
          reminderMap[order.id] = nowMs;
          changed = true;
        }
      }

      if (changed) {
        try {
          localStorage.setItem(reminderKey, JSON.stringify(reminderMap));
        } catch {}
      }
    },
    [userKey, addNotification]
  );

  // Subscribe to live orders to detect status transitions (Confirmed, Ready for Pickup, Picked Up)
  useEffect(() => {
    if (!user || !userKey || user.role === 'ADMIN' || user.role === 'OWNER') return;

    const statusCacheKey = `campus_cafe_order_states_${userKey}`;

    const unsub = subscribeToOrders((allOrders) => {
      if (!Array.isArray(allOrders)) return;
      const myOrders = allOrders.filter((o) => orderBelongsToUser(o, user));
      liveOrdersRef.current = myOrders;

      let knownStates = {};
      let isFirstSeed = false;
      try {
        const raw = localStorage.getItem(statusCacheKey);
        if (raw) {
          knownStates = JSON.parse(raw) || {};
        } else {
          isFirstSeed = true;
        }
      } catch {
        knownStates = {};
      }

      let updated = false;

      for (const order of myOrders) {
        const oid = String(order.id);
        const prevStatus = knownStates[oid];
        const currStatus = order.status;

        if (!isFirstSeed && prevStatus !== currStatus) {
          const isBulk = Boolean(order.is_bulk || order.order_type === 'BULK_EVENT');
          if (currStatus === 'PREPARING' && !prevStatus) {
            addNotification({
              type: 'ORDER_CONFIRMED',
              title: isBulk ? 'Bulk Order Confirmed' : 'Order Confirmed',
              message: `Order #${oid} confirmed at ${order.cafe || 'Campus Cafe'}.`,
              orderId: oid,
              isBulk,
            });
          } else if (currStatus === 'READY_FOR_PICKUP') {
            addNotification({
              type: 'ORDER_READY',
              title: 'Order Ready for Pickup',
              message: `Order #${oid} is ready for pickup!${order.otp ? ` OTP: ${order.otp}` : ''}`,
              orderId: oid,
              isBulk,
            });
          } else if (currStatus === 'COMPLETED') {
            addNotification({
              type: 'ORDER_PICKED_UP',
              title: 'Order Picked Up Successfully',
              message: `Order #${oid} picked up successfully from ${order.cafe || 'Campus Cafe'}.`,
              orderId: oid,
              isBulk,
            });
          } else if (currStatus === 'CANCELLED' && order.auto_cancelled_cash_1h) {
            addNotification({
              type: 'ORDER_CANCELLED',
              title: 'Cash Order Cancelled Automatically',
              message: `Order #${oid} at ${order.cafe || 'Campus Cafe'} has been cancelled automatically as you didn't collect the order within 1 hour.`,
              orderId: oid,
              isBulk: false,
            });
          }
        }

        if (prevStatus !== currStatus) {
          knownStates[oid] = currStatus;
          updated = true;
        }

        const refundKey = `refund_${oid}`;
        const prevRefund = knownStates[refundKey];
        const currRefund = order.refund_status || '';
        if (!isFirstSeed && currRefund === 'PAID' && prevRefund !== 'PAID') {
          addNotification({
            type: 'PAYMENT_SUCCESS',
            title: 'Bulk Order Refund Paid',
            message: `Refund of ₹${Number(order.refund_amount ?? Number(order.total_amount || 0) * 0.3).toFixed(2)} for Bulk Order #${oid} has been paid to ${order.refund_upi_id || 'your UPI ID'}.`,
            orderId: oid,
            isBulk: true,
          });
        }
        if (prevRefund !== currRefund) {
          knownStates[refundKey] = currRefund;
          updated = true;
        }
      }

      if (updated || isFirstSeed) {
        try {
          localStorage.setItem(statusCacheKey, JSON.stringify(knownStates));
        } catch {}
      }

      checkOverdueBulkReminders(myOrders);
    });

    // Periodically check overdue 2-hour bulk reminders while user keeps the app open
    const reminderInterval = setInterval(() => {
      checkOverdueBulkReminders(liveOrdersRef.current);
    }, 60 * 1000);

    return () => {
      if (typeof unsub === 'function') unsub();
      clearInterval(reminderInterval);
    };
  }, [user, userKey, addNotification, checkOverdueBulkReminders]);

  const markAllAsRead = useCallback(() => {
    setNotifications((prev) => {
      const next = prev.map((n) => (n.read ? n : { ...n, read: true }));
      persistNotifications(next);
      return next;
    });
  }, [persistNotifications]);

  const deleteAllNotifications = useCallback(() => {
    setNotifications([]);
    dismissHanging();
    if (userKey) {
      try {
        localStorage.removeItem(`campus_cafe_notifications_${userKey}`);
      } catch {}
    }
  }, [userKey, dismissHanging]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        hangingNotification,
        isNotificationOpen,
        setIsNotificationOpen,
        addNotification,
        dismissHanging,
        markAllAsRead,
        deleteAllNotifications,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return ctx;
}
