import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ShoppingBag,
  LogOut,
  Clock,
  Sparkles,
  Store,
  Crown,
  GraduationCap,
  Utensils,
  Download,
  Settings,
  Bell
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useNotifications } from '../context/NotificationContext';
import { ordersApi } from '../api/orders';
import { itemsApi } from '../api/items';
import LogoutModal from './LogoutModal';

export default function Navbar() {
  const { user, isAdmin, isOwner, logout } = useAuth();
  const { totalItemsCount, setIsCartOpen } = useCart();
  const { unreadCount, setIsNotificationOpen } = useNotifications();
  const location = useLocation();
  const navigate = useNavigate();

  const [activeOrders, setActiveOrders] = useState([]);
  const [bookedBulkCount, setBookedBulkCount] = useState(0);
  const [cafeName, setCafeName] = useState(() => localStorage.getItem('campus_cafe_name') || 'Campus Cafe');
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const userMenuRef = useRef(null);

  // PWA Install Prompt State & Event Listeners
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isAppInstalled, setIsAppInstalled] = useState(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    );
  });

  useEffect(() => {
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsAppInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  // Close user dropdown on outside click or route change
  useEffect(() => {
    setIsUserMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setIsUserMenuOpen(false);
      }
    };
    if (isUserMenuOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isUserMenuOpen]);

  // Esc to close user menu
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (isUserMenuOpen) setIsUserMenuOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isUserMenuOpen]);

  // Sync dynamic Cafe Name
  useEffect(() => {
    const fetchName = async () => {
      try {
        const name = await itemsApi.getCafeName();
        if (name) setCafeName(name);
      } catch {
        // quiet fallback
      }
    };
    fetchName();

    const handleStorage = () => {
      const stored = localStorage.getItem('campus_cafe_name');
      if (stored) setCafeName(stored);
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Poll student's active orders every 8s
  useEffect(() => {
    if (!user || user.role === 'ADMIN' || user.role === 'OWNER') {
      setActiveOrders([]);
      return;
    }

    let isSubscribed = true;
    const checkActiveOrders = async () => {
      try {
        const orders = await ordersApi.getMyOrders(user);
        if (!isSubscribed) return;
        const safeOrders = Array.isArray(orders) ? orders : [];
        const belongsToUser = (o) => {
          const matchId = user.id && o.user_id && String(o.user_id) === String(user.id);
          const matchUid = user.uid && o.user_id && String(o.user_id) === String(user.uid);
          const matchOrderUid = user.uid && o.user?.uid && String(o.user.uid) === String(user.uid);
          const matchOrderId = user.id && o.user?.id && String(o.user.id) === String(user.id);
          const matchEmail = user.email && o.user?.email && user.email.trim().toLowerCase() === o.user.email.trim().toLowerCase();
          const matchUsername = user.username && o.user?.username && user.username.trim().toLowerCase() === o.user.username.trim().toLowerCase();
          return Boolean(matchId || matchUid || matchOrderUid || matchOrderId || matchEmail || matchUsername);
        };

        const active = safeOrders.filter((o) => {
          if (o.is_bulk || o.order_type === 'BULK_EVENT') return false;
          const isStatusActive = o.status === 'PREPARING' || o.status === 'READY_FOR_PICKUP';
          return isStatusActive && belongsToUser(o);
        });
        const myBookedBulk = safeOrders.filter(
          (o) => (o.is_bulk || o.order_type === 'BULK_EVENT') && o.status !== 'CANCELLED' && belongsToUser(o)
        );
        setBookedBulkCount(myBookedBulk.length);
        setActiveOrders((prev) => {
          if (
            prev.length === active.length &&
            prev.every((p, idx) => p.id === active[idx].id && p.status === active[idx].status)
          ) {
            return prev;
          }
          return active;
        });
      } catch {
        // quiet fallback
      }
    };

    checkActiveOrders();
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      checkActiveOrders();
    }, 9000);

    const handleVisibility = () => {
      if (!document.hidden) checkActiveOrders();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      isSubscribed = false;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user?.id, user?.uid, user?.email, user?.role]);

  const readyOrder = activeOrders.find((o) => o.status === 'READY_FOR_PICKUP');
  const preparingOrder = activeOrders.find((o) => o.status === 'PREPARING');

  const isCurrent = (path) => location.pathname === path;

  // Standard mobile app tab navigation:
  // Avoid accumulating a long back-stack across top-level tabs so Back returns directly to mainscreen.
  const mainPath = isAdmin ? '/admin' : isOwner ? '/owner' : '/menu';
  const handleTabNav = (e, targetPath) => {
    if (location.pathname === targetPath && !location.search) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (targetPath === mainPath) {
      if (window.history.state?.idx === 1) {
        e.preventDefault();
        navigate(-1);
        return;
      }
      e.preventDefault();
      navigate(mainPath, { replace: true });
      return;
    }
    if (location.pathname !== mainPath) {
      e.preventDefault();
      navigate(targetPath, { replace: true });
    }
  };

  return (
    <>
      <header className="sticky top-0 z-50 bg-white/95 dark:bg-[#122B24]/95 backdrop-blur-md border-b border-[#E8E2D2] dark:border-[#244B3F] shadow-2xs transition-colors header-safe-top shrink-0">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14 sm:h-16 gap-2">
            {/* Logo & Dynamic Cafe Brand */}
            <Link to="/" className="flex items-center gap-2 sm:gap-2.5 group flex-1 md:flex-initial min-w-0">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-2xl bg-black overflow-hidden flex items-center justify-center p-0.5 shadow-md shadow-[#176B50]/20 group-hover:scale-105 transition-transform shrink-0 border border-white/10">
                <img src="/logo.png" alt="Campus Cafe" className="w-full h-full object-contain" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-black text-sm sm:text-lg text-[#1B2420] dark:text-[#FAF8F2] tracking-tight truncate max-w-[120px] xs:max-w-[170px] sm:max-w-xs md:max-w-none">
                    {isOwner ? cafeName : 'Campus Cafe'}
                  </span>
                  <span className="hidden sm:inline-block text-[9.5px] font-black uppercase tracking-wider bg-[#176B50]/12 dark:bg-[#176B50]/30 text-[#176B50] dark:text-[#C6E56B] px-2 py-0.5 rounded-full border border-[#176B50]/20 dark:border-[#C6E56B]/30">
                    Pickup Express
                  </span>
                </div>
                <p className="text-[10px] sm:text-[11px] text-[#647369] dark:text-[#9BB2A6] font-medium hidden sm:block truncate">
                  St. Agnes College • 4-Digit OTP Handover
                </p>
              </div>
            </Link>

            {/* Desktop Center Navigation Links */}
            <nav className="hidden md:flex items-center gap-1.5 lg:gap-2">
              {(!user || (!isAdmin && !isOwner)) && (
                <>
                  <Link
                    to="/menu"
                    onClick={(e) => handleTabNav(e, '/menu')}
                    className={`inline-flex items-center justify-center h-9 px-3.5 py-1.5 rounded-[10px] text-xs sm:text-sm whitespace-nowrap shrink-0 leading-none ${
                      isCurrent('/menu') ? 'nav-pill-active' : 'nav-pill-idle'
                    }`}
                  >
                    Menu
                  </Link>

                  {/* College Event Bulk Order Link */}
                  <Link
                    to="/bulk-order"
                    onClick={(e) => handleTabNav(e, '/bulk-order')}
                    className={`inline-flex items-center justify-center gap-1.5 h-9 px-3.5 py-1.5 rounded-[10px] text-xs sm:text-sm whitespace-nowrap shrink-0 cursor-pointer leading-none ${
                      isCurrent('/bulk-order') ? 'nav-pill-active' : 'nav-pill-idle'
                    }`}
                    title="Order in bulk for college events, judges & faculty meetings"
                  >
                    <GraduationCap className={`w-4 h-4 shrink-0 ${isCurrent('/bulk-order') ? 'text-white' : 'text-[#D95D24]'}`} />
                    <span>Bulk Event Order</span>
                  </Link>

                  {/* My Orders Link (Users) */}
                  {user && (
                    <Link
                      to="/my-orders"
                      onClick={(e) => handleTabNav(e, '/my-orders')}
                      className={`inline-flex items-center justify-center gap-1.5 h-9 px-3.5 py-1.5 rounded-[10px] text-xs sm:text-sm whitespace-nowrap shrink-0 leading-none ${
                        isCurrent('/my-orders') ? 'nav-pill-active' : 'nav-pill-idle'
                      }`}
                    >
                      <Clock className="w-4 h-4 shrink-0" />
                      <span>My Orders</span>
                      {activeOrders.length > 0 && (
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full shadow-xs leading-none tabular-nums ${
                            readyOrder
                              ? 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0] animate-pulse'
                              : isCurrent('/my-orders')
                              ? 'bg-white/25 text-white'
                              : 'bg-[#D95D24] text-white'
                          }`}
                        >
                          {activeOrders.length}
                        </span>
                      )}
                    </Link>
                  )}
                </>
              )}

              {/* Cafe Owner Dashboard Link */}
              {isOwner && (
                <Link
                  to="/owner"
                  className={`inline-flex items-center justify-center gap-1.5 h-9 px-3.5 py-1.5 rounded-2xl text-xs sm:text-sm font-black whitespace-nowrap shrink-0 transition-all leading-none ${
                    isCurrent('/owner')
                      ? 'bg-[#176B50] text-[#FAF8F2] shadow-2xs'
                      : 'text-[#1B2420] dark:text-[#FAF8F2] bg-[#F4F0E6] dark:bg-[#18382F] hover:bg-[#E6DFC8] dark:hover:bg-[#234E42]'
                  }`}
                >
                  <Store className="w-4 h-4 text-[#176B50] dark:text-[#C6E56B] shrink-0" />
                  <span>Cafe Kitchen POS</span>
                </Link>
              )}

              {/* Campus Admin Intelligence Dashboard Link */}
              {isAdmin && (
                <Link
                  to="/admin"
                  className={`inline-flex items-center justify-center gap-1.5 h-9 px-3.5 py-1.5 rounded-2xl text-xs sm:text-sm font-black whitespace-nowrap shrink-0 transition-all leading-none ${
                    isCurrent('/admin')
                      ? 'bg-[#176B50] text-[#FAF8F2] shadow-2xs'
                      : 'text-[#1B2420] dark:text-[#FAF8F2] bg-[#F4F0E6] dark:bg-[#18382F] hover:bg-[#E6DFC8] dark:hover:bg-[#234E42]'
                  }`}
                >
                  <Crown className="w-4 h-4 text-[#176B50] dark:text-[#C6E56B] shrink-0" />
                  <span>Admin Intelligence</span>
                </Link>
              )}
            </nav>

            {/* Right Action Section */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Live Order Pickup Notification Pill - Customers only */}
              {(!isAdmin && !isOwner) && readyOrder && (
                <Link
                  to={`/orders/${readyOrder.id}`}
                  className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-2xl bg-[#C6E56B] text-[#123B32] font-black text-xs shadow-md shadow-[#C6E56B]/30 transition-all animate-bounce shrink-0"
                  title="Order ready for pickup! Tap to view OTP."
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#123B32] shrink-0" />
                  <span className="hidden sm:inline text-[11px] font-extrabold uppercase">Ready:</span>
                  <span className="bg-[#123B32] text-[#FAF8F2] px-2 py-0.5 rounded-lg text-[10.5px] sm:text-[11px] font-mono font-black tracking-wider">
                    OTP {readyOrder.otp}
                  </span>
                </Link>
              )}

              {(!isAdmin && !isOwner) && !readyOrder && preparingOrder && (
                <Link
                  to={`/orders/${preparingOrder.id}`}
                  className="hidden xl:flex items-center gap-1.5 px-3 py-1 rounded-2xl bg-[#F4F0E6] dark:bg-[#18382F] hover:bg-[#E6DFC8] dark:hover:bg-[#234E42] text-[#1B2420] dark:text-[#FAF8F2] border border-[#E8E2D2] dark:border-[#244B3F] font-bold text-xs transition-colors shrink-0"
                  title="Order being prepared in cafe kitchen"
                >
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                  <span>Order #{preparingOrder.id} In Kitchen</span>
                </Link>
              )}

              {/* Cart Trigger Button + Notification Bell Beside Cart */}
              {(!user || (!isAdmin && !isOwner)) && (
                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <button
                    onClick={() => setIsCartOpen(true)}
                    className="relative flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-2xl bg-[#F4F0E6] dark:bg-[#18382F] text-[#176B50] dark:text-[#C6E56B] hover:bg-[#E6DFC8] dark:hover:bg-[#234E42] transition-colors focus:outline-none focus:ring-2 focus:ring-[#176B50] cursor-pointer shrink-0"
                    aria-label="View Cart"
                    title="Personal & Bulk Cart"
                  >
                    <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5" />
                    {(totalItemsCount + (user ? bookedBulkCount : 0)) > 0 && (
                      <span className="absolute -top-1 -right-1 bg-[#176B50] text-[#FAF8F2] text-[10px] sm:text-[10.5px] font-black w-4.5 h-4.5 sm:w-5 sm:h-5 rounded-full flex items-center justify-center shadow-xs animate-scale">
                        {totalItemsCount + (user ? bookedBulkCount : 0)}
                      </span>
                    )}
                  </button>

                  {user && (
                    <button
                      type="button"
                      onClick={() => setIsNotificationOpen(true)}
                      className="relative flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-2xl bg-[#F4F0E6] dark:bg-[#18382F] text-[#176B50] dark:text-[#C6E56B] hover:bg-[#E6DFC8] dark:hover:bg-[#234E42] transition-colors focus:outline-none focus:ring-2 focus:ring-[#176B50] cursor-pointer shrink-0"
                      aria-label="Open Notifications"
                      title="Notifications"
                    >
                      <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
                      {unreadCount > 0 && (
                        <span className="absolute -top-1 -right-1 bg-[#D95D24] text-white text-[10px] sm:text-[10.5px] font-black w-4.5 h-4.5 sm:w-5 sm:h-5 rounded-full flex items-center justify-center shadow-xs animate-scale">
                          {unreadCount > 99 ? '99+' : unreadCount}
                        </span>
                      )}
                    </button>
                  )}
                </div>
              )}

              {/* PWA Install Button (Displays when browser supports install prompt and app is not yet installed) */}
              {deferredPrompt && !isAppInstalled && (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-2xl bg-[#176B50] hover:bg-[#123B32] text-[#FAF8F2] dark:bg-[#C6E56B] dark:text-[#123B32] dark:hover:bg-[#b2d553] text-xs font-black shadow-xs transition-all cursor-pointer active:scale-95 shrink-0"
                  title="Install Campus Cafe app on your device"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Install App</span>
                </button>
              )}

              {/* User Profile & Direct Logout Button */}
              {user ? (
                <div ref={userMenuRef} className="relative flex items-center gap-1.5 sm:gap-2.5 pl-1 sm:pl-2 shrink-0">
                  {/* User Profile Button: Directly Opens Dedicated Profile & Settings Page */}
                  <Link
                    to="/settings"
                    onClick={() => setIsUserMenuOpen(false)}
                    className="flex items-center gap-1.5 p-1 sm:px-2 sm:py-1.5 rounded-full sm:rounded-2xl hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] transition-all cursor-pointer group"
                    title={`${user.name} • View Profile & Settings`}
                  >
                    {user.avatar ? (
                      <img
                        src={user.avatar}
                        alt={user.name}
                        className="w-7 h-7 sm:w-8 sm:h-8 rounded-full object-cover ring-2 ring-[#176B50]/30 shrink-0 group-hover:ring-[#176B50] transition-all"
                      />
                    ) : (
                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#176B50]/15 text-[#176B50] dark:text-[#C6E56B] font-black text-xs flex items-center justify-center shrink-0 ring-2 ring-[#176B50]/20 group-hover:scale-105 transition-transform">
                        {user.name?.charAt(0) || 'U'}
                      </div>
                    )}
                    <span className="hidden sm:inline-block text-xs font-black text-[#1B2420] dark:text-[#FAF8F2] truncate max-w-[110px] md:max-w-[130px] leading-none">
                      {user.name}
                    </span>
                  </Link>

                  {/* Dedicated Explicit LOGOUT Button with Interactive Confirmation Modal */}
                  <button
                    type="button"
                    onClick={() => setShowLogoutModal(true)}
                    title="Sign Out / Logout"
                    className="hidden md:flex items-center gap-1.5 h-8 sm:h-9 px-2.5 sm:px-3 py-1.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-600 hover:text-white text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 text-xs font-bold transition-all cursor-pointer shadow-2xs hover:shadow-xs active:scale-95 shrink-0"
                    aria-label="Log Out"
                  >
                    <LogOut className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-bold">Logout</span>
                  </button>

                  {/* Dropdown Navigation Menu - Screen-Oriented & Viewport-Safe on all Devices & Laptops */}
                  {isUserMenuOpen && (
                    <div className="fixed top-14 sm:top-16 right-3 sm:right-5 md:right-6 lg:right-8 z-50 w-[calc(100vw-24px)] max-w-[340px] sm:w-80 md:w-[340px] rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-2xl shadow-black/20 p-3.5 animate-scale space-y-3 max-h-[calc(100dvh-75px)] overflow-y-auto">
                      {/* User Info Header with Full Visibility for Register / Roll Number */}
                      <div className="p-3 rounded-2xl bg-[#F4F0E6] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] space-y-2.5">
                        <div className="flex items-center gap-2.5">
                          {user.avatar ? (
                            <img
                              src={user.avatar}
                              alt={user.name}
                              className="w-10 h-10 rounded-2xl object-cover ring-2 ring-[#176B50]/30 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-2xl bg-[#176B50] text-white font-black text-sm flex items-center justify-center shrink-0 shadow-2xs">
                              {user.name?.charAt(0) || 'U'}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs sm:text-sm font-black text-[#1B2420] dark:text-[#FAF8F2] truncate" title={user.name}>
                              {user.name}
                            </p>
                            <p className="text-[10.5px] text-[#176B50] dark:text-[#C6E56B] font-bold truncate" title={user.email || user.username || ''}>
                              {user.email || user.username || 'Logged In'}
                            </p>
                          </div>
                        </div>

                        {/* Full Designation & Register / Roll Number Badge (Never Truncated or Clipped) */}
                        <div className="pt-2 border-t border-[#E8E2D2]/80 dark:border-[#244B3F]/80">
                          <div className="flex items-start gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#176B50]/10 dark:bg-[#176B50]/25 text-[#176B50] dark:text-[#C6E56B] border border-[#176B50]/20 dark:border-[#C6E56B]/20">
                            <span className="text-[10px] sm:text-[10.5px] font-black uppercase tracking-wide leading-relaxed break-words w-full">
                              {user.role === 'ADMIN'
                                ? '🛡️ Campus Admin'
                                : user.role === 'OWNER'
                                ? '👨‍🍳 Cafe Owner'
                                : user.isStaff || (user.userType && user.userType.includes('Staff'))
                                ? '🏢 Non-Teaching Staff'
                                : user.isFaculty || (user.userType && user.userType.includes('Faculty'))
                                ? '⭐ Teaching Faculty'
                                : user.userType
                                ? `🎓 ${user.userType.replace(/\s*\(([A-Za-z0-9_-]+)\)\s*$/, (full, id) => {
                                    const before = user.userType.slice(0, user.userType.lastIndexOf(full));
                                    return before.includes(id) ? '' : full;
                                  }).trim()}`
                                : `🎓 Student${user.studentClass ? ` (${user.studentClass})` : ''}`}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Quick Navigation Links */}
                      <div className="space-y-1">
                        {(!isOwner && !isAdmin) && (
                          <>
                            <Link
                              to="/menu"
                              onClick={() => setIsUserMenuOpen(false)}
                              className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] transition-colors"
                            >
                              <Utensils className="w-3.5 h-3.5 text-[#176B50] dark:text-[#C6E56B]" />
                              <span>Browse Cafe Menu</span>
                            </Link>

                            <Link
                              to="/my-orders"
                              onClick={() => setIsUserMenuOpen(false)}
                              className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] transition-colors"
                            >
                              <Clock className="w-3.5 h-3.5 text-[#176B50] dark:text-[#C6E56B]" />
                              <span>My Pickup Orders</span>
                            </Link>

                            <Link
                              to="/bulk-order"
                              onClick={(e) => {
                                setIsUserMenuOpen(false);
                                handleTabNav(e, '/bulk-order');
                              }}
                              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] transition-colors text-left"
                            >
                              <GraduationCap className="w-3.5 h-3.5 text-[#176B50] dark:text-[#C6E56B]" />
                              <span>College Bulk Event Order</span>
                            </Link>
                          </>
                        )}

                        {isOwner && (
                          <Link
                            to="/owner"
                            onClick={() => setIsUserMenuOpen(false)}
                            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] transition-colors"
                          >
                            <Store className="w-3.5 h-3.5 text-[#176B50] dark:text-[#C6E56B]" />
                            <span>Cafe Owner Panel</span>
                          </Link>
                        )}

                        {isAdmin && (
                          <Link
                            to="/admin"
                            onClick={() => setIsUserMenuOpen(false)}
                            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] transition-colors"
                          >
                            <Crown className="w-3.5 h-3.5 text-[#176B50] dark:text-[#C6E56B]" />
                            <span>Campus Admin Intelligence</span>
                          </Link>
                        )}

                        <Link
                          to="/settings"
                          onClick={() => setIsUserMenuOpen(false)}
                          className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-black text-[#176B50] dark:text-[#C6E56B] bg-[#176B50]/10 dark:bg-[#176B50]/20 hover:bg-[#176B50]/25 transition-colors"
                        >
                          <Settings className="w-3.5 h-3.5" />
                          <span>Profile, Appearance & Settings</span>
                        </Link>

                        {/* PWA Install Option in Menu (Mobile / Desktop) */}
                        {deferredPrompt && !isAppInstalled && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsUserMenuOpen(false);
                              handleInstallClick();
                            }}
                            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-black text-[#176B50] dark:text-[#C6E56B] bg-[#176B50]/10 dark:bg-[#176B50]/25 hover:bg-[#176B50]/20 transition-colors cursor-pointer text-left"
                          >
                            <Download className="w-3.5 h-3.5 shrink-0" />
                            <span>Install App on Home Screen</span>
                          </button>
                        )}
                      </div>

                      {/* Dropdown Settings Link (Logout is exclusively inside Settings to prevent accidental signout) */}
                      <div className="pt-2 border-t border-[#E8E2D2] dark:border-[#244B3F]">
                        <Link
                          to="/settings"
                          onClick={() => setIsUserMenuOpen(false)}
                          className="btn-primary-brand w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-[10px] font-semibold text-xs shadow-xs"
                        >
                          <Settings className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">Open Account &amp; Settings</span>
                        </Link>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <Link
                  to="/login"
                  className="px-3 py-1.5 text-xs font-black bg-[#123B32] hover:bg-[#176B50] text-[#FAF8F2] rounded-2xl shadow-2xs transition-colors shrink-0"
                >
                  Log In
                </Link>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Modern Mobile Bottom Dock Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="surface-elevated md:hidden fixed bottom-0 left-0 right-0 z-50 min-h-[60px] border-t px-2 py-1.5 flex items-center justify-around gap-1 pb-safe transition-colors shrink-0"
      >
        {(!isOwner && !isAdmin) && (
          <>
            <Link
              to="/menu"
              onClick={(e) => handleTabNav(e, '/menu')}
              className={`flex-1 py-1.5 px-1 rounded-[12px] text-center text-[11px] flex flex-col items-center justify-center gap-0.5 min-h-[44px] ${
                isCurrent('/menu') ? 'nav-pill-active' : 'nav-pill-idle'
              }`}
              aria-label="Browse Menu"
            >
              <Utensils className="w-4 h-4" />
              <span>Menu</span>
            </Link>

            <Link
              to="/bulk-order"
              onClick={(e) => handleTabNav(e, '/bulk-order')}
              className={`flex-1 py-1.5 px-1 rounded-[12px] text-center text-[11px] cursor-pointer flex flex-col items-center justify-center gap-0.5 min-h-[44px] ${
                isCurrent('/bulk-order') ? 'nav-pill-active' : 'nav-pill-idle'
              }`}
              aria-label="College Event Bulk Ordering"
            >
              <GraduationCap className={`w-4 h-4 ${isCurrent('/bulk-order') ? 'text-white' : 'text-[#D95D24]'}`} />
              <span>Bulk Event</span>
            </Link>

            {user && (
              <Link
                to="/my-orders"
                onClick={(e) => handleTabNav(e, '/my-orders')}
                className={`flex-1 py-1.5 px-1 rounded-[12px] text-center text-[11px] flex flex-col items-center justify-center gap-0.5 min-h-[44px] relative ${
                  isCurrent('/my-orders') ? 'nav-pill-active' : 'nav-pill-idle'
                }`}
                aria-label="View My Orders"
              >
                <div className="relative">
                  <Clock className="w-4 h-4" />
                  {activeOrders.length > 0 && (
                    <span className="absolute -top-1 -right-2 w-3.5 h-3.5 rounded-full bg-[#C6E56B] text-[#123B32] text-[9px] font-black flex items-center justify-center shadow-xs">
                      {activeOrders.length}
                    </span>
                  )}
                </div>
                <span>Orders</span>
              </Link>
            )}
          </>
        )}

        {isOwner && (
          <Link
            to="/owner"
            className={`flex-1 py-1.5 px-1 rounded-2xl text-center text-[11px] font-bold transition-all flex flex-col items-center justify-center gap-0.5 min-h-[44px] ${
              isCurrent('/owner')
                ? 'bg-[#176B50] text-[#FAF8F2] shadow-2xs'
                : 'text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#F4F0E6] dark:hover:bg-[#18382F]'
            }`}
            aria-label="Cafe Owner Panel"
          >
            <Store className="w-4 h-4" />
            <span>Kitchen POS</span>
          </Link>
        )}

        {isAdmin && (
          <Link
            to="/admin"
            className={`flex-1 py-1.5 px-1 rounded-2xl text-center text-[11px] font-bold transition-all flex flex-col items-center justify-center gap-0.5 min-h-[44px] ${
              isCurrent('/admin')
                ? 'bg-[#176B50] text-[#FAF8F2] shadow-2xs'
                : 'text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#F4F0E6] dark:hover:bg-[#18382F]'
            }`}
            aria-label="Campus Admin Intelligence"
          >
            <Crown className="w-4 h-4" />
            <span>Admin Portal</span>
          </Link>
        )}

        {user && (
          <Link
            to="/settings"
            onClick={(e) => handleTabNav(e, '/settings')}
            title="Account & Settings"
            className={`flex-1 py-1.5 px-1 rounded-[12px] text-center text-[11px] flex flex-col items-center justify-center gap-0.5 min-h-[44px] ${
              isCurrent('/settings') ? 'nav-pill-active' : 'nav-pill-idle'
            }`}
            aria-label="Account & Settings"
          >
            <Settings className="w-4 h-4" />
            <span>Settings</span>
          </Link>
        )}
      </nav>

      {/* Interactive Logout Confirmation Modal */}
      <LogoutModal
        isOpen={showLogoutModal}
        onClose={() => setShowLogoutModal(false)}
        onConfirm={() => {
          setShowLogoutModal(false);
          logout();
        }}
      />
    </>
  );
}
