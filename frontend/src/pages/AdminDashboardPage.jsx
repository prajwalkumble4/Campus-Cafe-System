import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldCheck, RefreshCw, Clock, Sparkles, CheckCircle2,
  AlertCircle, Banknote, Smartphone,
  Package, ChevronRight, Check,
  Flame, Plus, Edit2, Trash2, X, Image as ImageIcon, Save, Loader2,
  GraduationCap, LogOut, Utensils, Activity
} from 'lucide-react';
import { ordersApi } from '../api/orders';
import { itemsApi } from '../api/items';
import { useAuth } from '../context/AuthContext';
import OtpNumpadModal from '../components/OtpNumpadModal';
import ThemeSelector from '../components/ThemeSelector';
import PwaDiagnosticsModal from '../components/PwaDiagnosticsModal';

export default function AdminDashboardPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [items, setItems] = useState([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isOtpModalOpen, setIsOtpModalOpen] = useState(false);
  const [showItemStockModal, setShowItemStockModal] = useState(false);
  const [showPwaDiagModal, setShowPwaDiagModal] = useState(false);
  const [actionInProgress, setActionInProgress] = useState(null);

  // Mobile / Smartphone Screen Orientation & Column Tab State
  const [activeMobileTab, setActiveMobileTab] = useState('PREPARING'); // 'PREPARING' | 'READY' | 'COMPLETED'

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  // Cafe Name Customization state
  const [cafeName, setCafeName] = useState(() => localStorage.getItem('campus_cafe_name') || 'Campus Cafe');
  const [isEditingCafeName, setIsEditingCafeName] = useState(false);
  const [cafeNameInput, setCafeNameInput] = useState(cafeName);

  // Menu Item Management state (Create / Edit / Delete / Stock)
  const [isItemFormOpen, setIsItemFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [itemFormData, setItemFormData] = useState({
    name: '',
    price: '',
    category: 'Snacks',
    image_url: '',
    stock_quantity: 50,
    is_freshly_prepared: false,
    is_available: true,
  });
  const [isItemSaving, setIsItemSaving] = useState(false);
  const [itemFeedback, setItemFeedback] = useState(null);

  const prevOrderCountRef = useRef(0);

  // Play subtle chime on new order
  const playChime = () => {
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
      osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.15); // A5
      gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.3);
    } catch {
      // AudioContext not allowed without interaction
    }
  };

  const fetchDashboardData = async (isPoll = false) => {
    if (!isPoll) setIsRefreshing(true);
    try {
      const [ordersDataRaw, itemsDataRaw, fetchedCafeName] = await Promise.all([
        ordersApi.getAllOrdersAdmin(),
        itemsApi.getAllItemsAdmin(),
        itemsApi.getCafeName(),
      ]);

      const ordersData = Array.isArray(ordersDataRaw) ? ordersDataRaw : [];
      const itemsData = Array.isArray(itemsDataRaw) ? itemsDataRaw : [];

      if (fetchedCafeName) {
        setCafeName(fetchedCafeName);
      }

      // Detect new preparing orders
      const preparingCount = ordersData.filter((o) => o?.status === 'PREPARING').length;
      if (isPoll && preparingCount > prevOrderCountRef.current) {
        playChime();
      }
      prevOrderCountRef.current = preparingCount;

      setOrders(ordersData);
      setItems(itemsData);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setIsRefreshing(false);
    }
  };

  // Auto-refresh every 5 seconds
  useEffect(() => {
    fetchDashboardData(false);

    const interval = setInterval(() => {
      fetchDashboardData(true);
    }, 5000);

    return () => clearInterval(interval);
  }, [user]);

  // Handle State Transition: Move PREPARING -> READY_FOR_PICKUP
  const handleMoveToReady = async (orderId) => {
    setActionInProgress(orderId);
    try {
      await ordersApi.updateOrderStatus(orderId, 'READY_FOR_PICKUP');
      await fetchDashboardData(true);
    } catch (err) {
      alert(`Failed to update order #${orderId}: ${err.message}`);
    } finally {
      setActionInProgress(null);
    }
  };

  // Toggle item availability
  const handleToggleItem = async (itemId) => {
    try {
      await itemsApi.toggleAvailability(itemId);
      await fetchDashboardData(true);
    } catch (err) {
      alert(`Failed to toggle availability: ${err.message}`);
    }
  };

  // Restock item quantity when batches arrive
  const handleRestock = async (itemId, addQty) => {
    try {
      await itemsApi.restockItem(itemId, addQty);
      await fetchDashboardData(true);
    } catch (err) {
      alert(`Failed to restock item: ${err.message}`);
    }
  };

  // Item Management handlers
  const handleStartAddItem = () => {
    setEditingItem(null);
    setItemFormData({
      name: '',
      price: '',
      category: 'Snacks',
      image_url: '',
      stock_quantity: 50,
      is_freshly_prepared: false,
      is_available: true,
    });
    setItemFeedback(null);
    setIsItemFormOpen(true);
  };

  const handleStartEditItem = (item) => {
    setEditingItem(item);
    setItemFormData({
      name: item.name,
      price: item.price,
      category: item.category || 'Snacks',
      image_url: item.image_url || '',
      stock_quantity: item.stock_quantity !== undefined ? item.stock_quantity : 50,
      is_freshly_prepared: Boolean(item.is_freshly_prepared),
      is_available: item.is_available,
    });
    setItemFeedback(null);
    setIsItemFormOpen(true);
  };

  const handleSaveItem = async (e) => {
    e.preventDefault();
    if (!itemFormData.name.trim()) {
      setItemFeedback({ type: 'error', text: 'Item name is required.' });
      return;
    }
    const parsedPrice = parseFloat(itemFormData.price);
    if (isNaN(parsedPrice) || parsedPrice <= 0) {
      setItemFeedback({ type: 'error', text: 'Price must be a valid positive number.' });
      return;
    }
    const parsedStock = Math.max(0, parseInt(itemFormData.stock_quantity) || 0);

    setIsItemSaving(true);
    setItemFeedback(null);
    try {
      const payload = {
        name: itemFormData.name.trim(),
        price: parsedPrice,
        category: itemFormData.category.trim(),
        image_url: itemFormData.image_url.trim() || null,
        stock_quantity: parsedStock,
        is_freshly_prepared: Boolean(itemFormData.is_freshly_prepared),
        is_available: Boolean(itemFormData.is_available) && parsedStock > 0,
      };

      if (editingItem) {
        await itemsApi.updateItem(editingItem.id, payload);
        setItemFeedback({ type: 'success', text: `Updated "${payload.name}" successfully!` });
      } else {
        await itemsApi.createItem(payload);
        setItemFeedback({ type: 'success', text: `Added "${payload.name}" to menu!` });
      }

      await fetchDashboardData(true);
      setTimeout(() => {
        setIsItemFormOpen(false);
        setEditingItem(null);
        setItemFeedback(null);
      }, 1000);
    } catch (err) {
      setItemFeedback({ type: 'error', text: err.message || 'Failed to save item.' });
    } finally {
      setIsItemSaving(false);
    }
  };

  const handleDeleteItem = async (item) => {
    const confirmed = window.confirm(
      `Are you sure you want to remove "${item.name}" from the menu?`
    );
    if (!confirmed) return;

    try {
      const res = await itemsApi.deleteItem(item.id);
      alert(res.message || `"${item.name}" was removed.`);
      await fetchDashboardData(true);
    } catch (err) {
      alert(`Could not delete item: ${err.message}`);
    }
  };

  // Filter columns
  const preparingOrders = orders.filter((o) => o.status === 'PREPARING');
  const readyOrders = orders.filter((o) => o.status === 'READY_FOR_PICKUP');
  const completedOrders = orders
    .filter((o) => o.status === 'COMPLETED')
    .slice(0, 15); // Show 15 most recent

  // If not logged in as Admin or Cafe Owner, show fast 1-tap switch prompt
  if (!user || (user.role !== 'ADMIN' && user.role !== 'OWNER' && user.role !== 'CAFE_OWNER')) {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex items-center justify-center p-4">
        <div className="bg-slate-800 rounded-3xl p-8 max-w-md w-full border border-slate-700 text-center shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-[#123B32]/20 text-purple-400 flex items-center justify-center mx-auto mb-4 border border-[#176B50]/30">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black">Cafe Manager & Admin Portal</h2>
          <p className="text-xs text-slate-400 mt-2">
            You must be signed in with Cafe Owner or Campus Admin credentials to access the live Kitchen Kanban board.
          </p>
          <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              to="/login"
              className="py-3 px-6 bg-[#123B32] hover:bg-[#F1EDE2]0 text-white font-extrabold text-xs rounded-2xl transition-all shadow-lg shadow-[#123B32]/20 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Sign In with Staff Account</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#1e1735] campus-vector-bg text-purple-100 flex flex-col">
      {/* Top Tablet & Mobile Command Header with Mobile Safe Area */}
      <div className="bg-[#2b214c]/95 border-b border-[#4a3b7d] px-3 sm:px-6 pb-2.5 sm:pb-3.5 sticky top-0 z-30 backdrop-blur-md header-safe-top shadow-sm">
        <div className="flex flex-col gap-2 sm:gap-2.5">
          {/* Row 1: Brand & User Navigation Controls */}
          <div className="flex items-center justify-between gap-1.5 sm:gap-2">
            {/* Left: Dynamic Cafe Brand & Role Indicator */}
            <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-[#123B32] flex items-center justify-center text-white shadow-md shadow-[#123B32]/20 shrink-0">
                <Flame className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1 sm:gap-2">
                  {isEditingCafeName ? (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const updated = await itemsApi.updateCafeName(cafeNameInput);
                        setCafeName(updated);
                        setIsEditingCafeName(false);
                      }}
                      className="flex items-center gap-1"
                    >
                      <input
                        type="text"
                        required
                        value={cafeNameInput}
                        onChange={(e) => setCafeNameInput(e.target.value)}
                        className="bg-[#1e1735] border border-purple-400 rounded-lg px-2 py-0.5 text-xs text-white font-bold focus:outline-none max-w-[110px] sm:max-w-none"
                        placeholder="Cafe Name"
                      />
                      <button
                        type="submit"
                        className="px-2 py-0.5 bg-[#123B32] hover:bg-[#176B50] text-white rounded-lg text-xs font-black shadow-xs cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditingCafeName(false)}
                        className="text-xs text-[#C6E56B] hover:text-white cursor-pointer px-1"
                      >
                        ✕
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
                      <h1 className="text-sm sm:text-lg font-black tracking-tight text-white truncate max-w-[95px] xs:max-w-[130px] sm:max-w-xs md:max-w-none">
                        {cafeName}
                      </h1>
                      <span className="text-purple-400 font-bold text-xs hidden sm:inline">• Kitchen Board</span>
                      <button
                        onClick={() => {
                          setCafeNameInput(cafeName);
                          setIsEditingCafeName(true);
                        }}
                        className="p-1 rounded-md text-[#C6E56B] hover:text-white hover:bg-purple-900/50 text-[11px] font-bold flex items-center gap-0.5 transition-colors cursor-pointer shrink-0"
                        title="Edit Cafe Name"
                      >
                        <Edit2 className="w-3 h-3 text-purple-400" />
                        <span className="hidden md:inline">Rename</span>
                      </button>
                    </div>
                  )}

                  <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-emerald-950/80 text-emerald-400 border border-emerald-800 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span>
                    Online
                  </span>
                </div>
                <p className="text-[10px] sm:text-[11px] text-[#C6E56B] font-medium hidden xs:block truncate">
                  Auto-syncing every 5s • Fast Low-Tap Operations
                </p>
              </div>
            </div>

            {/* Right: Customer View Link, Theme, User Pill, and Dedicated LOGOUT */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              {/* Customer View Link: Jump to Menu */}
              <Link
                to="/menu"
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#372b61] hover:bg-[#43336f] text-[#C6E56B] text-xs font-bold border border-[#4a3b7d] transition-all cursor-pointer shadow-2xs hover:scale-102 min-h-[38px] justify-center"
                title="Open Student/Customer Cafe Menu"
                aria-label="Open Student Cafe Menu"
              >
                <Utensils className="w-3.5 h-3.5 text-[#C6E56B] shrink-0" />
                <span className="font-bold">Cafe Menu</span>
              </Link>

              {/* PWA System Health / Diagnostics Trigger */}
              <button
                type="button"
                onClick={() => setShowPwaDiagModal(true)}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#2a1f4e] hover:bg-[#382b64] text-[#FAF8F2] text-xs font-bold border border-[#4a3b7d] transition-all cursor-pointer shadow-2xs min-h-[38px] justify-center"
                title="PWA System Health & Version Diagnostics"
                aria-label="PWA Diagnostics"
              >
                <Activity className="w-3.5 h-3.5 text-[#C6E56B] shrink-0" />
                <span className="hidden sm:inline font-bold">PWA Health</span>
              </button>

              {/* Theme Selector */}
              <div className="shrink-0">
                <ThemeSelector compact={true} />
              </div>

              {/* User Identity Chip */}
              <div className="hidden md:flex items-center gap-1.5 pl-2 border-l border-[#4a3b7d]">
                <div className="w-7 h-7 rounded-full bg-[#123B32]/30 text-[#C6E56B] border border-purple-400/40 font-black text-xs flex items-center justify-center shrink-0">
                  {user?.name?.charAt(0) || 'A'}
                </div>
                <div className="text-right leading-tight">
                  <div className="text-xs font-bold text-white truncate max-w-[100px]">{user?.name || 'Admin'}</div>
                  <div className="text-[9.5px] font-semibold text-[#C6E56B]">{user?.role === 'OWNER' ? '👨‍🍳 Cafe Owner' : '🛡️ Campus Admin'}</div>
                </div>
              </div>

              {/* DEDICATED LOGOUT BUTTON FROM ADMIN */}
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Log out of Admin / Kitchen Portal"
                className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-rose-500/25 hover:bg-rose-600 text-rose-200 hover:text-white border border-rose-500/50 text-xs font-black transition-all cursor-pointer shadow-xs active:scale-95 shrink-0 min-h-[38px]"
                title="Log out of Admin / Kitchen Portal"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0 text-rose-300" />
                <span className="inline font-bold">Logout</span>
              </button>
            </div>
          </div>

          {/* Row 2: Secondary Operational Actions (Stock, Refresh, Verify OTP) */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#3d2e68]">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                onClick={() => setShowItemStockModal(true)}
                className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#372b61] hover:bg-[#43336f] text-[#C6E56B] text-xs font-bold border border-[#4a3b7d] flex items-center gap-1.5 transition-colors cursor-pointer min-h-[36px]"
                title="Add items, adjust pricing, toggle live prep & manage stock"
              >
                <Package className="w-3.5 h-3.5 text-[#C6E56B] shrink-0" />
                <span className="text-xs font-bold">Menu & Stock</span>
              </button>

              <button
                onClick={() => fetchDashboardData(false)}
                disabled={isRefreshing}
                className="p-2 rounded-xl bg-[#372b61] hover:bg-[#43336f] text-[#C6E56B] border border-[#4a3b7d] transition-colors cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center"
                title="Refresh board"
                aria-label="Refresh live kitchen board"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-purple-400' : ''}`} />
              </button>
            </div>

            <button
              onClick={() => setIsOtpModalOpen(true)}
              className="px-3.5 sm:px-5 py-2 rounded-xl bg-[#123B32] hover:bg-[#176B50] active:scale-95 text-white font-black text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 shadow-md shadow-[#123B32]/20 transition-all cursor-pointer ring-2 ring-purple-400/40 shrink-0 min-h-[38px]"
            >
              <span className="font-mono text-sm sm:text-base font-bold">#</span>
              <span>VERIFY OTP</span>
            </button>
          </div>
        </div>
      </div>

      {/* Kanban Board Container */}
      <div className="flex-1 p-3 sm:p-6 pb-24 lg:pb-6 overflow-x-auto">
        <div className="max-w-7xl mx-auto">
          {/* Mobile Screen Orientation Column Selector (Visible on screens below lg) */}
          <div className="lg:hidden mb-3.5">
            <div className="flex items-center justify-between gap-1.5 bg-[#2b214c]/90 border border-[#4a3b7d] p-1.5 rounded-2xl backdrop-blur-md shadow-sm">
              <button
                type="button"
                onClick={() => setActiveMobileTab('PREPARING')}
                className={`flex-1 py-2 px-1.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeMobileTab === 'PREPARING'
                    ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                    : 'text-amber-400 hover:bg-[#372b61]'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0"></span>
                <span>COOKING</span>
                <span className="bg-slate-950/40 px-1.5 py-0.2 rounded-full text-[10px] font-mono">
                  {preparingOrders.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveMobileTab('READY')}
                className={`flex-1 py-2 px-1.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeMobileTab === 'READY'
                    ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                    : 'text-emerald-400 hover:bg-[#372b61]'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping shrink-0"></span>
                <span>READY</span>
                <span className="bg-slate-950/40 px-1.5 py-0.2 rounded-full text-[10px] font-mono">
                  {readyOrders.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveMobileTab('COMPLETED')}
                className={`flex-1 py-2 px-1.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeMobileTab === 'COMPLETED'
                    ? 'bg-[#123B32] text-[#FAF8F2] shadow-md shadow-[#123B32]/20'
                    : 'text-[#C6E56B] hover:bg-[#372b61]'
                }`}
              >
                <span>DONE</span>
                <span className="bg-slate-950/40 px-1.5 py-0.2 rounded-full text-[10px] font-mono">
                  {completedOrders.length}
                </span>
              </button>
            </div>
          </div>

          {/* 3 Columns Grid Container: On desktop shows all 3, on mobile adapts to active tab */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5 min-h-[calc(100dvh-200px)]">
            {/* COLUMN 1: PREPARING (Chef cooking) */}
            <div className={`bg-slate-950/50 rounded-3xl p-3.5 sm:p-4 border border-slate-800/80 flex flex-col ${activeMobileTab === 'PREPARING' ? 'flex' : 'hidden lg:flex'}`}>
            {/* Column Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-800 px-1">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-amber-500 animate-pulse"></div>
                <h2 className="font-extrabold text-sm text-slate-200 tracking-wide">
                  PREPARING
                </h2>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-500/20 text-amber-400 border border-amber-500/30">
                {preparingOrders.length}
              </span>
            </div>

            {/* Order Cards Container */}
            <div className="flex-1 overflow-y-auto mt-3.5 space-y-3 pr-1">
              {preparingOrders.length === 0 ? (
                <div className="h-48 flex flex-col items-center justify-center text-center text-slate-500 border border-dashed border-slate-800 rounded-2xl">
                  <Clock className="w-8 h-8 text-slate-600 mb-2" />
                  <span className="text-xs font-semibold">No orders currently cooking</span>
                  <span className="text-[11px] text-slate-600">New orders will chime here</span>
                </div>
              ) : (
                preparingOrders.map((order) => {
                  const elapsedMins = Math.max(
                    0,
                    Math.floor((Date.now() - new Date(order.created_at).getTime()) / 60000)
                  );
                  const isBusy = actionInProgress === order.id;

                  return (
                    <div
                      key={order.id}
                      className="bg-slate-900 border border-slate-800 hover:border-amber-500/50 rounded-2xl p-4 shadow-md transition-all flex flex-col justify-between"
                    >
                      <div>
                        {/* Header: Order ID & Timer */}
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-base font-black text-amber-400">
                              #{order.id}
                            </span>
                            <span className="text-xs font-bold text-slate-300">
                              {order.user?.name || 'Student'}
                            </span>
                          </div>
                          <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1 bg-slate-800 px-2 py-0.5 rounded-md">
                            <Clock className="w-3 h-3 text-amber-400" />
                            <span>{elapsedMins}m ago</span>
                          </span>
                        </div>

                        {/* VIP College Event Order Priority Banner */}
                        {(order.is_bulk || order.order_type === 'BULK_EVENT') && (
                          <div className="mt-2.5 mb-1 p-2.5 rounded-xl bg-linear-to-r from-purple-950/90 via-indigo-950/90 to-purple-950/90 border border-amber-500/50 text-[#C6E56B] shadow-xs">
                            <div className="flex items-center gap-1.5 text-[10.5px] font-black uppercase text-amber-300">
                              <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                              <span>College Event Bulk Order</span>
                              {order.department && <span className="text-[#C6E56B] font-bold">• {order.department}</span>}
                            </div>
                            <div className="text-xs font-black text-white mt-0.5">{order.event_title || 'VIP / Meeting Refreshment'}</div>
                            {order.event_time && (
                              <div className="text-[10px] text-amber-200 font-bold mt-0.5 flex items-center gap-1">
                                <Clock className="w-3 h-3 text-amber-400" />
                                <span>Target: {order.event_time}</span>
                              </div>
                            )}
                            {order.packaging_type && (
                              <div className="text-[10px] text-[#C6E56B] mt-0.5 font-medium">Serving: {order.packaging_type}</div>
                            )}
                            {order.special_instructions && (
                              <div className="text-[10px] text-[#C6E56B]/90 italic mt-1 font-medium bg-purple-900/40 p-1.5 rounded-lg border border-[#244B3F]/50">
                                Note: {order.special_instructions}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Items List */}
                        <div className="my-3 space-y-1.5 bg-slate-950/60 p-2.5 rounded-xl border border-slate-800/80">
                          {order.items.map((i) => (
                            <div key={i.id} className="flex items-center justify-between text-xs">
                              <span className="text-slate-200 font-bold">
                                {i.quantity}x {i.item?.name || 'Cafe Item'}
                              </span>
                              <span className="text-slate-400 text-[11px]">
                                ₹{(i.price_at_time * i.quantity).toFixed(0)}
                              </span>
                            </div>
                          ))}
                        </div>

                        {/* Payment & Total */}
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-extrabold text-slate-200">
                            Total: ₹{order.total_amount.toFixed(0)}
                          </span>
                          {order.payment_method === 'CASH' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold bg-amber-950/60 text-amber-300 px-2 py-0.5 rounded-md border border-amber-800/50">
                              <Banknote className="w-3 h-3" />
                              <span>Cash at Handover</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold bg-emerald-950/60 text-emerald-300 px-2 py-0.5 rounded-md border border-emerald-800/50">
                              <Smartphone className="w-3 h-3" />
                              <span>Paid Online</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* LOW-TAP ACTION: 1-Tap "Mark Ready" */}
                      <button
                        onClick={() => handleMoveToReady(order.id)}
                        disabled={isBusy}
                        className="mt-3.5 w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-98 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-md shadow-amber-500/20 transition-all cursor-pointer disabled:opacity-60"
                      >
                        <span>{isBusy ? 'Moving...' : 'MARK READY FOR PICKUP'}</span>
                        <ChevronRight className="w-4 h-4 stroke-[3]" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* COLUMN 2: READY FOR PICKUP (Waiting at counter for student OTP) */}
          <div className={`bg-slate-950/50 rounded-3xl p-3.5 sm:p-4 border border-slate-800/80 flex flex-col ${activeMobileTab === 'READY' ? 'flex' : 'hidden lg:flex'}`}>
            {/* Column Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-800 px-1">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-emerald-500 animate-ping"></div>
                <h2 className="font-extrabold text-sm text-slate-200 tracking-wide">
                  READY FOR PICKUP
                </h2>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                {readyOrders.length}
              </span>
            </div>

            {/* Order Cards Container */}
            <div className="flex-1 overflow-y-auto mt-3.5 space-y-3 pr-1">
              {readyOrders.length === 0 ? (
                <div className="h-48 flex flex-col items-center justify-center text-center text-slate-500 border border-dashed border-slate-800 rounded-2xl">
                  <Sparkles className="w-8 h-8 text-slate-600 mb-2" />
                  <span className="text-xs font-semibold">Counter is clear</span>
                  <span className="text-[11px] text-slate-600">Finished trays waiting for OTP show here</span>
                </div>
              ) : (
                readyOrders.map((order) => {
                  const isCash = order.payment_method === 'CASH';

                  return (
                    <div
                      key={order.id}
                      className="bg-slate-900 border border-emerald-800/60 hover:border-emerald-500 rounded-2xl p-4 shadow-md transition-all flex flex-col justify-between"
                    >
                      <div>
                        {/* Header: Order ID & Student */}
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-base font-black text-emerald-400">
                              #{order.id}
                            </span>
                            <span className="text-xs font-bold text-slate-200">
                              {order.user?.name || 'Student'}
                            </span>
                          </div>
                          <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-950 text-emerald-300 border border-emerald-700/60 px-2 py-0.5 rounded-full">
                            Waiting for OTP
                          </span>
                        </div>

                        {/* VIP College Event Order Priority Banner */}
                        {(order.is_bulk || order.order_type === 'BULK_EVENT') && (
                          <div className="mt-2.5 mb-1 p-2.5 rounded-xl bg-linear-to-r from-purple-950/90 via-indigo-950/90 to-purple-950/90 border border-emerald-500/50 text-[#C6E56B] shadow-xs">
                            <div className="flex items-center gap-1.5 text-[10.5px] font-black uppercase text-emerald-300">
                              <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                              <span>College Event Ready</span>
                              {order.department && <span className="text-[#C6E56B] font-bold">• {order.department}</span>}
                            </div>
                            <div className="text-xs font-black text-white mt-0.5">{order.event_title || 'VIP / Meeting Refreshment'}</div>
                            {order.packaging_type && (
                              <div className="text-[10px] text-[#C6E56B] mt-0.5 font-medium">Serving: {order.packaging_type}</div>
                            )}
                          </div>
                        )}

                        {/* Items List */}
                        <div className="my-3 space-y-1 bg-slate-950/60 p-2.5 rounded-xl border border-slate-800/80">
                          {order.items.map((i) => (
                            <div key={i.id} className="text-xs text-slate-300 font-bold">
                              {i.quantity}x {i.item?.name || 'Cafe Item'}
                            </div>
                          ))}
                        </div>

                        {/* Cash Alert Indicator */}
                        {isCash ? (
                          <div className="p-2 rounded-xl bg-rose-950/70 border border-rose-800 text-rose-300 text-xs font-bold flex items-center justify-between">
                            <span className="flex items-center gap-1.5">
                              <Banknote className="w-4 h-4 text-rose-400" />
                              <span>Cash Collect:</span>
                            </span>
                            <span className="font-black text-sm text-white">
                              ₹{order.total_amount.toFixed(0)}
                            </span>
                          </div>
                        ) : (
                          <div className="p-2 rounded-xl bg-emerald-950/60 border border-emerald-800/60 text-emerald-300 text-xs font-bold flex items-center gap-1.5">
                            <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Paid via UPI (₹{order.total_amount.toFixed(0)})</span>
                          </div>
                        )}
                      </div>

                      {/* LOW-TAP ACTION: Open Verify OTP Modal */}
                      <button
                        onClick={() => setIsOtpModalOpen(true)}
                        className="mt-3.5 w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-98 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/20 transition-all cursor-pointer"
                      >
                        <span className="font-mono text-sm">#</span>
                        <span>ENTER OTP TO HANDOVER</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* COLUMN 3: RECENT COMPLETED (Handed over today) */}
          <div className={`bg-slate-950/50 rounded-3xl p-3.5 sm:p-4 border border-slate-800/80 flex flex-col ${activeMobileTab === 'COMPLETED' ? 'flex' : 'hidden lg:flex'}`}>
            {/* Column Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-800 px-1">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-slate-500"></div>
                <h2 className="font-extrabold text-sm text-slate-400 tracking-wide">
                  RECENT COMPLETED
                </h2>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-800 text-slate-400">
                {completedOrders.length}
              </span>
            </div>

            {/* Order Cards Container */}
            <div className="flex-1 overflow-y-auto mt-3.5 space-y-2.5 pr-1">
              {completedOrders.length === 0 ? (
                <div className="h-48 flex flex-col items-center justify-center text-center text-slate-600 border border-dashed border-slate-800 rounded-2xl">
                  <CheckCircle2 className="w-8 h-8 text-slate-700 mb-2" />
                  <span className="text-xs font-semibold">No handovers completed yet</span>
                </div>
              ) : (
                completedOrders.map((order) => {
                  const completedTime = new Date(order.created_at).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  });

                  return (
                    <div
                      key={order.id}
                      className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-3 text-xs flex items-center justify-between"
                    >
                      <div>
                        <div className="flex items-center gap-2 font-bold text-slate-300">
                          <span>#{order.id}</span>
                          <span className="text-slate-400 font-normal">{order.user?.name}</span>
                          <span className="text-[10px] text-slate-500">• {completedTime}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                          {order.items.map((i) => `${i.quantity}x ${i.item?.name}`).join(', ')}
                        </div>
                      </div>

                      <div className="text-right shrink-0 pl-2">
                        <span className="font-extrabold text-slate-300">₹{order.total_amount.toFixed(0)}</span>
                        <div className="text-[10px] text-emerald-400 font-bold flex items-center gap-0.5 justify-end">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Handed Over</span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>

      {/* FLOATING ACTION: VERIFY PICKUP BUTTON ON MOBILE/TABLET */}
      <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 pb-safe">
        <button
          onClick={() => setIsOtpModalOpen(true)}
          className="h-12 sm:h-14 px-4 sm:px-6 rounded-2xl bg-[#123B32]/95 hover:bg-[#176B50] backdrop-blur-md text-white font-black text-xs sm:text-sm flex items-center gap-2 sm:gap-2.5 shadow-xl shadow-purple-900/40 ring-2 ring-purple-400/40 active:scale-95 transition-all cursor-pointer"
        >
          <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-white text-[#176B50] flex items-center justify-center font-black text-xs sm:text-sm">
            #
          </div>
          <span>VERIFY OTP</span>
        </button>
      </div>

      {/* OTP NUMPAD MODAL */}
      <OtpNumpadModal
        isOpen={isOtpModalOpen}
        onClose={() => setIsOtpModalOpen(false)}
        onOrderCompleted={() => fetchDashboardData(true)}
      />

      {/* COMPREHENSIVE MENU & ITEMS MANAGER MODAL */}
      {showItemStockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/85 backdrop-blur-md overflow-y-auto pt-safe pb-safe">
          <div className="bg-[#2b214c] border border-[#4a3b7d] rounded-3xl max-w-2xl w-full p-3.5 sm:p-6 shadow-2xl my-auto text-purple-100 max-h-[90dvh] flex flex-col">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 sm:pb-4 border-b border-[#3d2e68] mb-3 sm:mb-4 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#F1EDE2]0/20 border border-[#176B50]/30 flex items-center justify-center text-[#C6E56B]">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-white">Cafe Menu & Inventory Stock Manager</h3>
                  <p className="text-[11px] text-[#C6E56B]">
                    Set arrival stock, pricing, live prep tags & quick restock
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {!isItemFormOpen && (
                  <button
                    onClick={handleStartAddItem}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#123B32] hover:bg-[#176B50] text-white font-black text-xs transition-colors cursor-pointer shadow-md shadow-[#123B32]/20"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                )}
                <button
                  onClick={() => {
                    setShowItemStockModal(false);
                    setIsItemFormOpen(false);
                    setEditingItem(null);
                  }}
                  className="p-1.5 text-purple-400 hover:text-white rounded-lg hover:bg-[#372b61] transition-colors cursor-pointer"
                  title="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Inline Add / Edit Form */}
            {isItemFormOpen && (
              <form onSubmit={handleSaveItem} className="bg-[#1e1735] border border-[#4a3b7d] rounded-2xl p-4 mb-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-xs text-[#C6E56B] flex items-center gap-1.5">
                    {editingItem ? <Edit2 className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    {editingItem ? `Edit Item: "${editingItem.name}"` : 'Create New Menu Item'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsItemFormOpen(false);
                      setEditingItem(null);
                    }}
                    className="text-[11px] text-purple-400 hover:text-white font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>

                {itemFeedback && (
                  <div className={`p-2.5 rounded-xl text-xs font-bold flex items-center gap-2 ${
                    itemFeedback.type === 'success'
                      ? 'bg-emerald-950/70 border border-emerald-800 text-emerald-300'
                      : 'bg-rose-950/70 border border-rose-800 text-rose-300'
                  }`}>
                    {itemFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                    )}
                    <span>{itemFeedback.text}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-bold text-[#C6E56B] mb-1">Item Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Charmuri (Live Mix)"
                      value={itemFormData.name}
                      onChange={(e) => setItemFormData({ ...itemFormData, name: e.target.value })}
                      className="w-full bg-[#2b214c] border border-[#4a3b7d] rounded-xl px-3 py-2 text-white placeholder-purple-400/50 focus:outline-none focus:border-[#176B50] font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#C6E56B] mb-1">Category *</label>
                    <select
                      value={itemFormData.category}
                      onChange={(e) => setItemFormData({ ...itemFormData, category: e.target.value })}
                      className="w-full bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] text-[#1B2420] dark:text-[#FAF8F2] rounded-xl px-3 py-2 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#176B50] cursor-pointer"
                    >
                      <option value="Snacks">Snacks</option>
                      <option value="Beverages">Beverages</option>
                      <option value="Meals">Meals</option>
                      <option value="Desserts">Desserts</option>
                      <option value="Breakfast">Breakfast</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#C6E56B] mb-1">Price (₹) *</label>
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      required
                      placeholder="e.g. 35"
                      value={itemFormData.price}
                      onChange={(e) => setItemFormData({ ...itemFormData, price: e.target.value })}
                      className="w-full bg-[#2b214c] border border-[#4a3b7d] rounded-xl px-3 py-2 text-white placeholder-purple-400/50 focus:outline-none focus:border-[#176B50] font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#C6E56B] mb-1">
                      Current / Arrival Stock Quantity *
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      placeholder="e.g. 50"
                      value={itemFormData.stock_quantity}
                      onChange={(e) => setItemFormData({ ...itemFormData, stock_quantity: e.target.value })}
                      className="w-full bg-[#2b214c] border border-[#4a3b7d] rounded-xl px-3 py-2 text-white placeholder-purple-400/50 focus:outline-none focus:border-[#176B50] font-bold"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-[#C6E56B] mb-1">Image URL (Optional)</label>
                    <input
                      type="url"
                      placeholder="https://images.unsplash.com/..."
                      value={itemFormData.image_url}
                      onChange={(e) => setItemFormData({ ...itemFormData, image_url: e.target.value })}
                      className="w-full bg-[#2b214c] border border-[#4a3b7d] rounded-xl px-3 py-2 text-white placeholder-purple-400/50 focus:outline-none focus:border-[#176B50] font-medium"
                    />
                  </div>

                  {/* Prepared Live Tag Checkbox */}
                  <div className="col-span-1 sm:col-span-2 p-3 rounded-xl bg-[#2b214c] border border-[#4a3b7d]">
                    <label className="flex items-start gap-2.5 cursor-pointer select-none text-xs text-[#C6E56B] font-bold">
                      <input
                        type="checkbox"
                        checked={itemFormData.is_freshly_prepared}
                        onChange={(e) => setItemFormData({ ...itemFormData, is_freshly_prepared: e.target.checked })}
                        className="w-4 h-4 mt-0.5 accent-amber-500 rounded"
                      />
                      <div>
                        <span className="flex items-center gap-1.5 text-white font-black">
                          <Flame className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                          <span>Prepared Live on Order (e.g. Tea, Charmuri, Sweet Corn)</span>
                        </span>
                        <span className="text-[11px] text-[#C6E56B]/80 font-normal block mt-0.5">
                          Only check this if item is made fresh at the counter. Items not checked have no live tag.
                        </span>
                      </div>
                    </label>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-[#C6E56B] font-bold">
                    <input
                      type="checkbox"
                      checked={itemFormData.is_available}
                      onChange={(e) => setItemFormData({ ...itemFormData, is_available: e.target.checked })}
                      className="w-4 h-4 accent-purple-600 rounded"
                    />
                    <span>Available immediately on student menu</span>
                  </label>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsItemFormOpen(false);
                        setEditingItem(null);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#372b61] hover:bg-[#43336f] text-[#C6E56B] font-bold text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isItemSaving}
                      className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#123B32] hover:bg-[#176B50] text-white font-extrabold text-xs shadow-md shadow-[#123B32]/20 transition-all cursor-pointer"
                    >
                      {isItemSaving ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      <span>{isItemSaving ? 'Saving...' : editingItem ? 'Save Changes' : 'Create Item'}</span>
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* Items List */}
            <div className="flex items-center justify-between text-[11px] font-extrabold text-[#C6E56B] uppercase tracking-wider mb-2">
              <span>All Cafe Items ({items.length})</span>
              <span>Stock & Quick Arrival Add</span>
            </div>

            <div className="divide-y divide-[#3d2e68] flex-1 min-h-0 overflow-y-auto pr-1">
              {items.map((item) => {
                const stock = item.stock_quantity !== undefined ? item.stock_quantity : 50;
                const isOutOfStock = stock <= 0 || !item.is_available;

                return (
                  <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-[#34265f]/50 px-2 rounded-xl transition-colors">
                    <div className="flex items-center gap-3 min-w-0">
                      {/* Thumbnail Image */}
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.name}
                          className="w-10 h-10 rounded-lg object-cover bg-[#1e1735] shrink-0 border border-[#4a3b7d]"
                          onError={(e) => {
                            e.target.style.display = 'none';
                          }}
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-[#1e1735] text-purple-400 flex items-center justify-center shrink-0 border border-[#4a3b7d]">
                          <ImageIcon className="w-4 h-4 text-purple-400" />
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="font-extrabold text-purple-100 truncate flex items-center gap-1.5">
                          <span>{item.name}</span>
                          {item.is_freshly_prepared && (
                            <span className="text-[10px] text-amber-300 font-extrabold px-1.5 py-0.2 rounded bg-amber-500/20 border border-amber-500/30">
                              🔥 Live
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-purple-400 flex items-center gap-2 mt-0.5">
                          <span className="font-bold text-[#C6E56B]">₹{item.price.toFixed(0)}</span>
                          <span>•</span>
                          <span className="px-1.5 py-0.2 rounded bg-[#372b61] text-[#C6E56B] font-medium text-[10px]">
                            {item.category}
                          </span>
                          <span>•</span>
                          <span className={`font-bold ${isOutOfStock ? 'text-rose-400' : 'text-emerald-400'}`}>
                            Stock: {stock}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {/* Quick Restock batch pills */}
                      <div className="flex items-center gap-1 mr-1">
                        {[10, 25, 50].map((addQty) => (
                          <button
                            key={addQty}
                            type="button"
                            onClick={() => handleRestock(item.id, addQty)}
                            className="px-1.5 py-0.5 rounded-md bg-[#372b61] hover:bg-[#123B32] hover:text-white text-[10px] font-extrabold text-[#C6E56B] transition-colors cursor-pointer"
                            title={`Add +${addQty} to stock when batch arrives`}
                          >
                            +{addQty}
                          </button>
                        ))}
                      </div>

                      {/* Stock Status Toggle Button */}
                      <button
                        onClick={() => handleToggleItem(item.id)}
                        className={`px-2.5 py-1 rounded-lg font-black text-[11px] flex items-center gap-1 transition-all cursor-pointer ${
                          !isOutOfStock
                            ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800 hover:bg-emerald-900/60'
                            : 'bg-rose-950/80 text-rose-400 border border-rose-800 hover:bg-rose-900/60'
                        }`}
                        title="Click to toggle In Stock / Sold Out"
                      >
                        {!isOutOfStock ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>In Stock</span>
                          </>
                        ) : (
                          <>
                            <AlertCircle className="w-3 h-3" />
                            <span>Sold Out</span>
                          </>
                        )}
                      </button>

                      {/* Edit Item Button */}
                      <button
                        onClick={() => handleStartEditItem(item)}
                        className="p-1.5 text-[#C6E56B] hover:text-amber-400 hover:bg-[#372b61] rounded-lg transition-colors cursor-pointer"
                        title="Edit Item Details"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>

                      {/* Delete Item Button */}
                      <button
                        onClick={() => handleDeleteItem(item)}
                        className="p-1.5 text-[#C6E56B] hover:text-rose-400 hover:bg-[#372b61] rounded-lg transition-colors cursor-pointer"
                        title="Delete Item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Docked Bottom Command Bar for Admin/Kitchen (Quick thumb actions) */}
      <nav
        aria-label="Admin mobile quick navigation"
        className="fixed bottom-0 left-0 right-0 z-40 bg-[#2b214c]/95 border-t border-[#4a3b7d] backdrop-blur-md px-2 py-1.5 pb-safe flex items-center justify-around shadow-lg lg:hidden"
      >
        <button
          type="button"
          onClick={() => setActiveMobileTab('PREPARING')}
          className={`flex-1 py-1.5 px-1 rounded-xl text-center text-[11px] font-bold transition-all flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer ${
            activeMobileTab === 'PREPARING'
              ? 'bg-amber-500 text-slate-950 shadow-xs'
              : 'text-[#C6E56B] hover:bg-[#372b61]'
          }`}
          aria-label="View cooking orders"
        >
          <div className="relative">
            <Flame className="w-4 h-4" />
            {preparingOrders.length > 0 && (
              <span className="absolute -top-1 -right-2.5 w-3.5 h-3.5 rounded-full bg-slate-900 text-amber-300 text-[9px] font-black flex items-center justify-center shadow-xs">
                {preparingOrders.length}
              </span>
            )}
          </div>
          <span>Cooking</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveMobileTab('READY')}
          className={`flex-1 py-1.5 px-1 rounded-xl text-center text-[11px] font-bold transition-all flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer ${
            activeMobileTab === 'READY'
              ? 'bg-emerald-500 text-slate-950 shadow-xs'
              : 'text-[#C6E56B] hover:bg-[#372b61]'
          }`}
          aria-label="View ready orders"
        >
          <div className="relative">
            <Sparkles className="w-4 h-4" />
            {readyOrders.length > 0 && (
              <span className="absolute -top-1 -right-2.5 w-3.5 h-3.5 rounded-full bg-slate-900 text-emerald-300 text-[9px] font-black flex items-center justify-center shadow-xs">
                {readyOrders.length}
              </span>
            )}
          </div>
          <span>Ready</span>
        </button>

        <button
          type="button"
          onClick={() => setIsOtpModalOpen(true)}
          className="flex-1 py-1.5 px-1 rounded-xl text-center text-[11px] font-black text-white bg-[#123B32] hover:bg-[#176B50] transition-all flex flex-col items-center justify-center gap-0.5 min-h-[44px] shadow-sm cursor-pointer mx-1"
          aria-label="Verify customer OTP"
        >
          <span className="font-mono text-sm leading-none font-bold">#</span>
          <span>OTP</span>
        </button>

        <button
          type="button"
          onClick={() => setShowItemStockModal(true)}
          className="flex-1 py-1.5 px-1 rounded-xl text-center text-[11px] font-bold text-[#C6E56B] hover:bg-[#372b61] transition-all flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer"
          aria-label="Manage menu and stock"
        >
          <Package className="w-4 h-4" />
          <span>Stock</span>
        </button>

        <button
          type="button"
          onClick={handleLogout}
          title="Sign Out / Logout"
          className="flex-1 py-1.5 px-1 rounded-xl text-center text-[11px] font-bold text-rose-400 hover:text-white hover:bg-rose-600/40 transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 min-h-[44px]"
          aria-label="Log out of Admin Portal"
        >
          <LogOut className="w-4 h-4 text-rose-400" />
          <span>Logout</span>
        </button>
      </nav>

      <PwaDiagnosticsModal
        isOpen={showPwaDiagModal}
        onClose={() => setShowPwaDiagModal(false)}
      />
    </div>
  );
}
