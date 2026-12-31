import React, { Component, useEffect } from 'react';
import { BrowserRouter, HashRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CartProvider, useCart } from './context/CartContext';
import { NotificationProvider } from './context/NotificationContext';
import Navbar from './components/Navbar';
import NotificationCenter from './components/NotificationCenter';
import MenuPage from './pages/MenuPage';
import OrderDetailsPage from './pages/OrderDetailsPage';
import MyOrdersPage from './pages/MyOrdersPage';
import OwnerDashboardPage from './pages/OwnerDashboardPage';
import CampusAdminPage from './pages/CampusAdminPage';
import LoginPage from './pages/LoginPage';
import SettingsPage from './pages/SettingsPage';
import BulkOrderPage from './pages/BulkOrderPage';
import PwaUpdateIndicator from './components/PwaUpdateIndicator';
import SplashScreen from './components/SplashScreen';

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, isStaleMismatch: false };
  }

  static getDerivedStateFromError(error) {
    const errorMessage = String(error?.message || error || '').toLowerCase();
    const errorStack = String(error?.stack || '').toLowerCase();

    const isStaleAssetMismatch =
      errorMessage.includes('dynamically imported module') ||
      errorMessage.includes('loading chunk') ||
      errorMessage.includes('unexpected token') ||
      errorMessage.includes('failed to fetch') ||
      errorMessage.includes('chunkloaderror') ||
      errorMessage.includes('css chunk') ||
      errorStack.includes('dynamically imported module') ||
      errorStack.includes('chunk');

    return { hasError: true, error, isStaleMismatch: isStaleAssetMismatch };
  }

  componentDidCatch(error, errorInfo) {
    console.error('App Error caught by boundary:', error, errorInfo);

    const errorMessage = String(error?.message || error || '').toLowerCase();
    const errorStack = String(error?.stack || '').toLowerCase();

    const isStaleAssetMismatch =
      errorMessage.includes('dynamically imported module') ||
      errorMessage.includes('loading chunk') ||
      errorMessage.includes('unexpected token') ||
      errorMessage.includes('failed to fetch') ||
      errorMessage.includes('chunkloaderror') ||
      errorMessage.includes('css chunk') ||
      errorStack.includes('dynamically imported module') ||
      errorStack.includes('chunk');

    if (isStaleAssetMismatch) {
      const lastAutoHeal = parseInt(sessionStorage.getItem('campus_cafe_last_auto_heal') || '0', 10);
      const now = Date.now();

      if (now - lastAutoHeal > 30000) {
        sessionStorage.setItem('campus_cafe_last_auto_heal', now.toString());
        console.warn('[ErrorBoundary] Auto-healing deployment asset mismatch. Refreshing latest build...');

        if (typeof window !== 'undefined' && 'caches' in window) {
          caches
            .keys()
            .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
            .finally(() => {
              window.location.reload();
            });
        } else {
          window.location.reload();
        }
      }
    }
  }

  render() {
    if (this.state.hasError) {
      if (this.state.isStaleMismatch) {
        return (
          <div className="min-h-screen bg-[#FAF8F2] dark:bg-[#091A16] campus-vector-bg flex items-center justify-center">
            <div className="w-9 h-9 border-4 border-[#176B50] border-t-transparent rounded-full animate-spin"></div>
          </div>
        );
      }

      return (
        <div className="min-h-screen bg-[#FAF8F2] dark:bg-[#091A16] campus-vector-bg flex items-center justify-center p-4">
          <div className="bg-white/95 dark:bg-[#122B24]/95 p-6 sm:p-8 rounded-3xl border border-[#E8E2D2] dark:border-[#244B3F] text-center max-w-md w-full space-y-4 shadow-2xl backdrop-blur-md">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-400 flex items-center justify-center mx-auto shadow-xs">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div>
              <h2 className="text-base font-black text-[#1B2420] dark:text-[#FAF8F2]">Something unexpected occurred</h2>
              <p className="text-xs text-[#647369] dark:text-[#9BB2A6] mt-1 font-medium">
                The application encountered an unexpected display issue. Your user account and orders remain completely safe.
              </p>
            </div>
            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, error: null });
                }}
                className="w-full py-2.5 px-4 bg-[#176B50] text-[#FAF8F2] text-xs font-black rounded-2xl cursor-pointer hover:bg-[#123B32] transition-colors shadow-sm"
              >
                Try Again
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.removeItem('campus_cafe_cart');
                    localStorage.removeItem('campus_cafe_cart_restaurant');
                  } catch {}
                  this.setState({ hasError: false, error: null });
                  window.location.href = '/menu';
                }}
                className="w-full py-2.5 px-4 bg-white dark:bg-[#18382F] text-[#176B50] dark:text-[#C6E56B] border border-[#E8E2D2] dark:border-[#244B3F] text-xs font-black rounded-2xl cursor-pointer hover:bg-[#F4F0E6] dark:hover:bg-[#234E42] transition-colors"
              >
                Clear Cart & Return to Menu
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Protected Route Guard
function ProtectedRoute({ children, allowedRoles }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#FAF8F2] dark:bg-[#091A16] campus-vector-bg flex items-center justify-center">
        <div className="w-9 h-9 border-4 border-[#176B50] border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    if (user.role === 'ADMIN') return <Navigate to="/admin" replace />;
    if (user.role === 'OWNER') return <Navigate to="/owner" replace />;
    return <Navigate to="/menu" replace />;
  }

  return children;
}

function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isCartOpen, setIsCartOpen } = useCart();
  const { toggleTheme } = useTheme();
  const isAdminView = location.pathname.startsWith('/admin') || location.pathname.startsWith('/owner');
  const isLoginPage = location.pathname === '/login';

  // 1. Cold Launch Fresh Session Detector (Restores to beginning / homescreen after clearing from background)
  useEffect(() => {
    const isSessionActive = sessionStorage.getItem('campus_cafe_session_active');
    if (!isSessionActive) {
      sessionStorage.setItem('campus_cafe_session_active', 'true');
      // If user is already authenticated from persistent storage, always begin at their primary starting screen
      if (user) {
        if (user.role === 'ADMIN') {
          navigate('/admin', { replace: true });
        } else if (user.role === 'OWNER') {
          navigate('/owner', { replace: true });
        } else {
          navigate('/menu', { replace: true });
        }
      }
    }
  }, [user, navigate]);

  // 2. Mobile Back-Gesture Routing Guard:
  // - On secondary routes (Orders, Settings, Order Details), if there is no history entry behind them,
  //   pressing Back returns the user to their mainscreen (/menu, /owner, or /admin) instead of closing the app.
  // - On the mainscreen itself (/menu, /owner, /admin), pressing Back naturally closes/exits the app.
  const mainScreenPath = user?.role === 'ADMIN' ? '/admin' : user?.role === 'OWNER' ? '/owner' : '/menu';

  useEffect(() => {
    if (!user || location.pathname === '/login' || location.pathname === mainScreenPath) {
      return;
    }

    const currentIdx = window.history.state?.idx;
    if (currentIdx === 0 || currentIdx === undefined) {
      if (window.history.state?.campusGuard !== location.pathname) {
        window.history.pushState(
          { ...(window.history.state || {}), campusGuard: location.pathname },
          '',
          window.location.href
        );
      }
      const handlePopToMain = () => {
        navigate(mainScreenPath, { replace: true });
      };
      window.addEventListener('popstate', handlePopToMain);
      return () => window.removeEventListener('popstate', handlePopToMain);
    }
  }, [user, location.pathname, mainScreenPath, navigate]);

  // Close Cart Drawer on mobile back gesture instead of leaving the screen
  useEffect(() => {
    if (!isCartOpen) return;
    if (window.history.state?.campusOverlay !== 'cart') {
      window.history.pushState(
        { ...(window.history.state || {}), campusOverlay: 'cart' },
        '',
        window.location.href
      );
    }
    const handleCartPop = () => {
      setIsCartOpen(false);
    };
    window.addEventListener('popstate', handleCartPop);
    return () => window.removeEventListener('popstate', handleCartPop);
  }, [isCartOpen, setIsCartOpen]);

  // Global PC / Desktop / Mac keyboard shortcut navigation engine
  useEffect(() => {
    const handleGlobalShortcuts = (e) => {
      const isInInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName);

      // 1. Theme toggle: Alt + T (or 't' when not in input)
      if (
        (e.altKey && (e.key === 't' || e.key === 'T')) ||
        (!isInInput && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 't' || e.key === 'T'))
      ) {
        e.preventDefault();
        toggleTheme();
        return;
      }

      // 2. Cart toggle: 'c' or 'C' when not in input, or Ctrl+Shift+C / Cmd+Shift+C
      if (
        (!isInInput && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'c' || e.key === 'C')) ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'c' || e.key === 'C'))
      ) {
        e.preventDefault();
        setIsCartOpen((prev) => !prev);
        return;
      }

      // 3. Navigation shortcuts:
      // Alt + M -> Menu / Food Discovery
      if (e.altKey && (e.key === 'm' || e.key === 'M')) {
        e.preventDefault();
        navigate('/menu');
        return;
      }

      // Alt + O -> My Orders
      if (e.altKey && (e.key === 'o' || e.key === 'O')) {
        e.preventDefault();
        navigate('/my-orders');
        return;
      }

      // Alt + B -> Navigate to Bulk Event Order Page
      if (e.altKey && (e.key === 'b' || e.key === 'B')) {
        e.preventDefault();
        navigate('/bulk-order');
        return;
      }

      // 4. Ctrl+K or Cmd+K when not on /menu -> Navigate to /menu and focus search
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        if (location.pathname !== '/menu') {
          e.preventDefault();
          navigate('/menu');
          setTimeout(() => {
            const input = document.getElementById('campus-cafe-search-input');
            if (input) {
              input.focus();
              input.select();
            }
          }, 150);
        }
      }
    };

    window.addEventListener('keydown', handleGlobalShortcuts);
    return () => window.removeEventListener('keydown', handleGlobalShortcuts);
  }, [navigate, location.pathname, setIsCartOpen, toggleTheme]);

  // Global background scroll-lock whenever any modal/dialog/drawer overlay is open
  useEffect(() => {
    const syncBodyScrollLock = () => {
      const hasOpenOverlay = Boolean(
        document.querySelector(
          '.fixed.inset-0[class*="backdrop-blur"], [role="dialog"], [aria-modal="true"]'
        )
      );
      if (hasOpenOverlay) {
        document.documentElement.style.overflow = 'hidden';
        document.body.style.overflow = 'hidden';
        document.body.style.overscrollBehavior = 'none';
      } else {
        document.documentElement.style.overflow = '';
        document.body.style.overflow = '';
        document.body.style.overscrollBehavior = '';
      }
    };

    syncBodyScrollLock();
    const observer = new MutationObserver(syncBodyScrollLock);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'role', 'aria-modal'] });

    return () => {
      observer.disconnect();
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
      document.body.style.overscrollBehavior = '';
    };
  }, []);

  const activeRoleTheme = user?.role === 'ADMIN' ? 'admin' : user?.role === 'OWNER' ? 'owner' : 'user';

  return (
    <div
      data-role={activeRoleTheme}
      data-theme={activeRoleTheme}
      className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col role-canvas premium-canvas campus-vector-bg text-[#1B2420] dark:text-[#FAF8F2] transition-colors duration-300"
    >
      <SplashScreen />
      <PwaUpdateIndicator />
      <NotificationCenter />
      {!isAdminView && !isLoginPage && <Navbar />}
      <main className="flex-1">
        <Routes>
          {/* Default entry point: If not logged in, immediately show login/register panel */}
          <Route
            path="/"
            element={
              user ? (
                user.role === 'ADMIN' ? (
                  <Navigate to="/admin" replace />
                ) : user.role === 'OWNER' ? (
                  <Navigate to="/owner" replace />
                ) : (
                  <Navigate to="/menu" replace />
                )
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route path="/login" element={<LoginPage />} />

          {/* Protected Routes - Customer Only */}
          <Route
            path="/menu"
            element={
              <ProtectedRoute allowedRoles={['USER', 'STUDENT', 'OWNER', 'ADMIN']}>
                <MenuPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/orders/:orderId"
            element={
              <ProtectedRoute allowedRoles={['USER', 'STUDENT']}>
                <OrderDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/my-orders"
            element={
              <ProtectedRoute allowedRoles={['USER', 'STUDENT']}>
                <MyOrdersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedRoute allowedRoles={['USER', 'STUDENT', 'OWNER', 'ADMIN']}>
                <SettingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/bulk-order"
            element={
              <ProtectedRoute allowedRoles={['USER', 'STUDENT', 'OWNER', 'ADMIN']}>
                <BulkOrderPage />
              </ProtectedRoute>
            }
          />

          {/* Campus Admin Intelligence & Cafe Owner Operational Dashboards - Strictly Isolated */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <CampusAdminPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/owner"
            element={
              <ProtectedRoute allowedRoles={['OWNER']}>
                <OwnerDashboardPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  const isFile = typeof window !== 'undefined' && window.location.protocol === 'file:';
  const Router = isFile ? HashRouter : BrowserRouter;

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <Router>
          <AuthProvider>
            <NotificationProvider>
              <CartProvider>
                <AppLayout />
              </CartProvider>
            </NotificationProvider>
          </AuthProvider>
        </Router>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
