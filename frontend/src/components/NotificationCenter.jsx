import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCircle2,
  Clock,
  CreditCard,
  PackageCheck,
  AlertTriangle,
  Trash2,
  X
} from 'lucide-react';
import { useNotifications } from '../context/NotificationContext';

function getNotificationIcon(type) {
  switch (type) {
    case 'PAYMENT_SUCCESS':
      return <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
    case 'ORDER_READY':
      return <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
    case 'ORDER_PICKED_UP':
      return <PackageCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
    case 'BULK_BALANCE_REMINDER':
      return <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />;
    default:
      return <CheckCircle2 className="w-4 h-4 text-[#176B50] dark:text-[#C6E56B]" />;
  }
}

function formatNotifTime(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export default function NotificationCenter() {
  const navigate = useNavigate();
  const {
    notifications,
    hangingNotification,
    isNotificationOpen,
    setIsNotificationOpen,
    dismissHanging,
    markAllAsRead,
    deleteAllNotifications,
  } = useNotifications();

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Swipe-to-dismiss state for Samsung-style hanging top notification
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [swipeOutDir, setSwipeOutDir] = useState(null);
  const startXRef = useRef(0);

  useEffect(() => {
    setDragX(0);
    setIsDragging(false);
    setSwipeOutDir(null);
  }, [hangingNotification?.id]);

  // Mark notifications read when panel opens
  useEffect(() => {
    if (isNotificationOpen) {
      markAllAsRead();
      setShowDeleteConfirm(false);
    }
  }, [isNotificationOpen, markAllAsRead]);

  const handlePointerDown = (e) => {
    startXRef.current = e.clientX;
    setIsDragging(true);
  };

  const handlePointerMove = (e) => {
    if (!isDragging) return;
    setDragX(e.clientX - startXRef.current);
  };

  const handlePointerEnd = () => {
    if (!isDragging) return;
    setIsDragging(false);
    if (Math.abs(dragX) > 65) {
      const dir = dragX > 0 ? 'right' : 'left';
      setSwipeOutDir(dir);
      setTimeout(() => {
        dismissHanging();
        setDragX(0);
        setSwipeOutDir(null);
      }, 180);
    } else {
      setDragX(0);
    }
  };

  const handleNotificationClick = (notif) => {
    setIsNotificationOpen(false);
    if (notif?.isBulk) {
      navigate('/bulk-order');
    } else if (notif?.orderId) {
      navigate(`/orders/${notif.orderId}`);
    }
  };

  return (
    <>
      {/* Samsung-style Hanging Top Notification Banner (5s auto-dismiss, swipe left/right to vanish) */}
      {hangingNotification && (
        <div
          role="status"
          aria-live="polite"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          style={{
            transform:
              swipeOutDir === 'right'
                ? 'translateX(120%)'
                : swipeOutDir === 'left'
                ? 'translateX(-120%)'
                : `translateX(${dragX}px)`,
            opacity: swipeOutDir ? 0 : Math.max(0.25, 1 - Math.abs(dragX) / 220),
            transition: isDragging ? 'none' : 'transform 200ms ease-out, opacity 200ms ease-out',
            touchAction: 'pan-y',
          }}
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[80] w-[92vw] max-w-md cursor-grab active:cursor-grabbing select-none animate-toast-in"
        >
          <div
            onClick={() => {
              if (Math.abs(dragX) < 8) {
                dismissHanging();
                setIsNotificationOpen(true);
              }
            }}
            className="rounded-2xl bg-white/95 dark:bg-[#122B24]/95 backdrop-blur-md border border-[#E8E2D2] dark:border-[#244B3F] shadow-xl px-3.5 py-2.5 flex items-start gap-3"
          >
            <div className="w-8 h-8 rounded-xl bg-[#176B50]/12 dark:bg-[#176B50]/30 flex items-center justify-center shrink-0 mt-0.5">
              {getNotificationIcon(hangingNotification.type)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-[#1B2420] dark:text-[#FAF8F2] truncate">
                  {hangingNotification.title}
                </span>
                <span className="text-[10px] font-bold text-[#647369] dark:text-[#9BB2A6] shrink-0">
                  now
                </span>
              </div>
              <p className="text-[11px] font-medium text-[#54635A] dark:text-[#A5BCB0] line-clamp-2 mt-0.5 leading-snug">
                {hangingNotification.message}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Notification Center Modal / Drawer */}
      {isNotificationOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-xs flex items-start justify-end p-3 sm:p-5 animate-fade-in"
          onClick={() => setIsNotificationOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85dvh] mt-12 sm:mt-14"
          >
            {/* Header with Dustbin (Delete All) on top right */}
            <div className="px-4 py-3.5 border-b border-[#E8E2D2] dark:border-[#244B3F] flex items-center justify-between gap-2 bg-[#FAF8F2] dark:bg-[#0D211B]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[#176B50]/12 dark:bg-[#176B50]/30 text-[#176B50] dark:text-[#C6E56B] flex items-center justify-center">
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-[#1B2420] dark:text-[#FAF8F2]">
                    Notifications
                  </h2>
                  <p className="text-[10.5px] text-[#647369] dark:text-[#9BB2A6] font-medium">
                    Orders, payments &amp; bulk balance alerts
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    title="Delete all notifications"
                    aria-label="Delete all notifications"
                    className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsNotificationOpen(false)}
                  aria-label="Close notifications"
                  className="p-2 rounded-xl text-[#647369] hover:text-[#1B2420] dark:hover:text-[#FAF8F2] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Delete All Confirmation Box */}
            {showDeleteConfirm && (
              <div className="p-3.5 bg-rose-50 dark:bg-rose-950/50 border-b border-rose-200 dark:border-rose-900/60 space-y-2.5">
                <p className="text-xs font-bold text-rose-900 dark:text-rose-200">
                  Delete all notifications? This action cannot be undone.
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(false)}
                    className="px-3.5 py-1.5 rounded-xl bg-white dark:bg-[#18382F] border border-[#E8E2D2] dark:border-[#244B3F] text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#F4F0E6] cursor-pointer"
                  >
                    No
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteAllNotifications();
                      setShowDeleteConfirm(false);
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black shadow-xs cursor-pointer"
                  >
                    Yes, Delete All
                  </button>
                </div>
              </div>
            )}

            {/* Notifications List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {notifications.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <Bell className="w-8 h-8 text-[#9CA3AF] mx-auto opacity-60" />
                  <p className="text-xs font-bold text-[#647369] dark:text-[#9BB2A6]">
                    No notifications yet
                  </p>
                  <p className="text-[11px] text-[#647369]/80 dark:text-[#9BB2A6]/80">
                    Payment confirmations, pickup alerts, and bulk reminders appear here.
                  </p>
                </div>
              ) : (
                notifications.map((notif) => (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={() => handleNotificationClick(notif)}
                    className="w-full text-left p-3 rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] hover:bg-[#F1EDE2] dark:hover:bg-[#18382F] border border-[#E8E2D2] dark:border-[#244B3F] flex items-start gap-3 transition-colors cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] flex items-center justify-center shrink-0 mt-0.5">
                      {getNotificationIcon(notif.type)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black text-[#1B2420] dark:text-[#FAF8F2] truncate">
                          {notif.title}
                        </span>
                        <span className="text-[10px] font-semibold text-[#647369] dark:text-[#9BB2A6] shrink-0">
                          {formatNotifTime(notif.createdAt)}
                        </span>
                      </div>
                      <p className="text-[11px] font-medium text-[#54635A] dark:text-[#A5BCB0] mt-0.5 leading-snug">
                        {notif.message}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
