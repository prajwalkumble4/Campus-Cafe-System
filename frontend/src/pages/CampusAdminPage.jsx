import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  BarChart3,
  TrendingUp,
  Clock,
  Users,
  ShoppingBag,
  Store,
  Sparkles,
  RefreshCw,
  LogOut,
  Flame,
  Coffee,
  CheckCircle,
  CheckCircle2,
  Building2,
  Megaphone,
  IndianRupee,
  Layers,
  Plus,
  X,
  AlertCircle,
  AlertTriangle,
  Loader2,
  Trash2,
  ShieldCheck,
  ChevronDown,
  Check,
  Search,
  FileText
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ordersApi } from '../api/orders';
import { itemsApi } from '../api/items';
import { getPasswordValidationState, formatInitCapInput, toInitCap, isInitCapValid } from '../utils/usernameValidator';
import { getOrderCollectedRevenue } from '../utils/revenue';
import {
  provisionOwnerUserInFirestore,
  subscribeToCafes,
  fetchCafesFromFirestore,
  saveCafeToFirestore,
  sanitizeCafeList,
  clearAllInsightsAndOrders,
} from '../services/cafeSyncService';
import { setCriticalOperation } from '../services/pwaUpdateService';
import ThemeSelector from '../components/ThemeSelector';
import LogoutModal from '../components/LogoutModal';
import OrderHistorySearchSection from '../components/OrderHistorySearchSection';

export default function CampusAdminPage() {
  const { logout } = useAuth();
  const [orders, setOrders] = useState([]);
  const [, setItems] = useState([]);
  const [cafes, setCafes] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedCafe, setSelectedCafe] = useState('ALL');
  const [isOutletDropdownOpen, setIsOutletDropdownOpen] = useState(false);
  const [outletSearchQuery, setOutletSearchQuery] = useState('');
  const outletDropdownRef = useRef(null);

  useEffect(() => {
    if (!isOutletDropdownOpen) return;
    const handlePointerDown = (e) => {
      if (outletDropdownRef.current && !outletDropdownRef.current.contains(e.target)) {
        setIsOutletDropdownOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsOutletDropdownOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOutletDropdownOpen]);
  const [adminSection, setAdminSection] = useState('TIMINGS');
  const [expandedAdminCafeName, setExpandedAdminCafeName] = useState(null);
  const [expandedAdminOrderId, setExpandedAdminOrderId] = useState(null);
  const [announcement, setAnnouncement] = useState(() => localStorage.getItem('campus_announcement') || 'Welcome to Campus Cafe! Order ahead to skip queues and pick up instantly with your 4-digit OTP.');
  const [isEditingAnnouncement, setIsEditingAnnouncement] = useState(false);
  const [tempAnnouncement, setTempAnnouncement] = useState(announcement);

  // Modal for Provisioning New Cafe & Owner
  const [isNewCafeModalOpen, setIsNewCafeModalOpen] = useState(false);
  const [newCafeForm, setNewCafeForm] = useState({
    name: '',
    college: '',
    campus_address: '', // Exact in-college address: STRICTLY MANDATORY!
    location: '',
    latitude: '',
    longitude: '',
    timing: 'Mon–Fri: 8:00 AM – 5:00 PM | Sat: 8:00 AM – 2:00 PM | Sun: Holiday',
    tagline: '',
    ownerName: '',
    ownerPhone: '',
    ownerUsername: '',
    ownerPassword: '',
    upiId: '',
  });
  const [isProvisioning, setIsProvisioning] = useState(false);
  const [isFetchingAdminCoords, setIsFetchingAdminCoords] = useState(false);
  const [provisionedSuccess, setProvisionedSuccess] = useState(null);
  const [provisionError, setProvisionError] = useState(null);

  // Direct Admin Cafe Deletion & Insights Reset Modals
  const [cafeToDelete, setCafeToDelete] = useState(null);
  const [clearInsightsOnDelete, setClearInsightsOnDelete] = useState(false);
  const [isDeletingCafe, setIsDeletingCafe] = useState(false);
  const [isClearInsightsModalOpen, setIsClearInsightsModalOpen] = useState(false);
  const [isClearingInsights, setIsClearingInsights] = useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [adminNotice, setAdminNotice] = useState(null);

  // Prevent PWA background auto-reload while Admin is typing in any modal form
  useEffect(() => {
    setCriticalOperation(Boolean(isNewCafeModalOpen || cafeToDelete || isClearInsightsModalOpen));
    return () => setCriticalOperation(false);
  }, [isNewCafeModalOpen, cafeToDelete, isClearInsightsModalOpen]);

  const handleOpenNewCafeModal = () => {
    setNewCafeForm({
      name: '',
      college: '',
      campus_address: '',
      location: '',
      latitude: '',
      longitude: '',
      timing: 'Mon–Fri: 8:00 AM – 5:00 PM | Sat: 8:00 AM – 2:00 PM | Sun: Holiday',
      tagline: '',
      ownerName: '',
      ownerPhone: '',
      ownerUsername: '',
      ownerPassword: '',
      upiId: '',
    });
    setProvisionedSuccess(null);
    setProvisionError(null);
    setIsNewCafeModalOpen(true);
  };

  const handleFetchAdminCoords = async () => {
    const queryStr = [newCafeForm.campus_address, newCafeForm.college].filter(Boolean).join(', ').trim();
    if (!queryStr) {
      setProvisionError('Enter a College or Campus Location first to fetch its latitude and longitude.');
      return;
    }
    setProvisionError(null);
    setIsFetchingAdminCoords(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(queryStr)}`
      );
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        setNewCafeForm((prev) => ({
          ...prev,
          latitude: parseFloat(Number(data[0].lat).toFixed(6)),
          longitude: parseFloat(Number(data[0].lon).toFixed(6)),
        }));
      } else {
        setProvisionError('Could not find coordinates for that address. Try including city/area name, or enter manually.');
      }
    } catch {
      setProvisionError('Failed to fetch coordinates. Please check your internet connection or enter manually.');
    } finally {
      setIsFetchingAdminCoords(false);
    }
  };

  const handleCafeNameChange = (val) => {
    const formatted = formatInitCapInput(val);
    const slug = formatted.toLowerCase().replace(/[^a-z0-9]/g, '');
    setNewCafeForm((prev) => ({
      ...prev,
      name: formatted,
      ownerUsername: prev.ownerUsername || (slug ? `${slug}@cafeowner` : ''),
      upiId: prev.upiId || (slug ? `${slug}@okaxis` : ''),
    }));
  };

  const handleProvisionSubmit = async (e) => {
    e.preventDefault();
    setProvisionError(null);

    const cafeNameTrimmed = toInitCap(newCafeForm.name);
    const ownerNameTrimmed = toInitCap(newCafeForm.ownerName);
    let ownerUsername = (newCafeForm.ownerUsername || '').trim().toLowerCase();
    const ownerPassword = newCafeForm.ownerPassword.trim();
    const cleanPhone = newCafeForm.ownerPhone.replace(/\D/g, '').slice(-10);
    const upiIdTrimmed = newCafeForm.upiId.trim();

    const campusAddressTrimmed = (newCafeForm.campus_address || newCafeForm.location || '').trim();
    const collegeTrimmed = (newCafeForm.college || '').trim();
    const parsedLat = parseFloat(newCafeForm.latitude);
    const parsedLon = parseFloat(newCafeForm.longitude);
    const lat = !isNaN(parsedLat) ? parsedLat : null;
    const lon = !isNaN(parsedLon) ? parsedLon : null;

    if (!cafeNameTrimmed || !isInitCapValid(cafeNameTrimmed)) {
      setProvisionError('Please enter the Cafe Outlet Name in InitCap format (each word starting with uppercase).');
      return;
    }
    if (!campusAddressTrimmed || campusAddressTrimmed.length < 5) {
      setProvisionError('Mandatory In-Campus Location Required: You must specify where this cafe is located inside the college (e.g., Centenary Block, Ground Floor, Near Main Auditorium).');
      return;
    }
    if (!ownerNameTrimmed || !isInitCapValid(ownerNameTrimmed)) {
      setProvisionError('Please enter the Cafe Owner Full Name in InitCap format (each word starting with uppercase).');
      return;
    }
    if (!ownerUsername) {
      ownerUsername = `${cafeNameTrimmed.toLowerCase().replace(/[^a-z0-9]/g, '')}@cafeowner`;
    }
    if (!ownerUsername.endsWith('@cafeowner')) {
      ownerUsername = `${ownerUsername.split('@')[0]}@cafeowner`;
    }
    const ownerPwdValidation = getPasswordValidationState(ownerPassword);
    if (!ownerPwdValidation.isValid) {
      setProvisionError(
        'Password incomplete: Must include at least 8 characters, an uppercase letter, a lowercase letter, a number, and a special character.'
      );
      return;
    }
    if (cleanPhone.length !== 10) {
      setProvisionError('Please enter a valid 10-digit mobile number.');
      return;
    }

    setIsProvisioning(true);
    try {
      // 1. Create Cafe in cafes list with mandatory campus location & 1km GPS coordinates
      const cafePayload = {
        name: cafeNameTrimmed,
        ownerName: ownerNameTrimmed,
        college: collegeTrimmed,
        campus_address: campusAddressTrimmed,
        location: campusAddressTrimmed,
        latitude: lat,
        longitude: lon,
        geofenceRadiusKm: 1.0,
        timing: newCafeForm.timing.trim() || 'Mon–Fri: 8:00 AM – 5:00 PM | Sat: 8:00 AM – 2:00 PM | Sun: Holiday',
        tagline: newCafeForm.tagline.trim(),
        upiId: upiIdTrimmed || `${cafeNameTrimmed.toLowerCase().replace(/[^a-z0-9]/g, '')}@okaxis`,
        badge: 'New Outlet',
        image: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=600&q=80',
      };
      await itemsApi.createCafe(cafePayload);

      // Persist in-campus location and geofence GPS in localStorage
      localStorage.setItem(
        `campus_cafe_location_${cafeNameTrimmed}`,
        JSON.stringify({
          college: collegeTrimmed,
          campus_address: campusAddressTrimmed,
          latitude: lat,
          longitude: lon,
          geofenceRadiusKm: 1.0,
          updated_at: new Date().toISOString(),
        })
      );

      // 2. Provision Owner User in users list
      const usersList = JSON.parse(localStorage.getItem('campus_cafe_offline_users') || '[]');
      const existingUserIdx = usersList.findIndex(
        (u) => (u.username && u.username.toLowerCase() === ownerUsername) || (u.phone && u.phone.includes(cleanPhone))
      );
      const newOwnerUser = {
        id: Date.now(),
        username: ownerUsername,
        name: ownerNameTrimmed,
        email: `${ownerUsername.split('@')[0]}@campuscafe.edu`,
        phone: `+91 ${cleanPhone}`,
        password: ownerPassword,
        role: 'OWNER',
        userType: 'Cafe Owner',
        cafeName: cafeNameTrimmed,
        ownerNames: ownerNameTrimmed,
        avatar: `https://api.dicebear.com/7.x/bottts/svg?seed=${ownerUsername}`,
      };
      if (existingUserIdx >= 0) {
        usersList[existingUserIdx] = newOwnerUser;
      } else {
        usersList.push(newOwnerUser);
      }
      localStorage.setItem('campus_cafe_offline_users', JSON.stringify(usersList));

      // Provision Owner User in Cloud Firestore (Global Sync across all devices)
      try {
        await provisionOwnerUserInFirestore(newOwnerUser);
      } catch (fsOwnerErr) {
        console.warn('Firestore owner provisioning notice:', fsOwnerErr);
      }

      // 3. Save Cafe UPI ID
      if (upiIdTrimmed) {
        localStorage.setItem(`campus_cafe_upi_${cafeNameTrimmed}`, upiIdTrimmed);
      }

      setProvisionedSuccess({
        cafeName: cafeNameTrimmed,
        ownerName: ownerNameTrimmed,
        username: ownerUsername,
        password: ownerPassword,
        phone: `+91 ${cleanPhone}`,
        upiId: upiIdTrimmed || `${cafeNameTrimmed.toLowerCase().replace(/[^a-z0-9]/g, '')}@okaxis`,
      });

      // Refresh page cafes data
      fetchCampusData();
    } catch (err) {
      console.error('Provisioning error:', err);
      setProvisionError(err.message || 'Failed to provision cafe and owner.');
    } finally {
      setIsProvisioning(false);
    }
  };

  const handleApproveCafeDeletion = (cafeName) => {
    const matched = cafes.find((c) => c.name === cafeName) || { name: cafeName };
    setClearInsightsOnDelete(false);
    setCafeToDelete(matched);
  };

  const handleConfirmDeleteCafe = async () => {
    if (!cafeToDelete?.name) return;
    setIsDeletingCafe(true);
    try {
      await itemsApi.approveCafeDeletion(cafeToDelete.name);
      if (clearInsightsOnDelete) {
        await clearAllInsightsAndOrders();
        setOrders([]);
      }
      if (selectedCafe === cafeToDelete.name) {
        setSelectedCafe('ALL');
      }
      setAdminNotice(
        clearInsightsOnDelete
          ? `Cafe "${cafeToDelete.name}" deleted and all insights cleared for a fresh start.`
          : `Cafe "${cafeToDelete.name}" has been deleted successfully.`
      );
      setTimeout(() => setAdminNotice(null), 5000);
      setCafeToDelete(null);
      fetchCampusData(true);
    } catch (err) {
      console.error('Failed to delete cafe:', err);
      alert(err.message || 'Failed to delete cafe.');
    } finally {
      setIsDeletingCafe(false);
    }
  };

  const handleConfirmClearInsights = async () => {
    setIsClearingInsights(true);
    try {
      await clearAllInsightsAndOrders();
      setOrders([]);
      setIsClearInsightsModalOpen(false);
      setAdminNotice('All previous insights and order analytics have been cleared. Fresh insights will be recorded for new cafes.');
      setTimeout(() => setAdminNotice(null), 5000);
    } catch (err) {
      console.error('Failed to clear insights:', err);
      alert(err.message || 'Failed to clear insights.');
    } finally {
      setIsClearingInsights(false);
    }
  };

  const handleRejectCafeDeletion = async (cafeName) => {
    try {
      await itemsApi.rejectCafeDeletion(cafeName);
      alert(`Deletion request for "${cafeName}" was declined.`);
      fetchCampusData();
    } catch (err) {
      console.error('Failed to decline deletion request:', err);
      alert(err.message || 'Failed to decline request.');
    }
  };

  const fetchCampusData = async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const [ordersData, itemsData, cafesData] = await Promise.all([
        ordersApi.getAllOrders(),
        itemsApi.getItems(false),
        itemsApi.getCafes(true),
      ]);
      const safeOrders = Array.isArray(ordersData) ? ordersData : [];
      const safeItems = Array.isArray(itemsData) ? itemsData : [];
      const safeCafes = Array.isArray(cafesData) ? cafesData : [];

      setOrders((prev) => {
        if (
          prev.length === safeOrders.length &&
          prev.every((o, idx) => o.id === safeOrders[idx].id && o.status === safeOrders[idx].status)
        ) {
          return prev;
        }
        return safeOrders;
      });

      setItems((prev) => {
        if (
          prev.length === safeItems.length &&
          prev.every((item, idx) => item.id === safeItems[idx]?.id && item.stock_quantity === safeItems[idx]?.stock_quantity)
        ) {
          return prev;
        }
        return safeItems;
      });

      setCafes((prev) => {
        if (prev.length === safeCafes.length && JSON.stringify(prev) === JSON.stringify(safeCafes)) {
          return prev;
        }
        return safeCafes;
      });
    } catch (err) {
      console.error('Failed to load campus analytics:', err);
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  useEffect(() => {
    let unsubCafes = () => {};
    let interval = null;
    let cancelled = false;

    const initAdminSync = async () => {
      // Preserve any local cafes created before cloud sync so refreshing Admin doesn't lose them
      let localSnapshot = [];
      try {
        const raw = localStorage.getItem('campus_cafe_cafes_list');
        const parsed = raw ? JSON.parse(raw) : [];
        localSnapshot = sanitizeCafeList(parsed).filter((c) => !c.is_deleted);
      } catch {}

      try {
        const remoteCafes = await fetchCafesFromFirestore(true);
        if (Array.isArray(remoteCafes) && remoteCafes.length === 0 && localSnapshot.length > 0) {
          for (const localCafe of localSnapshot) {
            await saveCafeToFirestore(localCafe);
          }
          // Also sync any locally provisioned owners for those cafes
          try {
            const localUsers = JSON.parse(localStorage.getItem('campus_cafe_offline_users') || '[]');
            for (const u of localUsers) {
              if (u && (u.role || '').toUpperCase() === 'OWNER' && u.username) {
                await provisionOwnerUserInFirestore(u);
              }
            }
          } catch {}
        } else if (
          Array.isArray(remoteCafes) &&
          remoteCafes.filter((c) => !c.is_deleted).length === 0 &&
          localStorage.getItem('campus_insights_v2_reset') !== 'true'
        ) {
          // No active cafes remain: clear previous insights once so new cafes start with fresh insights
          await clearAllInsightsAndOrders();
          setOrders([]);
          localStorage.setItem('campus_insights_v2_reset', 'true');
        }
      } catch (err) {
        console.warn('Admin local-to-cloud cafe sync notice:', err);
      }

      if (cancelled) return;
      unsubCafes = subscribeToCafes((liveCafes) => {
        if (Array.isArray(liveCafes)) {
          setCafes(liveCafes);
        }
      }, true);
      fetchCampusData(false);
      interval = setInterval(() => fetchCampusData(true), 10000);
    };

    initAdminSync();

    return () => {
      cancelled = true;
      if (typeof unsubCafes === 'function') unsubCafes();
      if (interval) clearInterval(interval);
    };
  }, []);

  // Filter orders by selected cafe if not ALL
  const filteredOrders = useMemo(() => {
    if (selectedCafe === 'ALL') return orders;
    return orders.filter((o) => (o.cafe || '') === selectedCafe);
  }, [orders, selectedCafe]);

  // Campus Core Metrics
  const metrics = useMemo(() => {
    const totalRevenue = filteredOrders.reduce((sum, o) => sum + getOrderCollectedRevenue(o), 0);
    const completedOrders = filteredOrders.filter((o) => o.status === 'COMPLETED').length;
    const activeQueue = filteredOrders.filter((o) => o.status === 'PREPARING' || o.status === 'READY_FOR_PICKUP').length;
    
    // Unique customers
    const uniqueDiners = new Set(
      filteredOrders.map((o) => o.user?.email || o.user?.name || `user_${o.user_id}`).filter(Boolean)
    ).size;

    return {
      totalRevenue: Math.round(totalRevenue),
      totalOrders: filteredOrders.length,
      completedOrders,
      activeQueue,
      uniqueDiners: Math.max(uniqueDiners, 1),
      avgOrderValue: filteredOrders.length ? Math.round(totalRevenue / filteredOrders.length) : 0
    };
  }, [filteredOrders]);

  // Peak Ordering Timings (Hourly distribution 08:00 - 20:00)
  const hourlyDistribution = useMemo(() => {
    const hoursMap = {};
    for (let h = 8; h <= 20; h++) {
      hoursMap[h] = { hour: h, count: 0, revenue: 0 };
    }

    filteredOrders.forEach((o) => {
      const date = new Date(o.created_at || Date.now());
      let h = date.getHours();
      if (h >= 8 && h <= 20) {
        hoursMap[h].count += 1;
        hoursMap[h].revenue += getOrderCollectedRevenue(o);
      }
    });

    const list = Object.values(hoursMap);
    const maxCount = Math.max(...list.map((l) => l.count), 1);
    return list.map((item) => ({
      ...item,
      percentage: Math.round((item.count / maxCount) * 100),
      label: `${item.hour % 12 || 12} ${item.hour >= 12 ? 'PM' : 'AM'}`,
      isPeakRush: item.hour === 12 || item.hour === 13 || item.hour === 16 || item.hour === 9
    }));
  }, [filteredOrders]);

  // Find dominant peak hour
  const dominantPeak = useMemo(() => {
    const sorted = [...hourlyDistribution].sort((a, b) => b.count - a.count);
    return sorted[0] || { label: '1:00 PM', count: 0 };
  }, [hourlyDistribution]);

  // Highest Sold Items (Volume & Revenue)
  const itemAnalytics = useMemo(() => {
    const counts = {};

    filteredOrders.forEach((order) => {
      (order.items || []).forEach((line) => {
        const name = line.item?.name || `Item #${line.item_id}`;
        const qty = Number(line.quantity) || 1;
        const lineTotal = (Number(line.price_at_time) || line.item?.price || 0) * qty;
        const category = line.item?.category || 'Snacks';

        if (!counts[name]) {
          counts[name] = { name, quantity: 0, revenue: 0, category };
        }
        counts[name].quantity += qty;
        counts[name].revenue += lineTotal;
      });
    });

    const list = Object.values(counts);
    const byVolume = [...list].sort((a, b) => b.quantity - a.quantity).slice(0, 5);
    const byRevenue = [...list].sort((a, b) => b.revenue - a.revenue).slice(0, 5);

    const maxVolume = Math.max(...byVolume.map((i) => i.quantity), 1);
    const maxRevenue = Math.max(...byRevenue.map((i) => i.revenue), 1);

    return {
      byVolume: byVolume.map((i) => ({ ...i, pct: Math.round((i.quantity / maxVolume) * 100) })),
      byRevenue: byRevenue.map((i) => ({ ...i, pct: Math.round((i.revenue / maxRevenue) * 100) })),
      totalItemsSold: list.reduce((sum, i) => sum + i.quantity, 0)
    };
  }, [filteredOrders]);

  // Category Revenue Distribution
  const categoryDistribution = useMemo(() => {
    const cats = { Snacks: 0, Beverages: 0, Meals: 0, Desserts: 0 };
    let totalCatRevenue = 0;

    filteredOrders.forEach((order) => {
      (order.items || []).forEach((line) => {
        const cat = line.item?.category || 'Snacks';
        const lineTotal = (Number(line.price_at_time) || line.item?.price || 0) * (Number(line.quantity) || 1);
        cats[cat] = (cats[cat] || 0) + lineTotal;
        totalCatRevenue += lineTotal;
      });
    });

    const safeTotal = totalCatRevenue || 1;
    return Object.entries(cats).map(([name, amount]) => ({
      name,
      amount: Math.round(amount),
      percentage: Math.round((amount / safeTotal) * 100)
    }));
  }, [filteredOrders]);

  // Cross-Cafe Matrix (Enriched directly from Cafe Profile)
  const cafeMatrix = useMemo(() => {
    const activeCafesList = Array.isArray(cafes) ? cafes.filter((c) => c && !c.is_deleted && c.name) : [];
    return activeCafesList.map((cafeObj) => {
      const name = cafeObj.name;
      const cafeOrders = (orders || []).filter((o) => o?.cafe === name);
      const rev = cafeOrders.reduce((sum, o) => sum + getOrderCollectedRevenue(o), 0);
      const active = cafeOrders.filter((o) => o?.status === 'PREPARING' || o?.status === 'READY_FOR_PICKUP').length;
      return {
        name,
        ownerName: cafeObj.ownerName || 'Cafe Owner',
        ownerPhone: cafeObj.ownerPhone || cafeObj.phone || '',
        upiId: cafeObj.upiId || '',
        location: cafeObj.campus_address || cafeObj.location || '',
        ordersCount: cafeOrders.length,
        revenue: Math.round(rev),
        activeQueue: active,
        status: active > 3 ? 'High Rush' : 'Smooth Flow'
      };
    });
  }, [orders, cafes]);

  const saveAnnouncement = () => {
    localStorage.setItem('campus_announcement', tempAnnouncement);
    setAnnouncement(tempAnnouncement);
    setIsEditingAnnouncement(false);
  };

  return (
    <div
      data-role="admin"
      data-theme="admin"
      className="min-h-screen w-full max-w-full overflow-x-clip role-canvas premium-canvas campus-vector-bg text-[#0F172A] dark:text-[#F8FAFC] transition-colors pb-safe pt-safe"
    >
      {/* Locked Top Executive Header Bar */}
      <header className="sticky top-0 z-50 premium-glass border-b border-slate-200 dark:border-slate-800 shadow-xs px-3 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-3 min-w-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#0F172A] overflow-hidden flex items-center justify-center p-1 shadow-md shadow-indigo-950/20 shrink-0 border border-white/10">
              <img src="/logo.png" alt="Campus Cafe Official Logo" className="w-full h-full object-contain" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC] truncate">
                  Campus Food Services Directorate
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#EEF2FF] text-[#3730A3] border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-800/60 shrink-0">
                  <ShieldCheck className="w-3 h-3" />
                  <span>ADMIN PORTAL</span>
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 shadow-2xs shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  24/7 Monitoring Active
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-[#475569] dark:text-[#94A3B8] font-medium mt-0.5 truncate">
                System-wide student traffic, peak ordering analytics, and cross-cafe oversight
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={handleOpenNewCafeModal}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl premium-btn-primary cta-sheen text-xs font-bold cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Register New Cafe</span>
            </button>

            <button
              onClick={fetchCampusData}
              disabled={isLoading}
              className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#4338CA] dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-slate-700 transition-all cursor-pointer shadow-2xs"
              title="Refresh Analytics"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>

            <ThemeSelector compact={true} />

            <button
              onClick={() => setIsLogoutModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-600 hover:text-white text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 text-xs font-bold transition-all cursor-pointer shadow-2xs active:scale-95"
              title="Log out of Admin Directorate"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>

        {/* Desktop Header Section Tabs (Mobile uses locked bottom footer) */}
        <div className="hidden md:flex flex-wrap items-center gap-1.5 max-w-7xl mx-auto mt-2.5 bg-[#EEF2FF]/70 dark:bg-slate-800/80 p-1 rounded-2xl border border-slate-200 dark:border-slate-700">
          {[
            { id: 'TIMINGS', label: 'Peak Timings', icon: Clock },
            { id: 'ITEMS', label: 'Top Selling Items', icon: ShoppingBag },
            { id: 'COMPARISON', label: 'Cross-Cafe Comparison', icon: Store },
            { id: 'HISTORY', label: 'Order History & Invoices', icon: FileText },
            { id: 'ANNOUNCEMENTS', label: 'Announcements & Banner', icon: Megaphone },
          ].map((sec) => {
            const IconComp = sec.icon;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setAdminSection(sec.id)}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all cursor-pointer ${
                  adminSection === sec.id
                    ? 'bg-linear-to-r from-[#4338CA] to-[#6366F1] text-white shadow-xs'
                    : 'text-[#0F172A] dark:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-700'
                }`}
              >
                <IconComp className="w-3.5 h-3.5" />
                <span>{sec.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      <div className="relative z-10 max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 pb-24 md:pb-6 space-y-4 min-w-0">

        {adminNotice && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center justify-between gap-2 animate-in fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{adminNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setAdminNotice(null)}
              className="p-1 rounded-lg hover:bg-emerald-500/15 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Pending Cafe Deletion Requests Review Card */}
        {cafes.some((c) => c.deletion_requested && !c.is_deleted) && (
          <div className="p-4 sm:p-5 rounded-3xl bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-300 dark:border-rose-800 shadow-md space-y-3 animate-in fade-in">
            <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400 font-black text-sm">
              <AlertTriangle className="w-5 h-5" />
              <span>Pending Cafe Deletion Requests ({cafes.filter((c) => c.deletion_requested && !c.is_deleted).length})</span>
            </div>
            <p className="text-xs text-rose-800/80 dark:text-rose-300/80 font-medium">
              Cafe owners cannot delete their cafes directly. The following cafe owners have submitted formal deletion requests. Once you approve, the cafe is permanently removed from the public student view, while historical financial and order logs remain preserved.
            </p>

            <div className="space-y-2 pt-1">
              {cafes
                .filter((c) => c.deletion_requested && !c.is_deleted)
                .map((cafe) => (
                  <div
                    key={cafe.id || cafe.name}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-white dark:bg-[#122B24] border border-rose-200 dark:border-rose-900/60 shadow-xs"
                  >
                    <div>
                      <div className="font-black text-sm text-[#1B2420] dark:text-[#FAF8F2]">
                        {cafe.name}
                      </div>
                      <div className="text-[11px] text-[#647369] dark:text-[#9BB2A6]">
                        Owner: <strong>{cafe.ownerName || 'Cafe Owner'}</strong> • Location: {cafe.campus_address || cafe.location}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      <button
                        type="button"
                        onClick={() => handleRejectCafeDeletion(cafe.name)}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold transition-all cursor-pointer"
                      >
                        Decline
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApproveCafeDeletion(cafe.name)}
                        className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 active:scale-95 text-white text-xs font-black shadow-xs transition-all cursor-pointer"
                      >
                        Approve & Decommission
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* Cafe Outlet Scope Selector & Direct Management */}
        {(() => {
          const activeCafes = Array.isArray(cafes)
            ? cafes.filter((c) => c && !c.is_deleted && c.name)
            : [];
          const selectedCafeObj =
            selectedCafe === 'ALL'
              ? null
              : activeCafes.find((c) => c.name === selectedCafe) || null;
          const filteredDropdownCafes = outletSearchQuery.trim()
            ? activeCafes.filter((c) =>
                c.name.toLowerCase().includes(outletSearchQuery.trim().toLowerCase())
              )
            : activeCafes;

          return (
            <div className="p-3 sm:p-4 rounded-2xl bg-white/80 dark:bg-[#122B24]/80 border border-[#E8E2D2] dark:border-[#244B3F] shadow-2xs space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#176B50] dark:text-[#C6E56B] shrink-0" />
                  <span className="text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2]">
                    Select Outlet Scope
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EEF2FF] dark:bg-slate-800 text-[#3730A3] dark:text-indigo-200 border border-[#C7D2FE]/70 dark:border-slate-700">
                    {activeCafes.length} {activeCafes.length === 1 ? 'Cafe' : 'Cafes'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setIsClearInsightsModalOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-600 text-amber-700 dark:text-amber-300 hover:text-white border border-amber-200 dark:border-amber-800/60 text-xs font-bold transition-all shrink-0 cursor-pointer"
                  title="Reset all analytics and insights for a fresh start"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear Insights</span>
                </button>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div ref={outletDropdownRef} className="relative flex-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setIsOutletDropdownOpen((prev) => !prev);
                      setOutletSearchQuery('');
                    }}
                    aria-haspopup="listbox"
                    aria-expanded={isOutletDropdownOpen}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#C7D2FE] dark:border-slate-700 bg-[#EEF2FF]/70 dark:bg-slate-800/90 hover:bg-[#EEF2FF] dark:hover:bg-slate-800 text-[#1B2420] dark:text-[#FAF8F2] text-xs font-bold flex items-center justify-between gap-2 transition-all cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-[#4338CA] dark:bg-indigo-400 shrink-0" />
                      <span className="truncate">
                        {selectedCafe === 'ALL'
                          ? `All Campus Cafes (${activeCafes.length})`
                          : selectedCafe}
                      </span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#3730A3] dark:text-indigo-300 shrink-0 transition-transform duration-200 ${
                        isOutletDropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isOutletDropdownOpen && (
                    <div
                      role="listbox"
                      aria-label="Select Outlet Scope"
                      className="absolute left-0 right-0 mt-1.5 z-30 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#0F241E] shadow-xl overflow-hidden"
                    >
                      {activeCafes.length > 4 && (
                        <div className="p-2 border-b border-[#E8E2D2]/80 dark:border-[#244B3F]/80">
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-[#647369] dark:text-[#9BB2A6] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              value={outletSearchQuery}
                              onChange={(e) => setOutletSearchQuery(e.target.value)}
                              placeholder="Search cafes..."
                              className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-[#FAF8F2] dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] text-xs text-[#1B2420] dark:text-[#FAF8F2] placeholder:text-[#647369] dark:placeholder:text-[#9BB2A6] focus:outline-none focus:ring-2 focus:ring-[#4338CA]/40"
                            />
                          </div>
                        </div>
                      )}

                      <div className="max-h-64 overflow-y-auto p-1.5 space-y-1">
                        <button
                          type="button"
                          role="option"
                          aria-selected={selectedCafe === 'ALL'}
                          onClick={() => {
                            setSelectedCafe('ALL');
                            setIsOutletDropdownOpen(false);
                          }}
                          className={`w-full h-10 px-3 rounded-lg text-xs font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            selectedCafe === 'ALL'
                              ? 'bg-linear-to-r from-[#4338CA] to-[#6366F1] text-white'
                              : 'text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#EEF2FF]/70 dark:hover:bg-slate-800/80'
                          }`}
                        >
                          <span className="truncate">All Campus Cafes</span>
                          {selectedCafe === 'ALL' && <Check className="w-4 h-4 shrink-0" />}
                        </button>

                        {filteredDropdownCafes.map((cafeObj) => {
                          const isSelected = selectedCafe === cafeObj.name;
                          return (
                            <div
                              key={cafeObj.id || cafeObj.name}
                              className={`h-10 rounded-lg flex items-stretch overflow-hidden transition-colors ${
                                isSelected
                                  ? 'bg-linear-to-r from-[#4338CA] to-[#6366F1] text-white'
                                  : 'hover:bg-[#EEF2FF]/70 dark:hover:bg-slate-800/80 text-[#1B2420] dark:text-[#FAF8F2]'
                              }`}
                            >
                              <button
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onClick={() => {
                                  setSelectedCafe(cafeObj.name);
                                  setIsOutletDropdownOpen(false);
                                }}
                                title={cafeObj.name}
                                className="flex-1 min-w-0 px-3 text-xs font-bold flex items-center justify-between gap-2 text-left cursor-pointer"
                              >
                                <span className="truncate">{cafeObj.name}</span>
                                {isSelected && <Check className="w-4 h-4 shrink-0" />}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setClearInsightsOnDelete(false);
                                  setCafeToDelete(cafeObj);
                                  setIsOutletDropdownOpen(false);
                                }}
                                title={`Delete ${cafeObj.name}`}
                                aria-label={`Delete ${cafeObj.name}`}
                                className={`w-10 shrink-0 flex items-center justify-center border-l transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'border-white/25 bg-white/10 hover:bg-rose-600 text-white'
                                    : 'border-[#E8E2D2]/80 dark:border-slate-700/80 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white'
                                }`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}

                        {activeCafes.length > 0 && filteredDropdownCafes.length === 0 && (
                          <p className="px-3 py-2 text-[11px] text-[#647369] dark:text-[#9BB2A6] italic">
                            No cafes matching "{outletSearchQuery}".
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {selectedCafeObj && (
                  <button
                    type="button"
                    onClick={() => {
                      setClearInsightsOnDelete(false);
                      setCafeToDelete(selectedCafeObj);
                    }}
                    title={`Delete ${selectedCafeObj.name}`}
                    className="h-11 px-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white border border-rose-200 dark:border-rose-900/60 text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Cafe</span>
                  </button>
                )}
              </div>

              {activeCafes.length === 0 && (
                <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6] italic">
                  No active cafes. Click '+ Register New Cafe' to provision fresh outlets.
                </p>
              )}
            </div>
          );
        })()}

        {/* 4 Core Executive Metric Cards (Compact & Uniform) */}
        <div className="stagger-grid grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 tabular-nums">
          <div className="p-3.5 sm:p-4 rounded-2xl premium-card-interactive">
            <div className="flex items-center justify-between text-[#4338CA] dark:text-indigo-300 mb-1.5">
              <span className="text-[11px] font-black uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Gross Campus Sales
              </span>
              <div className="w-7 h-7 rounded-lg bg-[#EEF2FF] dark:bg-indigo-950/60 flex items-center justify-center shrink-0">
                <IndianRupee className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
              ₹{metrics.totalRevenue.toLocaleString('en-IN')}
            </div>
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold mt-0.5 flex items-center gap-1">
              <TrendingUp className="w-3 h-3 inline shrink-0" />
              <span>Avg ₹{metrics.avgOrderValue} per order</span>
            </p>
          </div>

          <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="flex items-center justify-between text-indigo-600 dark:text-indigo-400 mb-1.5">
              <span className="text-[11px] font-black uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Total Orders Placed
              </span>
              <div className="w-7 h-7 rounded-lg bg-[#EEF2FF] dark:bg-indigo-950/60 flex items-center justify-center shrink-0">
                <ShoppingBag className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
              {metrics.totalOrders}
            </div>
            <p className="text-[11px] text-[#475569] dark:text-slate-400 font-medium mt-0.5">
              {metrics.completedOrders} completed • {metrics.activeQueue} in prep
            </p>
          </div>

          <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="flex items-center justify-between text-amber-500 mb-1.5">
              <span className="text-[11px] font-black uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Active Diners
              </span>
              <div className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/50 flex items-center justify-center shrink-0">
                <Users className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
              {metrics.uniqueDiners}
            </div>
            <p className="text-[11px] text-amber-600 dark:text-amber-400 font-bold mt-0.5">
              Students &amp; Faculty patrons
            </p>
          </div>

          <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="flex items-center justify-between text-rose-500 mb-1.5">
              <span className="text-[11px] font-black uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Primary Peak Window
              </span>
              <div className="w-7 h-7 rounded-lg bg-rose-50 dark:bg-rose-950/50 flex items-center justify-center shrink-0">
                <Flame className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-black text-[#0F172A] dark:text-[#F8FAFC] truncate">
              {dominantPeak.label}
            </div>
            <p className="text-[11px] text-rose-600 dark:text-rose-400 font-bold mt-0.5">
              {dominantPeak.count} orders during peak
            </p>
          </div>
        </div>

        {/* SECTION 1: PEAK TIMINGS OF CUSTOMERS ORDERING (VISUAL HEATMAP & HOURLY GRAPH) */}
        {adminSection === 'TIMINGS' && (
        <>
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#4338CA] dark:text-indigo-300" />
                <h2 className="text-base sm:text-lg font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Peak Customer Ordering Timings &amp; Rush Distribution
                </h2>
              </div>
              <p className="text-xs text-[#647369] dark:text-[#9BB2A6] mt-0.5">
                Hourly density graph illustrating when campus students pre-order throughout academic hours
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/40">
                <Flame className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
                <span>Peak Rush Window</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F1EDE2] dark:bg-[#18382F] text-[#176B50] dark:text-[#C6E56B] border border-[#E8E2D2] dark:border-[#244B3F]">
                <span>Standard Traffic</span>
              </span>
            </div>
          </div>

          {/* Visual Bar Graph */}
          <div className="space-y-2 pt-2">
            <div className="grid grid-cols-13 gap-1 sm:gap-2 items-end h-48 sm:h-56 px-2 pb-2 border-b border-[#E8E2D2] dark:border-[#244B3F]">
              {hourlyDistribution.map((item) => (
                <div key={item.hour} className="flex flex-col items-center h-full justify-end group relative">
                  {/* Tooltip on Hover */}
                  <div className="absolute -top-12 z-20 hidden group-hover:flex flex-col items-center bg-[#1e1735] text-white text-[10px] font-bold py-1 px-2 rounded-lg shadow-lg pointer-events-none whitespace-nowrap">
                    <span>{item.label}: {item.count} orders</span>
                    <span className="text-[#C6E56B] text-[9px]">₹{Math.round(item.revenue)} sales</span>
                  </div>

                  {/* Bar */}
                  <div
                    style={{ height: `${Math.max(item.percentage, 8)}%` }}
                    className={`w-full max-w-[28px] rounded-t-lg transition-all duration-300 group-hover:scale-105 ${
                      item.isPeakRush
                        ? 'bg-linear-to-t from-rose-500 via-pink-500 to-purple-600 shadow-sm shadow-rose-500/30'
                        : 'bg-linear-to-t from-purple-500/40 to-purple-600/70 hover:from-purple-500 hover:to-purple-600'
                    }`}
                  ></div>

                  {/* Quantity Badge on Top of Bar */}
                  {item.count > 0 && (
                    <span className="text-[10px] font-black text-[#176B50] dark:text-[#C6E56B] mb-1">
                      {item.count}
                    </span>
                  )}
                </div>
              ))}
            </div>

            {/* Time Labels */}
            <div className="grid grid-cols-13 gap-1 sm:gap-2 text-center text-[10px] sm:text-[11px] font-bold text-[#1B2420]/60 dark:text-[#C6E56B]/60">
              {hourlyDistribution.map((item) => (
                <div key={item.hour} className={item.isPeakRush ? 'text-rose-600 dark:text-rose-400 font-black' : ''}>
                  {item.label}
                </div>
              ))}
            </div>
          </div>

          {/* Operational Rush Insights Banner */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
            <div className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-[#2b1f3d] border border-amber-200/60 dark:border-amber-900/50 flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Coffee className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-black text-amber-900 dark:text-amber-200">Morning Rush (08:30 - 10:00 AM)</h4>
                <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80 mt-0.5">
                  Pre-lecture surge: High demand for Cutting Chai, Cold Coffee & Crispy Samosas.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-rose-50/70 dark:bg-[#381a2f] border border-rose-200/60 dark:border-rose-900/50 flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <Flame className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-black text-rose-900 dark:text-rose-200">Lunch Peak (12:30 - 02:00 PM)</h4>
                <p className="text-[11px] text-rose-800/80 dark:text-rose-300/80 mt-0.5">
                  Campus-wide highest congestion. Recommends opening Counter 2 for express pickup.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#F1EDE2] dark:bg-[#18382F] border border-[#E8E2D2] dark:border-[#244B3F] flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#F1EDE2]0/20 text-[#176B50] dark:text-[#C6E56B] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-black text-[#1B2420] dark:text-[#FAF8F2]">Evening Break (04:00 - 05:30 PM)</h4>
                <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6] mt-0.5">
                  Post-lab snack crowd: Heavy spikes for Sweet Corn, Brownies & Fresh Lime Soda.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Recent Campus Orders History (Date, Time & OTP) */}
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Recent Campus Orders (Date, Time &amp; OTP)
            </h3>
            <span className="text-[11px] font-bold text-[#64748B] dark:text-slate-400">
              {filteredOrders.length} total orders
            </span>
          </div>
          {filteredOrders.length === 0 ? (
            <p className="text-xs text-[#647369] dark:text-slate-400">No orders recorded yet.</p>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {filteredOrders.slice(0, 20).map((ord) => {
                const isOrdExpanded = expandedAdminOrderId === ord.id;
                const ordTime = new Date(ord.created_at || Date.now()).toLocaleString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                });
                return (
                  <div
                    key={ord.id}
                    className="rounded-xl bg-[#F8FAFC] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedAdminOrderId(isOrdExpanded ? null : ord.id)}
                      aria-expanded={isOrdExpanded}
                      className="w-full p-3 flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                            Order #{ord.id}
                          </span>
                          <span className="text-[10px] font-mono font-black px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                            OTP: {ord.otp || '----'}
                          </span>
                          <span className="text-[10px] font-bold text-[#475569] dark:text-slate-300 truncate">
                            • {ord.cafe || 'Campus Cafe'}
                          </span>
                        </div>
                        <div className="text-[10.5px] text-[#64748B] dark:text-slate-400 font-medium mt-0.5">
                          {ordTime} • {ord.user?.name || 'Customer'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono font-black text-[#0F172A] dark:text-[#F8FAFC]">
                          ₹{Number(ord.total_amount || 0).toFixed(2)}
                        </span>
                        <ChevronDown className={`w-4 h-4 text-[#64748B] transition-transform duration-200 ${isOrdExpanded ? 'rotate-180' : ''}`} />
                      </div>
                    </button>
                    {isOrdExpanded && (
                      <div className="px-3 pb-3 pt-2 border-t border-slate-200/80 dark:border-slate-700/80 text-[11px] text-[#475569] dark:text-slate-300 space-y-1">
                        <div className="flex justify-between">
                          <span>Status:</span>
                          <span className="font-bold">{ord.status}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Payment:</span>
                          <span className="font-bold">{ord.payment_method || 'UPI'}</span>
                        </div>
                        <div>
                          {(ord.items || []).map((it) => `${it.quantity}x ${it.item?.name || it.name || 'Item'}`).join(', ')}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        </>
        )}

        {/* SECTION 2: GRAPH VISUALIZATION OF HIGHEST SOLD ITEMS FROM EACH CAFE */}
        {adminSection === 'ITEMS' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Top Items by Volume (Units Sold) */}
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-[#176B50] dark:text-[#C6E56B]" />
                <h3 className="text-base sm:text-lg font-black text-[#1B2420] dark:text-[#FAF8F2]">
                  Highest Sold Items (By Volume)
                </h3>
              </div>
              <span className="text-[10.5px] font-bold text-[#176B50] dark:text-[#C6E56B] bg-[#F1EDE2] dark:bg-[#18382F] px-2 py-0.5 rounded-lg border border-[#E8E2D2] dark:border-[#244B3F]">
                Units Sold
              </span>
            </div>

            {itemAnalytics.byVolume.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#647369] dark:text-[#9BB2A6]">
                No item sales recorded yet.
              </div>
            ) : (
              <div className="space-y-3.5 pt-1">
                {itemAnalytics.byVolume.map((item, idx) => (
                  <div key={item.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-[#176B50]/10 dark:bg-[#372b61] text-[#176B50] dark:text-[#C6E56B] text-[10px] font-black flex items-center justify-center shrink-0">
                          #{idx + 1}
                        </span>
                        <span className="text-[#1B2420] dark:text-[#FAF8F2] truncate max-w-[180px] sm:max-w-xs">{item.name}</span>
                      </span>
                      <span className="text-[#176B50] dark:text-[#C6E56B] font-mono font-black">
                        {item.quantity} units
                      </span>
                    </div>

                    {/* Horizontal Bar Chart with Percent Fill */}
                    <div className="w-full h-3 rounded-full bg-[#F1EDE2] dark:bg-[#18382F] overflow-hidden p-0.5">
                      <div
                        style={{ width: `${Math.max(item.pct, 5)}%` }}
                        className="h-full rounded-full bg-linear-to-r from-purple-600 to-indigo-500 transition-all duration-500"
                      ></div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Top Items by Revenue (Highest Earning) */}
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-base sm:text-lg font-black text-[#1B2420] dark:text-[#FAF8F2]">
                  Highest Revenue Generators
                </h3>
              </div>
              <span className="text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-[#1f372c] px-2 py-0.5 rounded-lg border border-emerald-200/60 dark:border-emerald-800">
                Total ₹ Sales
              </span>
            </div>

            {itemAnalytics.byRevenue.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#647369] dark:text-[#9BB2A6]">
                No revenue recorded yet.
              </div>
            ) : (
              <div className="space-y-3.5 pt-1">
                {itemAnalytics.byRevenue.map((item, idx) => (
                  <div key={item.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-[#1f372c] text-emerald-700 dark:text-emerald-300 text-[10px] font-black flex items-center justify-center shrink-0">
                          #{idx + 1}
                        </span>
                        <span className="text-[#1B2420] dark:text-[#FAF8F2] truncate max-w-[180px] sm:max-w-xs">{item.name}</span>
                      </span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-mono font-black">
                        ₹{Math.round(item.revenue).toLocaleString('en-IN')}
                      </span>
                    </div>

                    {/* Horizontal Bar Chart with Percent Fill */}
                    <div className="w-full h-3 rounded-full bg-[#F1EDE2] dark:bg-[#18382F] overflow-hidden p-0.5">
                      <div
                        style={{ width: `${Math.max(item.pct, 5)}%` }}
                        className="h-full rounded-full bg-linear-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                      ></div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        )}

        {/* SECTION 3: CROSS-CAFE COMPARISON & CATEGORY BREAKDOWN */}
        {adminSection === 'COMPARISON' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Cafe Outlet Matrix */}
          <div className="lg:col-span-2 p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Store className="w-5 h-5 text-[#176B50] dark:text-[#C6E56B]" />
                <h3 className="text-base sm:text-lg font-black text-[#1B2420] dark:text-[#FAF8F2]">
                  Campus Food Outlets Performance
                </h3>
              </div>
              <span className="text-xs text-[#176B50] dark:text-[#C6E56B] font-bold">
                {cafeMatrix.length} Outlets Tracked
              </span>
            </div>

            {cafeMatrix.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[#F1EDE2]/50 dark:bg-[#18382F]/50 border border-[#E8E2D2] dark:border-[#244B3F] text-center space-y-2">
                <p className="text-xs text-[#647369] dark:text-[#9BB2A6] font-medium">
                  No campus food outlets active yet. Click "+ Register New Cafe" above to provision fresh college cafes.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 items-start">
                {cafeMatrix.map((c) => {
                const isExpanded = expandedAdminCafeName === c.name;
                return (
                <div
                  key={c.name}
                  className="p-3.5 sm:p-4 rounded-2xl bg-[#F1EDE2] dark:bg-[#18382F] border border-[#E8E2D2] dark:border-[#244B3F] space-y-2 hover-lift"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedAdminCafeName(isExpanded ? null : c.name)}
                    aria-expanded={isExpanded}
                    className="w-full text-left flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-black text-[#1B2420] dark:text-[#FAF8F2] truncate">
                          {c.name}
                        </span>
                        <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded shrink-0 ${
                          c.status === 'High Rush'
                            ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                            : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                        }`}>
                          {c.status}
                        </span>
                      </div>
                      <div className="text-sm sm:text-base font-black text-[#176B50] dark:text-[#C6E56B] mt-0.5">
                        ₹{c.revenue.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-[#647369] dark:text-[#9BB2A6] shrink-0 transition-transform duration-200 ${
                        isExpanded ? 'rotate-180 text-[#176B50] dark:text-[#C6E56B]' : ''
                      }`}
                    />
                  </button>

                  {isExpanded && (
                  <div className="space-y-1 pt-2 border-t border-[#E8E2D2]/80 dark:border-[#244B3F]/80">
                    <div className="text-[11px] text-[#1B2420]/70 dark:text-[#9BB2A6] flex justify-between">
                      <span>Total Orders:</span>
                      <span className="font-bold">{c.ordersCount}</span>
                    </div>
                    <div className="text-[11px] text-[#1B2420]/70 dark:text-[#9BB2A6] flex justify-between">
                      <span>Active Queue:</span>
                      <span className="font-bold text-amber-600 dark:text-amber-400">{c.activeQueue} orders</span>
                    </div>
                    <div className="pt-1.5 mt-1.5 border-t border-[#E8E2D2]/80 dark:border-[#244B3F]/80 space-y-0.5 text-[10.5px] text-[#475569] dark:text-[#9BB2A6]">
                      <div className="flex justify-between gap-2">
                        <span className="shrink-0">Owner:</span>
                        <span className="font-bold text-[#1B2420] dark:text-[#FAF8F2] truncate">{c.ownerName}</span>
                      </div>
                      {c.ownerPhone && (
                        <div className="flex justify-between gap-2">
                          <span className="shrink-0">Phone:</span>
                          <span className="font-mono font-bold text-[#1B2420] dark:text-[#FAF8F2]">{c.ownerPhone}</span>
                        </div>
                      )}
                      {c.upiId && (
                        <div className="flex justify-between gap-2">
                          <span className="shrink-0">UPI:</span>
                          <span className="font-mono truncate">{c.upiId}</span>
                        </div>
                      )}
                      {c.location && (
                        <div className="flex justify-between gap-2">
                          <span className="shrink-0">Location:</span>
                          <span className="truncate">{c.location}</span>
                        </div>
                      )}
                    </div>
                  </div>
                  )}
                </div>
                );
              })}
            </div>
            )}
          </div>

          {/* Category Share */}
          <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-[#176B50] dark:text-[#C6E56B]" />
              <h3 className="text-base sm:text-lg font-black text-[#1B2420] dark:text-[#FAF8F2]">
                Category Breakdown
              </h3>
            </div>

            {categoryDistribution.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#647369] dark:text-[#9BB2A6]">
                No category data available yet.
              </div>
            ) : (
              <div className="space-y-3 pt-1">
                {categoryDistribution.map((cat) => (
                  <div key={cat.name} className="space-y-1">
                    <div className="flex justify-between text-xs font-bold">
                      <span className="text-[#1B2420] dark:text-[#FAF8F2]">{cat.name}</span>
                      <span className="text-[#176B50] dark:text-[#C6E56B] font-mono">
                        ₹{cat.amount} ({cat.percentage}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#F1EDE2] dark:bg-[#18382F] overflow-hidden">
                      <div
                        style={{ width: `${Math.max(cat.percentage, 4)}%` }}
                        className="h-full rounded-full bg-[#123B32] dark:bg-purple-400"
                      ></div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        )}

        {/* SECTION 5: ORDER & INVOICE HISTORY LOOKUP */}
        {adminSection === 'HISTORY' && (
          <OrderHistorySearchSection
            orders={filteredOrders}
            role="ADMIN"
            title="Campus-Wide Order & Invoice History"
          />
        )}

        {/* SECTION 4: CAMPUS ANNOUNCEMENT & AUDIT CONTROLS */}
        {adminSection === 'ANNOUNCEMENTS' && (
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-[#176B50] dark:text-[#C6E56B]" />
              <h3 className="text-base font-black text-[#1B2420] dark:text-[#FAF8F2]">
                Campus-Wide Cafe Announcement Banner
              </h3>
            </div>
            {!isEditingAnnouncement ? (
              <button
                onClick={() => {
                  setTempAnnouncement(announcement);
                  setIsEditingAnnouncement(true);
                }}
                className="text-xs font-bold text-[#176B50] dark:text-[#C6E56B] hover:underline cursor-pointer"
              >
                Edit Banner
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsEditingAnnouncement(false)}
                  className="text-xs font-bold text-slate-500 hover:underline cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={saveAnnouncement}
                  className="px-3 py-1 rounded-xl bg-[#123B32] text-[#FAF8F2] text-xs font-bold hover:bg-[#176B50] cursor-pointer shadow-xs"
                >
                  Save
                </button>
              </div>
            )}
          </div>

          {!isEditingAnnouncement ? (
            <p className="p-3.5 rounded-2xl bg-[#F1EDE2] dark:bg-[#2b1f3d] border border-[#E8E2D2] dark:border-[#244B3F] text-xs font-medium text-[#1B2420] dark:text-[#FAF8F2]">
              📢 {announcement}
            </p>
          ) : (
            <input
              type="text"
              value={tempAnnouncement}
              onChange={(e) => setTempAnnouncement(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#176B50]/30 dark:border-[#244B3F] bg-white dark:bg-[#231a40] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          )}
        </div>
        )}
      </div>

      {/* Provision New Cafe & Owner Modal */}
      {isNewCafeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-xs animate-fade-in overflow-y-auto pt-safe pb-safe">
          <div className="relative w-full max-w-lg bg-white dark:bg-[#1d1538] rounded-3xl shadow-2xl border border-[#E8E2D2] dark:border-[#382b61] overflow-hidden my-auto max-h-[92dvh] flex flex-col text-[#1B2420] dark:text-[#FAF8F2]">
            {/* Header */}
            <div className="bg-linear-to-r from-[#123B32] via-[#176B50] to-[#238E6B] px-6 py-4 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center backdrop-blur-xs">
                  <Store className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base leading-tight">
                    {provisionedSuccess ? 'Cafe Provisioned Successfully' : 'Register New Campus Cafe'}
                  </h3>
                  <p className="text-xs text-purple-100">
                    {provisionedSuccess ? 'Credentials ready for vendor onboarding' : 'Provision outlet branding & owner credentials'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsNewCafeModalOpen(false)}
                className="p-1.5 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 sm:p-6 space-y-4 flex-1 min-h-0 overflow-y-auto">
              {provisionError && (
                <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{provisionError}</span>
                </div>
              )}

              {provisionedSuccess ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-center space-y-1">
                    <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto" />
                    <h4 className="font-black text-sm text-emerald-900 dark:text-emerald-200">
                      {provisionedSuccess.cafeName} is Now Registered!
                    </h4>
                    <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80">
                      The cafe is now visible in the campus restaurants list, and the owner can log in immediately.
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#F1EDE2] dark:bg-[#18382F] border border-[#E8E2D2] dark:border-[#244B3F] space-y-2.5">
                    <span className="text-[11px] font-black uppercase tracking-wider text-[#176B50] dark:text-[#C6E56B] block">
                      Owner Login Credentials (Hand to Vendor)
                    </span>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-[10px] text-slate-500 dark:text-[#9BB2A6] font-bold block">Owner Name</span>
                        <span className="font-bold">{provisionedSuccess.ownerName}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 dark:text-[#9BB2A6] font-bold block">Mobile Phone</span>
                        <span className="font-bold">{provisionedSuccess.phone}</span>
                      </div>
                      <div className="col-span-2 pt-1 border-t border-[#E8E2D2] dark:border-[#382b61]">
                        <span className="text-[10px] text-slate-500 dark:text-[#9BB2A6] font-bold block">Owner Username</span>
                        <code className="text-[#176B50] dark:text-[#C6E56B] font-mono font-bold bg-white dark:bg-[#1a1236] px-2 py-0.5 rounded border border-[#E8E2D2] dark:border-[#244B3F] inline-block">
                          {provisionedSuccess.username}
                        </code>
                      </div>
                      <div className="col-span-2">
                        <span className="text-[10px] text-slate-500 dark:text-[#9BB2A6] font-bold block">Initial Password</span>
                        <code className="text-[#176B50] dark:text-[#C6E56B] font-mono font-bold bg-white dark:bg-[#1a1236] px-2 py-0.5 rounded border border-[#E8E2D2] dark:border-[#244B3F] inline-block">
                          {provisionedSuccess.password}
                        </code>
                      </div>
                      <div className="col-span-2 pt-1 border-t border-[#E8E2D2] dark:border-[#382b61]">
                        <span className="text-[10px] text-slate-500 dark:text-[#9BB2A6] font-bold block">Assigned Cafe UPI ID</span>
                        <span className="font-mono text-[11px] font-bold text-slate-700 dark:text-[#FAF8F2]">{provisionedSuccess.upiId}</span>
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-[#9BB2A6]">
                    The owner can log in at <code className="text-[#176B50] dark:text-[#C6E56B] font-mono">/login</code> to configure their menu items, set live counter stock quantities, and upload their physical UPI counter standee QR code.
                  </p>

                  <button
                    type="button"
                    onClick={() => setIsNewCafeModalOpen(false)}
                    className="w-full py-3 rounded-xl bg-[#123B32] hover:bg-[#176B50] text-white font-bold text-xs transition-colors cursor-pointer shadow-xs"
                  >
                    Done & Close
                  </button>
                </div>
              ) : (
                <form onSubmit={handleProvisionSubmit} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-[#FAF8F2] mb-1">
                      Cafe Outlet Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={newCafeForm.name}
                      onChange={(e) => handleCafeNameChange(e.target.value)}
                      placeholder="e.g. Science Block Kiosk, Tech Canteen"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-slate-50 dark:bg-[#122B24] text-[#1B2420] dark:text-[#FAF8F2] text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#176B50]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-[#FAF8F2] mb-1">
                      College / Institution / Campus Name
                    </label>
                    <input
                      type="text"
                      value={newCafeForm.college}
                      onChange={(e) => setNewCafeForm({ ...newCafeForm, college: e.target.value })}
                      placeholder="e.g. Your College / University / Campus Name"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-slate-50 dark:bg-[#122B24] text-[#1B2420] dark:text-[#FAF8F2] text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#176B50]"
                    />
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Optional: Leave blank or enter any campus/institution name. Cafe owner can also update location later.
                    </p>
                  </div>

                  {/* Mandatory In-Campus Address */}
                  <div>
                    <label className="block text-xs font-black text-[#176B50] dark:text-[#C6E56B] mb-1 flex items-center justify-between">
                      <span>Specific In-Campus Location / Address *</span>
                      <span className="text-[10px] uppercase font-bold text-amber-600">Strictly Mandatory</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={newCafeForm.campus_address}
                      onChange={(e) =>
                        setNewCafeForm({
                          ...newCafeForm,
                          campus_address: e.target.value,
                          location: e.target.value,
                        })
                      }
                      placeholder="e.g. Centenary Block, Ground Floor, Near Main Auditorium"
                      className="w-full px-3.5 py-2.5 rounded-xl border-2 border-emerald-500/40 bg-emerald-50/40 dark:bg-emerald-950/20 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900 dark:text-white"
                    />
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-1">
                      This in-college address is displayed below the cafe name across the menu, cafe cards, and official receipts.
                    </p>
                  </div>

                  {/* GPS Coordinates for 1 km Geofence (Private / Non-public) */}
                  <div className="p-3 rounded-2xl bg-slate-100 dark:bg-[#1a1435] border border-slate-200 dark:border-[#2f2452] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase tracking-wider text-[#123B32] dark:text-[#C6E56B]">
                        GPS Coordinates (Optional — Fetched from Location)
                      </span>
                      <button
                        type="button"
                        disabled={isFetchingAdminCoords}
                        onClick={handleFetchAdminCoords}
                        className="text-[10.5px] font-bold text-[#176B50] dark:text-[#C6E56B] hover:underline cursor-pointer disabled:opacity-50"
                      >
                        {isFetchingAdminCoords ? 'Fetching...' : 'Fetch from Location'}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-0.5">
                          Latitude
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={newCafeForm.latitude}
                          onChange={(e) => setNewCafeForm({ ...newCafeForm, latitude: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#244B3F] bg-white dark:bg-[#122B24] text-[#1B2420] dark:text-[#FAF8F2] text-xs font-mono font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-0.5">
                          Longitude
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={newCafeForm.longitude}
                          onChange={(e) => setNewCafeForm({ ...newCafeForm, longitude: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#244B3F] bg-white dark:bg-[#122B24] text-[#1B2420] dark:text-[#FAF8F2] text-xs font-mono font-bold"
                        />
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-500 italic">
                      Private coordinates used to enforce the 1 km boundary so students approaching college can pre-order on the way.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-[#FAF8F2] mb-1">
                      Operating Schedule & Timings
                    </label>
                    <input
                      type="text"
                      value={newCafeForm.timing}
                      onChange={(e) => setNewCafeForm({ ...newCafeForm, timing: e.target.value })}
                      placeholder="e.g. Mon–Fri: 8:00 AM – 5:00 PM | Sat: 8:00 AM – 2:00 PM | Sun: Holiday"
                      className="w-full px-3 py-2 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-slate-50 dark:bg-[#122B24] text-[#1B2420] dark:text-[#FAF8F2] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#176B50]"
                    />
                  </div>

                  <div className="pt-2 border-t border-[#E8E2D2] dark:border-[#382b61]">
                    <span className="text-[10px] font-black uppercase tracking-wider text-[#176B50] dark:text-[#C6E56B] block mb-2">
                      Owner Credentials & Contact
                    </span>
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-[#FAF8F2] mb-1">
                            Owner Full Name *
                          </label>
                          <input
                            type="text"
                            required
                            value={newCafeForm.ownerName}
                            onChange={(e) => setNewCafeForm({ ...newCafeForm, ownerName: formatInitCapInput(e.target.value) })}
                            placeholder="e.g. Anil Sharma"
                            className="w-full px-3 py-2 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-slate-50 dark:bg-[#122B24] text-[#1B2420] dark:text-[#FAF8F2] text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#176B50]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-[#FAF8F2] mb-1">
                            Owner Mobile (10 Digits) *
                          </label>
                          <input
                            type="tel"
                            required
                            maxLength={10}
                            value={newCafeForm.ownerPhone}
                            onChange={(e) => setNewCafeForm({ ...newCafeForm, ownerPhone: e.target.value.replace(/\D/g, '') })}
                            placeholder="10-digit mobile"
                            className="w-full px-3 py-2 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-slate-50 dark:bg-[#122B24] text-[#1B2420] dark:text-[#FAF8F2] text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[#176B50]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-[#FAF8F2] mb-1 flex items-center justify-between">
                            <span>Username</span>
                            <span className="text-[10px] text-[#176B50] dark:text-[#C6E56B] font-semibold">@cafeowner</span>
                          </label>
                          <input
                            type="text"
                            required
                            value={newCafeForm.ownerUsername}
                            onChange={(e) => setNewCafeForm({ ...newCafeForm, ownerUsername: e.target.value })}
                            placeholder="username@cafeowner"
                            className="w-full px-3 py-2 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-slate-50 dark:bg-[#122B24] text-[#1B2420] dark:text-[#FAF8F2] text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[#176B50]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-[#FAF8F2] mb-1">
                            Initial Password *
                          </label>
                          <input
                            type="text"
                            name="new-cafe-owner-password"
                            autoComplete="new-password"
                            required
                            value={newCafeForm.ownerPassword}
                            onChange={(e) => setNewCafeForm({ ...newCafeForm, ownerPassword: e.target.value })}
                            placeholder="Min 8 chars (A-Z, a-z, 0-9, symbol)"
                            className="w-full px-3 py-2 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-slate-50 dark:bg-[#122B24] text-[#1B2420] dark:text-[#FAF8F2] text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[#176B50]"
                          />
                        </div>
                      </div>

                      {/* Real-time Incomplete Password Warning for Admin creating cafe owner account */}
                      {newCafeForm.ownerPassword && !getPasswordValidationState(newCafeForm.ownerPassword).isValid && (
                        <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-300 font-semibold space-y-1 animate-in fade-in">
                          <div className="flex items-center gap-1.5 font-bold text-amber-700 dark:text-amber-400">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>Password Incomplete:</span>
                          </div>
                          <p className="text-[10px] leading-tight text-amber-900 dark:text-amber-200">
                            Must contain: <strong>Min 8 characters</strong>, <strong>uppercase (A-Z)</strong>, <strong>lowercase (a-z)</strong>, <strong>number (0-9)</strong>, and <strong>special character (@$!%*?&_#^~+=-)</strong>.
                          </p>
                          <div className="flex flex-wrap gap-1 pt-0.5 text-[9.5px]">
                            <span className={`px-1.5 py-0.5 rounded-md font-mono ${getPasswordValidationState(newCafeForm.ownerPassword).hasMinLen ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'}`}>
                              {getPasswordValidationState(newCafeForm.ownerPassword).hasMinLen ? '✓' : '✗'} 8+ Chars
                            </span>
                            <span className={`px-1.5 py-0.5 rounded-md font-mono ${getPasswordValidationState(newCafeForm.ownerPassword).hasUpper ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'}`}>
                              {getPasswordValidationState(newCafeForm.ownerPassword).hasUpper ? '✓' : '✗'} Uppercase
                            </span>
                            <span className={`px-1.5 py-0.5 rounded-md font-mono ${getPasswordValidationState(newCafeForm.ownerPassword).hasLower ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'}`}>
                              {getPasswordValidationState(newCafeForm.ownerPassword).hasLower ? '✓' : '✗'} Lowercase
                            </span>
                            <span className={`px-1.5 py-0.5 rounded-md font-mono ${getPasswordValidationState(newCafeForm.ownerPassword).hasNumber ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'}`}>
                              {getPasswordValidationState(newCafeForm.ownerPassword).hasNumber ? '✓' : '✗'} Number
                            </span>
                            <span className={`px-1.5 py-0.5 rounded-md font-mono ${getPasswordValidationState(newCafeForm.ownerPassword).hasSpecial ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'}`}>
                              {getPasswordValidationState(newCafeForm.ownerPassword).hasSpecial ? '✓' : '✗'} Symbol
                            </span>
                          </div>
                        </div>
                      )}
                      {newCafeForm.ownerPassword && getPasswordValidationState(newCafeForm.ownerPassword).isValid && (
                        <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[10.5px] text-emerald-700 dark:text-emerald-300 font-bold flex items-center gap-1.5 animate-in fade-in">
                          <CheckCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>Strong Password: All 4 requirements satisfied.</span>
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-[#FAF8F2] mb-1">
                          Cafe UPI ID / VPA
                        </label>
                        <input
                          type="text"
                          value={newCafeForm.upiId}
                          onChange={(e) => setNewCafeForm({ ...newCafeForm, upiId: e.target.value })}
                          placeholder="e.g. cafe@okhdfcbank"
                          className="w-full px-3.5 py-2 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-slate-50 dark:bg-[#122B24] text-[#1B2420] dark:text-[#FAF8F2] text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-[#176B50]"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsNewCafeModalOpen(false)}
                      className="w-1/3 py-2.5 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] hover:bg-slate-100 dark:hover:bg-[#18382F] text-[#1B2420] dark:text-[#FAF8F2] text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isProvisioning}
                      className="flex-1 py-2.5 rounded-xl bg-linear-to-r from-[#123B32] to-[#176B50] hover:from-[#0B2620] hover:to-[#123B32] text-white text-xs font-black shadow-md shadow-[#123B32]/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      {isProvisioning ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Provisioning Outlet...</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-4 h-4" />
                          <span>Register Cafe & Provision Owner</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Cafe Confirmation Modal */}
      {cafeToDelete && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
        >
          <div className="relative w-full max-w-md rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-black text-[#1B2420] dark:text-[#FAF8F2]">
                  Delete "{cafeToDelete.name}"?
                </h3>
                <p className="text-xs text-[#647369] dark:text-[#9BB2A6] leading-relaxed">
                  Are you sure you want to delete this cafe? It will be immediately removed from the Admin Dashboard, user menus, and all connected devices.
                </p>
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] cursor-pointer">
              <input
                type="checkbox"
                checked={clearInsightsOnDelete}
                onChange={(e) => setClearInsightsOnDelete(e.target.checked)}
                className="mt-0.5 rounded accent-[#176B50]"
              />
              <span className="text-xs font-semibold text-[#1B2420] dark:text-[#FAF8F2] leading-snug">
                Clear all previous insights &amp; order analytics so fresh insights are stored for newly added cafes
              </span>
            </label>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={isDeletingCafe}
                onClick={() => setCafeToDelete(null)}
                className="w-full py-2.5 px-4 rounded-2xl border border-[#E8E2D2] dark:border-[#244B3F] bg-[#FAF8F2] dark:bg-[#0D211B] text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] transition-all cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingCafe}
                onClick={handleConfirmDeleteCafe}
                className="w-full py-2.5 px-4 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black shadow-md shadow-rose-600/25 transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                {isDeletingCafe ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Confirm Delete</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear Insights Confirmation Modal */}
      {isClearInsightsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
        >
          <div className="relative w-full max-w-md rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-900/50 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-black text-[#1B2420] dark:text-[#FAF8F2]">
                  Clear All Admin Insights?
                </h3>
                <p className="text-xs text-[#647369] dark:text-[#9BB2A6] leading-relaxed">
                  This will reset Gross Campus Sales, Total Orders, Active Diners, Peak Timings, and Top Selling Items to zero so fresh insights are recorded for your new cafes.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={isClearingInsights}
                onClick={() => setIsClearInsightsModalOpen(false)}
                className="w-full py-2.5 px-4 rounded-2xl border border-[#E8E2D2] dark:border-[#244B3F] bg-[#FAF8F2] dark:bg-[#0D211B] text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] transition-all cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isClearingInsights}
                onClick={handleConfirmClearInsights}
                className="w-full py-2.5 px-4 rounded-2xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black shadow-md shadow-amber-600/25 transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                {isClearingInsights ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Clearing...</span>
                  </>
                ) : (
                  <span>Confirm Clear</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Locked Mobile Bottom Navigation Footer for Admin */}
      <nav
        aria-label="Admin Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-1.5 py-1.5 flex items-center justify-around gap-1 pb-safe min-h-[60px] shadow-lg"
      >
        {[
          { id: 'TIMINGS', label: 'Timings', icon: Clock },
          { id: 'ITEMS', label: 'Items', icon: ShoppingBag },
          { id: 'COMPARISON', label: 'Cafes', icon: Store },
          { id: 'HISTORY', label: 'History', icon: FileText },
          { id: 'ANNOUNCEMENTS', label: 'Banner', icon: Megaphone },
        ].map((tab) => {
          const IconComp = tab.icon;
          const active = adminSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setAdminSection(tab.id);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`flex-1 py-1.5 px-1 rounded-xl text-[10.5px] font-bold flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer transition-all ${
                active
                  ? 'bg-linear-to-r from-[#4338CA] to-[#6366F1] text-white shadow-xs'
                  : 'text-[#0F172A] dark:text-slate-200 hover:bg-[#EEF2FF] dark:hover:bg-slate-800'
              }`}
            >
              <IconComp className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <LogoutModal
        isOpen={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
        onConfirm={() => {
          setIsLogoutModalOpen(false);
          logout();
        }}
      />
    </div>
  );
}
