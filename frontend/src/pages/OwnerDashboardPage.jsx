import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck, RefreshCw, Clock, Sparkles, CheckCircle2,
  AlertCircle, Banknote, Smartphone, AlertTriangle,
  Package, Check,
  Plus, Edit2, Trash2, X, Save, Loader2,
  GraduationCap, LogOut, Utensils, Store, IndianRupee, Users,
  Search, Award, CheckCircle,
  Activity, Lock, FileText, KeyRound, RotateCcw, ChevronDown
} from 'lucide-react';
import { ordersApi } from '../api/orders';
import { itemsApi } from '../api/items';
import { useAuth } from '../context/AuthContext';
import OtpNumpadModal from '../components/OtpNumpadModal';
import InvoiceModal from '../components/InvoiceModal';
import OrderHistorySearchSection from '../components/OrderHistorySearchSection';
import ThemeSelector from '../components/ThemeSelector';
import PwaDiagnosticsModal from '../components/PwaDiagnosticsModal';
import LogoutModal from '../components/LogoutModal';
import { getCafeTimingConfig, getCafeTimingStatus, MIN_ORDER_AMOUNT } from '../utils/cafeTiming';
import { formatInitCapInput, toInitCap } from '../utils/usernameValidator';
import { getOrderCollectedRevenue, getOrderPaymentBreakdown, getBulkAdvanceCollected } from '../utils/revenue';
import {
  getBulkCombos,
  fetchBulkCombosFromFirestore,
  addBulkCombo,
  updateBulkCombo,
  deleteBulkCombo,
  toggleBulkComboAvailability,
} from '../utils/bulkCombos';
import { updateCafeMetadataInFirestore, fetchCafesFromFirestore, subscribeToOrders, subscribeToItems, subscribeToUsers } from '../services/cafeSyncService';

export default function OwnerDashboardPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [items, setItems] = useState([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isOtpModalOpen, setIsOtpModalOpen] = useState(false);
  const [quickOtpInput, setQuickOtpInput] = useState('');
  const [quickOtpNotice, setQuickOtpNotice] = useState(null);
  const quickOtpInputRef = useRef(null);
  const quickOtpNoticeTimerRef = useRef(null);
  const [modalInitialOtp, setModalInitialOtp] = useState('');
  const [showPwaDiagModal, setShowPwaDiagModal] = useState(false);
  const [actionInProgress, setActionInProgress] = useState(null);

  // 4 Primary Owner Modules: ACTIVITIES, REVENUE, CAFE_STOCK, CUSTOMERS
  const [activeTab, setActiveTab] = useState('ACTIVITIES');
  // Independent sub-section view inside Manage Cafe & Stock (no stacked "All Sections")
  const [stockSection, setStockSection] = useState('MENU');

  // Customer Management Search & Filter
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [userProfiles, setUserProfiles] = useState([]);

  // Kanban Mobile Screen Tab State
  const [activeMobileTab, setActiveMobileTab] = useState('PREPARING');
  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [payingRefundId, setPayingRefundId] = useState(null);
  const [isPayingRefund, setIsPayingRefund] = useState(false);

  const handleLogout = () => {
    setIsLogoutModalOpen(true);
  };

  const confirmLogout = () => {
    setIsLogoutModalOpen(false);
    logout();
    navigate('/login');
  };

  // Cafe Name Customization state (strictly bound to owner's assigned cafe, never '"Campus Cafe"')
  const [cafeName, setCafeName] = useState(() => {
    const fromUser = user?.cafeName || user?.cafe || user?.cafe_name;
    if (fromUser) return String(fromUser).replace(/^"|"$/g, '').trim();
    const rawStored = localStorage.getItem('campus_cafe_name') || '';
    const cleaned = rawStored.replace(/^"|"$/g, '').trim();
    return cleaned && cleaned !== 'Campus Cafe' ? cleaned : 'Campus Cafe';
  });
  const [isEditingCafeName, setIsEditingCafeName] = useState(false);
  const [cafeNameInput, setCafeNameInput] = useState(cafeName);

  useEffect(() => {
    const activeCafe = user?.cafeName || user?.cafe || user?.cafe_name;
    if (activeCafe) {
      const cleaned = String(activeCafe).replace(/^"|"$/g, '').trim();
      setCafeName(cleaned);
      setCafeNameInput(cleaned);
      return;
    }
    // Fallback: resolve from Firestore cafes matching ownerName
    if (user?.name) {
      import('../services/cafeSyncService').then(({ fetchCafesFromFirestore }) => {
        fetchCafesFromFirestore(false).then((list) => {
          const matched = Array.isArray(list)
            ? list.find((c) => c?.ownerName && c.ownerName.trim().toLowerCase() === user.name.trim().toLowerCase())
            : null;
          if (matched?.name) {
            setCafeName(matched.name);
            setCafeNameInput(matched.name);
          }
        }).catch(() => {});
      });
    }
  }, [user]);

  // Cafe Official Bank Account UPI ID state (No QR code)
  const [cafeUpiId, setCafeUpiId] = useState(() => localStorage.getItem(`campus_cafe_upi_${cafeName}`) || `${cafeName.toLowerCase().replace(/[^a-z0-9]/g, '')}@okaxis`);
  const [upiSaveFeedback, setUpiSaveFeedback] = useState(null);

  // Cafe Deletion Request state
  const [isDeleteCafeModalOpen, setIsDeleteCafeModalOpen] = useState(false);
  const [isSubmittingDeletion, setIsSubmittingDeletion] = useState(false);
  const [deletionStatus, setDeletionStatus] = useState(() => {
    return localStorage.getItem(`campus_cafe_deletion_${cafeName}`) || null;
  });
  const [selectedBillOrder, setSelectedBillOrder] = useState(null);

  // Custom In-Campus Address & GPS Geofence state (Empty by default; owner configures per cafe)
  const [cafeCollege, setCafeCollege] = useState(() => {
    const loc = localStorage.getItem(`campus_cafe_location_${cafeName}`);
    if (loc) {
      try {
        return JSON.parse(loc).college || '';
      } catch {}
    }
    return '';
  });

  const [cafeCampusAddress, setCafeCampusAddress] = useState(() => {
    const loc = localStorage.getItem(`campus_cafe_location_${cafeName}`);
    if (loc) {
      try {
        return JSON.parse(loc).campus_address || '';
      } catch {}
    }
    return '';
  });

  const [cafeLatitude, setCafeLatitude] = useState(() => {
    const loc = localStorage.getItem(`campus_cafe_location_${cafeName}`);
    if (loc) {
      try {
        return JSON.parse(loc).latitude || '';
      } catch {}
    }
    return '';
  });

  const [cafeLongitude, setCafeLongitude] = useState(() => {
    const loc = localStorage.getItem(`campus_cafe_location_${cafeName}`);
    if (loc) {
      try {
        return JSON.parse(loc).longitude || '';
      } catch {}
    }
    return '';
  });

  const [locationFeedback, setLocationFeedback] = useState(null);
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  const [isFetchingCoords, setIsFetchingCoords] = useState(false);

  useEffect(() => {
    const savedUpi = localStorage.getItem(`campus_cafe_upi_${cafeName}`);
    if (savedUpi) setCafeUpiId(savedUpi);
    const savedDel = localStorage.getItem(`campus_cafe_deletion_${cafeName}`);
    if (savedDel) setDeletionStatus(savedDel);

    // Hydrate cafe location & UPI from Firestore so owner doesn't get false missing-address warning across devices/sessions
    let cancelled = false;
    fetchCafesFromFirestore(false)
      .then((cafes) => {
        if (cancelled || !Array.isArray(cafes)) return;
        const match = cafes.find(
          (c) => c?.name && c.name.trim().toLowerCase() === (cafeName || '').trim().toLowerCase()
        );
        if (!match) return;
        const addr = (match.campus_address || match.location || '').trim();
        if (addr && !cafeCampusAddress) setCafeCampusAddress(addr);
        if (match.college && !cafeCollege) setCafeCollege(match.college);
        if (match.latitude && !cafeLatitude) setCafeLatitude(match.latitude);
        if (match.longitude && !cafeLongitude) setCafeLongitude(match.longitude);
        if (match.upiId && !savedUpi) setCafeUpiId(match.upiId);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [cafeName]);

  const handleSaveUpiSettings = () => {
    const cleanUpi = (cafeUpiId || '').trim();
    if (!cleanUpi || !cleanUpi.includes('@')) {
      alert('Please enter a valid Bank UPI ID (e.g. yourcafe@okhdfcbank or 9876543210@paytm).');
      return;
    }
    localStorage.setItem(`campus_cafe_upi_${cafeName}`, cleanUpi);
    updateCafeMetadataInFirestore(cafeName, { upiId: cleanUpi });
    setUpiSaveFeedback('Official Bank UPI ID saved! Students will pay directly into this account through any installed UPI app.');
    setTimeout(() => setUpiSaveFeedback(null), 3500);
  };

  const handleRequestCafeDeletion = async () => {
    setIsSubmittingDeletion(true);
    try {
      await itemsApi.requestCafeDeletion(cafeName);
      setDeletionStatus('PENDING');
      localStorage.setItem(`campus_cafe_deletion_${cafeName}`, 'PENDING');
      setIsDeleteCafeModalOpen(false);
      alert(`Deletion request submitted for ${cafeName}. Awaiting Campus Admin review and approval.`);
    } catch (err) {
      console.error('Failed to request deletion:', err);
      alert(err.message || 'Failed to submit deletion request.');
    } finally {
      setIsSubmittingDeletion(false);
    }
  };

  const isAddressConfigured = Boolean(cafeCampusAddress && cafeCampusAddress.trim().length >= 5);

  const handleTabSwitch = (targetTab) => {
    if (!isAddressConfigured && targetTab !== 'PROFILE') {
      setActiveTab('PROFILE');
      setLocationFeedback({
        type: 'error',
        text: 'Action Mandatory: Please fill in and save your exact in-campus location below before accessing other dashboard modules.',
      });
      return;
    }
    setActiveTab(targetTab);
  };

  // Mobile back-gesture handling: return to mainscreen (ACTIVITIES) from secondary tabs or close OTP modal
  useEffect(() => {
    if (!isAddressConfigured || activeTab === 'ACTIVITIES') return;
    if (window.history.state?.ownerTab !== activeTab) {
      window.history.pushState(
        { ...(window.history.state || {}), ownerTab: activeTab },
        '',
        window.location.href
      );
    }
    const handleOwnerTabPop = () => {
      setActiveTab('ACTIVITIES');
    };
    window.addEventListener('popstate', handleOwnerTabPop);
    return () => window.removeEventListener('popstate', handleOwnerTabPop);
  }, [activeTab, isAddressConfigured]);

  useEffect(() => {
    if (!isOtpModalOpen) return;
    if (window.history.state?.ownerOtp !== true) {
      window.history.pushState(
        { ...(window.history.state || {}), ownerOtp: true },
        '',
        window.location.href
      );
    }
    const handleOtpPop = () => {
      setIsOtpModalOpen(false);
      setModalInitialOtp('');
    };
    window.addEventListener('popstate', handleOtpPop);
    return () => window.removeEventListener('popstate', handleOtpPop);
  }, [isOtpModalOpen]);

  // Custom In-Campus Address & GPS Geofence handlers
  const handleSaveCafeLocation = async (e) => {
    if (e) e.preventDefault();
    if (!cafeCampusAddress.trim() || cafeCampusAddress.trim().length < 5) {
      setLocationFeedback({
        type: 'error',
        text: 'Please enter the exact location/address for your cafe.',
      });
      return;
    }

    const parsedLat = parseFloat(cafeLatitude);
    const parsedLon = parseFloat(cafeLongitude);
    const payload = {
      college: cafeCollege.trim(),
      campus_address: cafeCampusAddress.trim(),
      location: cafeCampusAddress.trim(),
      latitude: !isNaN(parsedLat) ? parsedLat : null,
      longitude: !isNaN(parsedLon) ? parsedLon : null,
      geofenceRadiusKm: 1.0,
      updated_at: new Date().toISOString(),
    };

    localStorage.setItem(`campus_cafe_location_${cafeName}`, JSON.stringify(payload));
    await updateCafeMetadataInFirestore(cafeName, payload);

    // Update cafe list in memory & storage
    try {
      const cafesRaw = localStorage.getItem('campus_cafe_cafes_list');
      if (cafesRaw) {
        const cafesList = JSON.parse(cafesRaw);
        const updated = cafesList.map((c) =>
          c.name === cafeName
            ? {
                ...c,
                campus_address: payload.campus_address,
                location: payload.campus_address,
                college: payload.college,
                latitude: payload.latitude,
                longitude: payload.longitude,
              }
            : c
        );
        localStorage.setItem('campus_cafe_cafes_list', JSON.stringify(updated));
      }
    } catch {}

    window.dispatchEvent(new CustomEvent('campus_cafe_location_updated', { detail: payload }));
    setLocationFeedback({
      type: 'success',
      text: 'Custom cafe location & coordinates saved and synced!',
    });
    setTimeout(() => setLocationFeedback(null), 3500);
  };

  const handleFetchCoordsFromAddress = async () => {
    const queryStr = [cafeCampusAddress, cafeCollege].filter(Boolean).join(', ').trim();
    if (!queryStr) {
      setLocationFeedback({
        type: 'error',
        text: 'Please enter your cafe location or college/city name first to fetch coordinates.',
      });
      return;
    }
    setIsFetchingCoords(true);
    setLocationFeedback(null);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(queryStr)}`
      );
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        const fetchedLat = parseFloat(Number(data[0].lat).toFixed(6));
        const fetchedLon = parseFloat(Number(data[0].lon).toFixed(6));
        setCafeLatitude(fetchedLat);
        setCafeLongitude(fetchedLon);
        setLocationFeedback({
          type: 'success',
          text: `Coordinates fetched for "${queryStr}": ${fetchedLat}, ${fetchedLon}`,
        });
        setTimeout(() => setLocationFeedback(null), 3500);
      } else {
        setLocationFeedback({
          type: 'error',
          text: 'Could not locate that address automatically. Include city/area name, use Device GPS, or enter manually.',
        });
      }
    } catch {
      setLocationFeedback({
        type: 'error',
        text: 'Unable to fetch coordinates right now. Please try Device GPS or enter manually.',
      });
    } finally {
      setIsFetchingCoords(false);
    }
  };

  const handleDetectCurrentGps = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }
    setIsDetectingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsDetectingGps(false);
        setCafeLatitude(parseFloat(pos.coords.latitude.toFixed(6)));
        setCafeLongitude(parseFloat(pos.coords.longitude.toFixed(6)));
        setLocationFeedback({
          type: 'success',
          text: `Device GPS detected: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`,
        });
        setTimeout(() => setLocationFeedback(null), 3500);
      },
      (err) => {
        setIsDetectingGps(false);
        setLocationFeedback({
          type: 'error',
          text: `Failed to detect GPS: ${err.message}. Please enter manually or click 'Use St. Agnes College GPS'.`,
        });
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // Cafe Timing & Operating Hours State
  const [timingConfig, setTimingConfig] = useState(() => getCafeTimingConfig(cafeName));
  const [timingSaveFeedback, setTimingSaveFeedback] = useState(null);
  const [timingTick, setTimingTick] = useState(0);

  useEffect(() => {
    setTimingConfig(getCafeTimingConfig(cafeName));
  }, [cafeName]);

  useEffect(() => {
    const interval = setInterval(() => setTimingTick((t) => t + 1), 30000);
    return () => clearInterval(interval);
  }, []);

  const liveTimingStatus = useMemo(() => {
    return getCafeTimingStatus({ name: cafeName, ...timingConfig });
  }, [cafeName, timingConfig, timingTick]);

  const handleSaveTimingSettings = () => {
    localStorage.setItem(`campus_cafe_timing_${cafeName}`, JSON.stringify(timingConfig));
    setTimingSaveFeedback('Cafe operating hours & store rules saved successfully! Live status updated across the campus app.');
    setTimingTick((t) => t + 1);
    setTimeout(() => setTimingSaveFeedback(null), 3500);
  };

  // Menu Item Management state (Create / Edit / Delete / Stock)
  const [isItemFormOpen, setIsItemFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [itemFormData, setItemFormData] = useState({
    name: '',
    price: '',
    category: 'Snacks',
    is_veg: null, // mandatory; by default neither veg nor non-veg
    image_url: '',
    stock_quantity: 50,
    is_freshly_prepared: false,
    is_available: true,
    is_bulk_available: false,
    bulk_price: '',
    bulk_min_units: 30,
    cost_price: '',
  });
  const [isItemSaving, setIsItemSaving] = useState(false);
  const [itemFeedback, setItemFeedback] = useState(null);

  // Bulk Event Catering Combos Management (strictly scoped to this cafe)
  const [bulkCombos, setBulkCombos] = useState(() => getBulkCombos(cafeName));
  const [isComboFormOpen, setIsComboFormOpen] = useState(false);
  const [editingCombo, setEditingCombo] = useState(null);
  const [comboFormData, setComboFormData] = useState({
    name: '',
    description: '',
    price: '',
    cost_price: '',
    category: 'High Tea',
    is_veg: null, // mandatory Veg / Non-Veg selection
    image_url: '',
    min_units: 30,
  });
  const [comboFeedback, setComboFeedback] = useState(null);

  useEffect(() => {
    setBulkCombos(getBulkCombos(cafeName));
    const handleCombosUpdate = () => {
      setBulkCombos(getBulkCombos(cafeName));
    };
    window.addEventListener('bulk_combos_updated', handleCombosUpdate);
    fetchBulkCombosFromFirestore(cafeName).then((res) => {
      if (Array.isArray(res)) setBulkCombos(res);
    });
    return () => window.removeEventListener('bulk_combos_updated', handleCombosUpdate);
  }, [cafeName]);

  const prevOrderCountRef = useRef(0);

  // Audio Chime & Context ref
  const audioCtxRef = useRef(null);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const playChime = () => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch {
      // quiet fallback
    }
  };

  const fetchOrders = async (silent = false) => {
    if (!silent) setIsRefreshing(true);
    try {
      const [ordersData, itemsData] = await Promise.all([
        ordersApi.getAllOrders(),
        itemsApi.getItems(false)
      ]);
      const normalizedCafe = (cafeName || '').trim().toLowerCase();
      // Strict per-cafe isolation: only show orders and items belonging to THIS cafe
      const safeOrders = (Array.isArray(ordersData) ? ordersData : []).filter(
        (o) => (o?.cafe || '').trim().toLowerCase() === normalizedCafe
      );
      const safeItems = (Array.isArray(itemsData) ? itemsData : []).filter(
        (item) =>
          Array.isArray(item?.cafes) &&
          item.cafes.some((c) => (c || '').trim().toLowerCase() === normalizedCafe)
      );

      if (safeOrders.length > prevOrderCountRef.current && prevOrderCountRef.current !== 0) {
        playChime();
      }
      prevOrderCountRef.current = safeOrders.length;

      // Only re-render when orders list has changed
      setOrders((prev) => {
        if (
          prev.length === safeOrders.length &&
          prev.every((o, idx) => o.id === safeOrders[idx].id && o.status === safeOrders[idx].status)
        ) {
          return prev;
        }
        return safeOrders;
      });

      // Only re-render when items list has changed
      setItems((prev) => {
        if (
          prev.length === safeItems.length &&
          prev.every((item, idx) => {
            const fresh = safeItems[idx];
            return (
              fresh &&
              item.id === fresh.id &&
              item.stock_quantity === fresh.stock_quantity &&
              item.is_available === fresh.is_available &&
              item.price === fresh.price
            );
          })
        ) {
          return prev;
        }
        return safeItems;
      });
    } catch (err) {
      console.error('Failed to load owner data:', err);
    } finally {
      if (!silent) setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchOrders(false);
    const normalizedCafe = (cafeName || '').trim().toLowerCase();

    const unsubOrders = subscribeToOrders((liveOrders) => {
      if (!Array.isArray(liveOrders)) return;
      const safeOrders = liveOrders.filter(
        (o) => (o?.cafe || '').trim().toLowerCase() === normalizedCafe
      );
      if (safeOrders.length > prevOrderCountRef.current && prevOrderCountRef.current !== 0) {
        playChime();
      }
      prevOrderCountRef.current = safeOrders.length;
      setOrders(safeOrders);
    });

    const unsubItems = subscribeToItems((liveItems) => {
      if (!Array.isArray(liveItems)) return;
      const safeItems = liveItems.filter(
        (item) =>
          Array.isArray(item?.cafes) &&
          item.cafes.some((c) => (c || '').trim().toLowerCase() === normalizedCafe)
      );
      setItems(safeItems);
    });

    const unsubUsers = subscribeToUsers((liveUsers) => {
      if (Array.isArray(liveUsers)) setUserProfiles(liveUsers);
    });

    return () => {
      if (typeof unsubOrders === 'function') unsubOrders();
      if (typeof unsubItems === 'function') unsubItems();
      if (typeof unsubUsers === 'function') unsubUsers();
    };
  }, [cafeName]);

  // Update order status (Kanban activity)
  const handleUpdateStatus = async (orderId, newStatus) => {
    setActionInProgress(orderId);
    try {
      await ordersApi.updateOrderStatus(orderId, newStatus);
      await fetchOrders(true);
    } catch (err) {
      console.error('Failed to update status:', err);
    } finally {
      setActionInProgress(null);
    }
  };

  // Stock management actions
  const handleToggleStock = async (item) => {
    try {
      await itemsApi.toggleItemAvailability(item.id);
      await fetchOrders(true);
    } catch (err) {
      console.error('Failed to toggle stock:', err);
    }
  };

  const handleRestock = async (item, qty) => {
    try {
      await itemsApi.restockItem(item.id, qty);
      await fetchOrders(true);
    } catch (err) {
      console.error('Failed to restock item:', err);
    }
  };

  const handleSaveItem = async (e) => {
    e.preventDefault();
    setItemFeedback(null);

    // Mandatory Veg / Non-Veg validation (required by cafe owner)
    if (itemFormData.is_veg === null || itemFormData.is_veg === undefined) {
      setItemFeedback({
        type: 'error',
        text: 'Mandatory field missing: Please select whether this food item is Veg or Non-Veg.',
      });
      return;
    }

    setIsItemSaving(true);
    try {
      const scopedItemPayload = {
        ...itemFormData,
        cafes: [cafeName],
      };
      if (editingItem) {
        await itemsApi.updateItem(editingItem.id, scopedItemPayload);
        setItemFeedback({ type: 'success', text: `Updated '${itemFormData.name}' successfully.` });
      } else {
        await itemsApi.createItem(scopedItemPayload);
        setItemFeedback({ type: 'success', text: `Added '${itemFormData.name}' to live menu.` });
      }
      await fetchOrders(true);
      setIsItemFormOpen(false);
      setEditingItem(null);
    } catch (err) {
      setItemFeedback({ type: 'error', text: err?.message || 'Failed to save menu item.' });
    } finally {
      setIsItemSaving(false);
    }
  };

  const handleDeleteItem = async (itemId) => {
    if (!window.confirm('Are you sure you want to delete this menu item?')) return;
    try {
      await itemsApi.deleteItem(itemId);
      await fetchOrders(true);
    } catch (err) {
      console.error('Failed to delete item:', err);
    }
  };

  const handleSaveCafeName = async () => {
    const formattedName = toInitCap(cafeNameInput);
    if (!formattedName) return;
    setCafeNameInput(formattedName);
    try {
      await itemsApi.updateCafeName(formattedName);
      setCafeName(formattedName);
      setIsEditingCafeName(false);
    } catch {
      localStorage.setItem('campus_cafe_name', formattedName);
      setCafeName(formattedName);
      setIsEditingCafeName(false);
    }
  };

  // --- BULK EVENT COMBOS HANDLERS ---
  const [comboSelectedItems, setComboSelectedItems] = useState([]);
  const [comboItemsConfirmed, setComboItemsConfirmed] = useState(false);

  const handleToggleComboItem = (item, delta = 1) => {
    setComboItemsConfirmed(false);
    setComboSelectedItems((prev) => {
      const existingIdx = prev.findIndex((p) => String(p.id) === String(item.id));
      if (existingIdx >= 0) {
        const nextQty = prev[existingIdx].qty + delta;
        if (nextQty <= 0) {
          return prev.filter((p) => String(p.id) !== String(item.id));
        }
        return prev.map((p, idx) => (idx === existingIdx ? { ...p, qty: nextQty } : p));
      }
      if (delta <= 0) return prev;
      return [
        ...prev,
        {
          id: item.id,
          name: item.name,
          price: Number(item.bulk_price || item.price) || 0,
          cost_price: Number(item.cost_price) || Math.round((Number(item.bulk_price || item.price) || 0) * 0.65),
          qty: 1,
        },
      ];
    });
  };

  const handleConfirmComboItems = () => {
    if (comboSelectedItems.length === 0) return;
    const desc = comboSelectedItems.map((i) => (i.qty > 1 ? `${i.qty}x ${i.name}` : i.name)).join(' + ');
    const totalSelling = comboSelectedItems.reduce((sum, i) => sum + i.price * i.qty, 0);
    const totalUnit = comboSelectedItems.reduce((sum, i) => sum + i.cost_price * i.qty, 0);
    setComboFormData((prev) => ({
      ...prev,
      description: desc,
      price: String(Math.round(totalSelling)),
      cost_price: String(Math.round(totalUnit)),
    }));
    setComboItemsConfirmed(true);
  };

  const handleOpenAddCombo = () => {
    setEditingCombo(null);
    setComboSelectedItems([]);
    setComboItemsConfirmed(false);
    setComboFormData({
      name: '',
      description: '',
      price: '',
      cost_price: '',
      category: 'High Tea',
      is_veg: null,
      image_url: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=400&q=80',
      min_units: 30,
    });
    setComboFeedback(null);
    setIsComboFormOpen(true);
  };

  const handleEditCombo = (combo) => {
    setEditingCombo(combo);
    setComboSelectedItems([]);
    setComboItemsConfirmed(false);
    setComboFormData({
      name: combo.name,
      description: combo.description || '',
      price: String(combo.price),
      cost_price: combo.cost_price !== undefined ? String(combo.cost_price) : '',
      category: combo.category || 'High Tea',
      is_veg: combo.is_veg !== undefined ? combo.is_veg : null,
      image_url: combo.image_url || '',
      min_units: combo.min_units || 30,
    });
    setComboFeedback(null);
    setIsComboFormOpen(true);
  };

  const handleSaveCombo = async (e) => {
    e.preventDefault();
    if (!comboFormData.name.trim() || !comboFormData.price) {
      setComboFeedback({ type: 'error', text: 'Please enter combo name and price per unit.' });
      return;
    }

    // Mandatory Veg / Non-Veg verification for custom combos
    if (comboFormData.is_veg === null || comboFormData.is_veg === undefined) {
      setComboFeedback({
        type: 'error',
        text: 'Mandatory field missing: Please select whether this catering combo package is Veg or Non-Veg.',
      });
      return;
    }

    const priceNum = parseFloat(comboFormData.price);
    if (isNaN(priceNum) || priceNum <= 0) {
      setComboFeedback({ type: 'error', text: 'Please enter a valid price.' });
      return;
    }

    const costNum = comboFormData.cost_price ? parseFloat(comboFormData.cost_price) : Math.round(priceNum * 0.65);

    if (editingCombo) {
      await updateBulkCombo(editingCombo.id, {
        name: comboFormData.name.trim(),
        description: comboFormData.description.trim(),
        price: priceNum,
        cost_price: costNum,
        is_veg: comboFormData.is_veg,
        category: comboFormData.category,
        min_units: Number(comboFormData.min_units) || 30,
        cafe: cafeName,
        cafeName: cafeName,
        image_url:
          comboFormData.image_url.trim() ||
          'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=400&q=80',
      });
      setComboFeedback({ type: 'success', text: 'Event catering combo updated successfully!' });
    } else {
      await addBulkCombo({
        name: comboFormData.name.trim(),
        description: comboFormData.description.trim(),
        price: priceNum,
        cost_price: costNum,
        is_veg: comboFormData.is_veg,
        category: comboFormData.category,
        min_units: Number(comboFormData.min_units) || 30,
        cafe: cafeName,
        cafeName: cafeName,
        image_url:
          comboFormData.image_url.trim() ||
          'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=400&q=80',
      }, cafeName);
      setComboFeedback({ type: 'success', text: 'New catering combo package created for your cafe!' });
    }
    setBulkCombos(getBulkCombos());
    setTimeout(() => {
      setIsComboFormOpen(false);
      setEditingCombo(null);
      setComboFeedback(null);
    }, 700);
  };

  const handleDeleteCombo = (comboId) => {
    if (!window.confirm('Are you sure you want to delete this event combo?')) return;
    deleteBulkCombo(comboId);
    setBulkCombos(getBulkCombos());
  };

  const handleToggleCombo = (comboId) => {
    toggleBulkComboAvailability(comboId);
    setBulkCombos(getBulkCombos());
  };

  // --- REVENUE GENERATION CALCULATIONS ---
  const revenueStats = useMemo(() => {
    const totalRev = orders.reduce((sum, o) => sum + getOrderCollectedRevenue(o), 0);
    let cashRev = 0;
    let upiRev = 0;
    let cashCount = 0;
    let upiCount = 0;
    orders.forEach((o) => {
      const split = getOrderPaymentBreakdown(o);
      if (split.cash > 0) {
        cashRev += split.cash;
        cashCount += 1;
      }
      if (split.upi > 0) {
        upiRev += split.upi;
        upiCount += 1;
      }
    });
    const completedOrders = orders.filter((o) => o.status === 'COMPLETED');
    const completedRev = completedOrders.reduce((sum, o) => sum + getOrderCollectedRevenue(o), 0);
    const bulkOrders = orders.filter((o) => o.order_type === 'BULK_EVENT' || o.is_bulk);
    const bulkRev = bulkOrders.reduce((sum, o) => sum + getOrderCollectedRevenue(o), 0);
    const bulkAdvanceCollected = bulkOrders.reduce((sum, o) => sum + getBulkAdvanceCollected(o), 0);

    // Confidential Bulk Profit Calculations (Strictly Private to Cafe Owner)
    let bulkCost = 0;
    bulkOrders.forEach((o) => {
      if (o.status === 'CANCELLED') return;
      if (o.total_cost !== undefined) {
        bulkCost += Number(o.total_cost) || 0;
      } else if (Array.isArray(o.items) && o.items.length > 0) {
        o.items.forEach((itemEntry) => {
          const itemCost = itemEntry.cost_price_at_time !== undefined
            ? Number(itemEntry.cost_price_at_time)
            : Math.round((Number(itemEntry.price_at_time) || 50) * 0.65);
          bulkCost += itemCost * (Number(itemEntry.quantity) || 1);
        });
      } else {
        bulkCost += Math.round((Number(o.total_amount) || 0) * 0.65);
      }
    });
    const bulkProfit = Math.max(0, Math.round(bulkRev - bulkCost));
    const bulkProfitMargin = bulkRev > 0 ? Math.round((bulkProfit / bulkRev) * 100) : 0;

    return {
      grossTotal: Math.round(totalRev),
      completedTotal: Math.round(completedRev),
      cashTotal: Math.round(cashRev),
      cashCount,
      upiTotal: Math.round(upiRev),
      upiCount,
      totalOrders: orders.length,
      completedCount: completedOrders.length,
      bulkRev: Math.round(bulkRev),
      bulkAdvanceCollected: Math.round(bulkAdvanceCollected),
      bulkCost: Math.round(bulkCost),
      bulkProfit: Math.round(bulkProfit),
      bulkProfitMargin,
      bulkOrdersCount: bulkOrders.length,
      bulkOrdersList: bulkOrders,
      avgOrderValue: orders.length ? Math.round(totalRev / orders.length) : 0,
      cashPct: totalRev ? Math.round((cashRev / totalRev) * 100) : 0,
      upiPct: totalRev ? Math.round((upiRev / totalRev) * 100) : 0,
    };
  }, [orders]);

  // Format phone numbers cleanly without duplicating +91
  const formatCustomerPhone = (rawPhone) => {
    const str = String(rawPhone || '').trim();
    if (!str || str === '—') return 'Not provided';
    const digits = str.replace(/\D/g, '');
    if (digits.length === 10) return `+91 ${digits}`;
    if (digits.length === 12 && digits.startsWith('91')) return `+91 ${digits.slice(2)}`;
    return str.startsWith('+') ? str : `+91 ${str}`;
  };

  // --- CUSTOMER DIRECTORY CALCULATION (Enriched from Live User Profiles) ---
  const customersList = useMemo(() => {
    const profileByKey = new Map();
    (Array.isArray(userProfiles) ? userProfiles : []).forEach((u) => {
      if (!u) return;
      if (u.uid) profileByKey.set(`uid:${String(u.uid).toLowerCase()}`, u);
      if (u.id) profileByKey.set(`id:${String(u.id).toLowerCase()}`, u);
      if (u.email) profileByKey.set(`email:${String(u.email).trim().toLowerCase()}`, u);
      if (u.username) profileByKey.set(`user:${String(u.username).trim().toLowerCase()}`, u);
    });

    const findMatchedProfile = (userObj, fallbackUid) => {
      const candidates = [
        userObj?.uid && `uid:${String(userObj.uid).toLowerCase()}`,
        fallbackUid && `uid:${String(fallbackUid).toLowerCase()}`,
        userObj?.id && `id:${String(userObj.id).toLowerCase()}`,
        fallbackUid && `id:${String(fallbackUid).toLowerCase()}`,
        userObj?.email && `email:${String(userObj.email).trim().toLowerCase()}`,
        userObj?.username && `user:${String(userObj.username).trim().toLowerCase()}`,
      ].filter(Boolean);
      for (const k of candidates) {
        if (profileByKey.has(k)) return profileByKey.get(k);
      }
      return null;
    };

    const map = {};
    orders.forEach((o) => {
      const userObj = o.user || {};
      const liveProfile = findMatchedProfile(userObj, o.user_id);
      const resolvedEmail = liveProfile?.email || userObj.email || '';
      const resolvedUsername = liveProfile?.username || userObj.username || '';
      const resolvedName = liveProfile?.name || userObj.name || resolvedUsername || 'Campus Student';
      const resolvedPhone = liveProfile?.phone || userObj.phone || '';
      const resolvedUserType = liveProfile?.userType || userObj.userType || 'Student';
      const resolvedClass = liveProfile?.studentClass || userObj.studentClass || '';

      const key =
        (resolvedEmail && resolvedEmail.trim().toLowerCase()) ||
        (resolvedUsername && resolvedUsername.trim().toLowerCase()) ||
        (o.user_id && `uid_${o.user_id}`) ||
        resolvedName;

      if (!map[key]) {
        map[key] = {
          id: liveProfile?.id || userObj.id || o.user_id,
          name: resolvedName,
          email: resolvedEmail || '—',
          phone: resolvedPhone || '—',
          userType: resolvedUserType,
          studentClass: resolvedClass,
          ordersCount: 0,
          totalSpent: 0,
          orders: [],
          lastOrderTime: o.created_at,
        };
      } else {
        // Prefer non-empty profile data from newer orders or live profile
        if ((!map[key].phone || map[key].phone === '—') && resolvedPhone) map[key].phone = resolvedPhone;
        if ((!map[key].email || map[key].email === '—') && resolvedEmail) map[key].email = resolvedEmail;
        if (!map[key].studentClass && resolvedClass) map[key].studentClass = resolvedClass;
        if (liveProfile?.name) map[key].name = liveProfile.name;
      }

      map[key].ordersCount += 1;
      map[key].totalSpent += Number(o.total_amount) || 0;
      map[key].orders.push(o);
      if (new Date(o.created_at) > new Date(map[key].lastOrderTime)) {
        map[key].lastOrderTime = o.created_at;
      }
    });

    const list = Object.values(map);
    return list.filter((c) => {
      const q = customerSearch.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        String(c.phone).toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.userType.toLowerCase().includes(q) ||
        String(c.studentClass || '').toLowerCase().includes(q)
      );
    }).sort((a, b) => b.totalSpent - a.totalSpent);
  }, [orders, userProfiles, customerSearch]);

  // --- CONDITIONAL BULK ORDER REFUNDS (Only enabled when a customer has requested a refund with their UPI ID) ---
  const refundOrders = useMemo(() => {
    return (orders || []).filter(
      (o) =>
        (o?.is_bulk || o?.order_type === 'BULK_EVENT') &&
        o?.status === 'CANCELLED' &&
        (o?.refund_status === 'REQUESTED' || o?.refund_status === 'PAID') &&
        Boolean(o?.refund_upi_id && String(o.refund_upi_id).trim())
    );
  }, [orders]);

  const pendingRefundCount = useMemo(
    () => refundOrders.filter((o) => o?.refund_status !== 'PAID').length,
    [refundOrders]
  );

  const handleOneClickPayRefund = async (orderObj) => {
    if (!orderObj || isPayingRefund) return;
    setPayingRefundId(orderObj.id);
    setIsPayingRefund(true);
    try {
      const refTxn = `SIMREF${String(Date.now()).slice(-8)}`;
      const updated = await ordersApi.markBulkRefundPaid(orderObj.id, refTxn);
      setOrders((prev) =>
        prev.map((o) => (String(o.id) === String(updated.id) ? updated : o))
      );
    } catch (err) {
      console.error('Failed to complete refund payout:', err);
    } finally {
      setPayingRefundId(null);
      setIsPayingRefund(false);
    }
  };

  // Helper: Detect whether order was placed by Faculty or Non-Teaching Staff
  const isFacultyOrStaffOrder = (order) => {
    if (!order) return false;
    const u = order.user || {};
    const ut = (u.userType || '').toLowerCase();
    const role = (u.role || '').toLowerCase();
    return (
      u.isPriorityStaff ||
      u.isFaculty ||
      u.isStaff ||
      ut.includes('faculty') ||
      ut.includes('staff') ||
      ut.includes('professor') ||
      ut.includes('lecturer') ||
      ut.includes('instructor') ||
      ut.includes('dean') ||
      ut.includes('librarian') ||
      ut.includes('admin') ||
      role === 'staff' ||
      role === 'faculty'
    );
  };

  const handleQuickOtpVerify = (rawVal, inputEl = null) => {
    const digits = String(rawVal || '').replace(/\D/g, '').slice(0, 4);
    if (digits.length !== 4) return;

    // Immediately dismiss smartphone keyboard
    try {
      inputEl?.blur?.();
      quickOtpInputRef.current?.blur?.();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    } catch {}

    setQuickOtpInput('');

    // Check if OTP belongs to an already collected/completed or cancelled order
    const matchedPastOrder = orders.find(
      (o) =>
        String(o?.otp || '').trim() === digits &&
        (o.status === 'COMPLETED' || o.status === 'CANCELLED')
    );

    if (matchedPastOrder) {
      if (quickOtpNoticeTimerRef.current) {
        clearTimeout(quickOtpNoticeTimerRef.current);
      }
      setQuickOtpNotice(
        matchedPastOrder.status === 'COMPLETED'
          ? `Order #${matchedPastOrder.id} has already been collected & verified.`
          : `Order #${matchedPastOrder.id} was cancelled.`
      );
      quickOtpNoticeTimerRef.current = setTimeout(() => {
        setQuickOtpNotice(null);
      }, 2000);
      return;
    }

    setModalInitialOtp(digits);
    setIsOtpModalOpen(true);
  };

  // Kanban Columns - Faculty & Non-Teaching Staff orders strictly prioritized at top of list
  const sortWithPriority = (list) => {
    return [...list].sort((a, b) => {
      const aPriority = isFacultyOrStaffOrder(a) ? 1 : 0;
      const bPriority = isFacultyOrStaffOrder(b) ? 1 : 0;
      if (aPriority !== bPriority) {
        return bPriority - aPriority; // Priority orders first
      }
      return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    });
  };

  const preparingOrders = useMemo(() => sortWithPriority(orders.filter((o) => o.status === 'PREPARING')), [orders]);
  const readyOrders = useMemo(() => sortWithPriority(orders.filter((o) => o.status === 'READY_FOR_PICKUP')), [orders]);
  const completedOrders = orders.filter((o) => o.status === 'COMPLETED');

  const readyFacultyStaffCount = readyOrders.filter(isFacultyOrStaffOrder).length;

  return (
    <div
      data-role="owner"
      data-theme="owner"
      className="min-h-screen w-full max-w-full overflow-x-clip role-canvas premium-canvas campus-vector-bg text-[#0F1F1A] dark:text-[#FAF8F2] pb-safe pt-safe transition-colors"
    >
      {/* Top Banner Navigation Header */}
      <header className="sticky top-0 z-50 premium-glass border-b border-[#E8E2D2] dark:border-[#244B3F] shadow-xs px-3 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex flex-col gap-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 min-w-0">
            <div className="flex items-center gap-2.5 flex-1 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-[#064E3B] overflow-hidden flex items-center justify-center p-0.5 shadow-md shadow-emerald-950/20 shrink-0 border border-white/10">
                <img src="/logo.png" alt="Campus Cafe Official Logo" className="w-full h-full object-contain" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <h1 className="text-base sm:text-lg font-black tracking-tight text-[#1B2420] dark:text-[#FAF8F2] truncate">
                    {cafeName}
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#ECFDF5] text-[#065F46] border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800/60 shrink-0">
                    <Store className="w-3 h-3" />
                    <span>CAFE OWNER</span>
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 shadow-2xs shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    24/7 Backbone Access
                  </span>
                </div>
                <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6] font-medium truncate">
                  Manage kitchen activities, generate revenue, stock & patrons
                </p>
              </div>
            </div>

            <div className="md:hidden flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#E8E2D2]/60 dark:border-[#244B3F]/60">
              <button
                type="button"
                onClick={() => {
                  setModalInitialOtp('');
                  setIsOtpModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-linear-to-r from-[#047857] to-[#10B981] text-white text-[11px] font-black shadow-sm active:scale-95 transition-all cursor-pointer"
                title="Instant Pickup OTP Verification"
              >
                <KeyRound className="w-3.5 h-3.5 text-emerald-100" />
                <span>Verify OTP</span>
                {readyOrders.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-[#123B32] text-[9px] font-black">
                    {readyOrders.length}
                  </span>
                )}
              </button>

              <div className="flex items-center gap-2 shrink-0">
                <ThemeSelector compact={true} />

                <button
                  onClick={() => setShowPwaDiagModal(true)}
                  className="p-2 rounded-xl bg-white dark:bg-[#18382F] border border-[#E8E2D2] dark:border-[#244B3F] text-[#176B50] dark:text-[#C6E56B] hover:bg-[#F1EDE2] dark:hover:bg-[#244B3F] transition-all cursor-pointer shadow-2xs"
                  title="PWA Health & Version Diagnostics"
                >
                  <Activity className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={handleLogout}
                  className="p-2 rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200/70 dark:border-rose-900/50 cursor-pointer"
                  title="Logout"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Quick Header Actions (Desktop) */}
            <div className="hidden md:flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setModalInitialOtp('');
                  setIsOtpModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-linear-to-r from-[#047857] to-[#10B981] text-white text-xs font-black shadow-md shadow-emerald-950/15 hover:from-[#065F46] hover:to-[#059669] active:scale-95 transition-all cursor-pointer"
                title="Shortcut: Open Customer OTP Verification Panel"
              >
                <KeyRound className="w-3.5 h-3.5 text-emerald-100" />
                <span>Verify OTP</span>
                {readyOrders.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-[#123B32] text-[10px] font-black">
                    {readyOrders.length}
                  </span>
                )}
              </button>

              <button
                onClick={() => fetchOrders(false)}
                disabled={isRefreshing}
                className="p-2 rounded-xl bg-white dark:bg-[#18382F] border border-[#E8E2D2] dark:border-[#244B3F] text-[#176B50] dark:text-[#C6E56B] hover:bg-[#F1EDE2] dark:hover:bg-[#244B3F] transition-all cursor-pointer shadow-2xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              </button>

              <ThemeSelector compact={true} />

              <button
                onClick={() => setShowPwaDiagModal(true)}
                className="p-2 rounded-xl bg-white dark:bg-[#18382F] border border-[#E8E2D2] dark:border-[#244B3F] text-[#176B50] dark:text-[#C6E56B] hover:bg-[#F1EDE2] dark:hover:bg-[#244B3F] transition-all cursor-pointer shadow-2xs"
                title="PWA Health & Version Diagnostics"
              >
                <Activity className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={handleLogout}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-600 hover:text-white text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 text-xs font-bold transition-all cursor-pointer shadow-2xs active:scale-95"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Logout</span>
              </button>
            </div>
          </div>

          {/* 4 Main Module Tabs (Desktop/Tablet - Wrapped, No Hidden Horizontal Scroll) */}
          <div className="hidden md:flex flex-wrap items-center gap-1.5 bg-[#ECFDF5]/70 dark:bg-[#18382F] p-1 rounded-2xl border border-[#E8E2D2] dark:border-[#244B3F]">
            <button
              onClick={() => handleTabSwitch('ACTIVITIES')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                activeTab === 'ACTIVITIES'
                  ? 'bg-linear-to-r from-[#047857] to-[#10B981] text-white shadow-xs'
                  : 'text-[#1B2420] dark:text-[#FAF8F2] hover:bg-white/80 dark:hover:bg-[#244B3F]'
              }`}
            >
              <Utensils className="w-3.5 h-3.5" />
              <span>Kitchen Activities</span>
              {preparingOrders.length > 0 && (
                <span className="w-4 h-4 rounded-full bg-amber-400 text-[#1e1735] text-[9px] font-black flex items-center justify-center">
                  {preparingOrders.length}
                </span>
              )}
            </button>

            <button
              onClick={() => handleTabSwitch('REVENUE')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                activeTab === 'REVENUE'
                  ? 'bg-linear-to-r from-[#047857] to-[#10B981] text-white shadow-xs'
                  : 'text-[#1B2420] dark:text-[#FAF8F2] hover:bg-white/80 dark:hover:bg-[#244B3F]'
              }`}
            >
              <IndianRupee className="w-3.5 h-3.5" />
              <span>Generate Revenue</span>
            </button>

            <button
              onClick={() => handleTabSwitch('CAFE_STOCK')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                activeTab === 'CAFE_STOCK'
                  ? 'bg-linear-to-r from-[#047857] to-[#10B981] text-white shadow-xs'
                  : 'text-[#1B2420] dark:text-[#FAF8F2] hover:bg-white/80 dark:hover:bg-[#244B3F]'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Stock</span>
            </button>

            <button
              onClick={() => handleTabSwitch('CUSTOMERS')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                activeTab === 'CUSTOMERS'
                  ? 'bg-linear-to-r from-[#047857] to-[#10B981] text-white shadow-xs'
                  : 'text-[#1B2420] dark:text-[#FAF8F2] hover:bg-white/80 dark:hover:bg-[#244B3F]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Customers</span>
              <span className="text-[10px] bg-[#176B50]/15 dark:bg-[#176B50]/35 text-[#176B50] dark:text-[#C6E56B] px-1.5 py-0.2 rounded-full">
                {customersList.length}
              </span>
            </button>

            <button
              onClick={() => handleTabSwitch('PROFILE')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                activeTab === 'PROFILE'
                  ? 'bg-linear-to-r from-[#047857] to-[#10B981] text-white shadow-xs'
                  : 'text-[#1B2420] dark:text-[#FAF8F2] hover:bg-white/80 dark:hover:bg-[#244B3F]'
              }`}
            >
              <Store className="w-3.5 h-3.5" />
              <span>Cafe Profile</span>
            </button>

            <button
              onClick={() => handleTabSwitch('HISTORY')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                activeTab === 'HISTORY'
                  ? 'bg-linear-to-r from-[#047857] to-[#10B981] text-white shadow-xs'
                  : 'text-[#1B2420] dark:text-[#FAF8F2] hover:bg-white/80 dark:hover:bg-[#244B3F]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Order History</span>
            </button>

            {refundOrders.length > 0 && (
              <button
                onClick={() => handleTabSwitch('REFUNDS')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                  activeTab === 'REFUNDS'
                    ? 'bg-linear-to-r from-[#047857] to-[#10B981] text-white shadow-xs'
                    : 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/40'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Refunds</span>
                {pendingRefundCount > 0 && (
                  <span className="w-4 h-4 rounded-full bg-rose-600 text-white text-[9px] font-black flex items-center justify-center">
                    {pendingRefundCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 pb-24 md:pb-8 space-y-5">
        {/* Mandatory In-Campus Address Warning Banner if Missing */}
        {!isAddressConfigured && (
          <div className="p-4 rounded-2xl bg-amber-500/15 border-2 border-amber-500/50 text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs">
                <p className="font-black text-sm">Mandatory In-Campus Address Required</p>
                <p className="mt-0.5 font-medium leading-relaxed">
                  To activate student ordering and access the rest of your dashboard, enter and save where your cafe counter is situated in the college (e.g., Centenary Block, Ground Floor).
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('PROFILE')}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black shrink-0 self-start sm:self-auto cursor-pointer"
            >
              Set Address Now
            </button>
          </div>
        )}
        {/* ================= TAB 1: KITCHEN ACTIVITIES & LIVE KANBAN ================= */}
        {activeTab === 'ACTIVITIES' && (
          <div className="space-y-5">
            {/* Dedicated Highlighted Customer Pickup & OTP Verification Section */}
            <section
              aria-label="Customer Pickup OTP Verification"
              className="p-4 sm:p-5 rounded-3xl bg-linear-to-br from-[#047857]/[0.07] via-white to-[#0D9488]/[0.09] dark:from-[#059669]/25 dark:via-[#122B24] dark:to-[#0E241E] border-2 border-[#059669]/35 dark:border-[#10B981]/30 shadow-sm animate-otp-glow"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-linear-to-br from-[#123B32] to-[#176B50] text-[#C6E56B] flex items-center justify-center shadow-md shadow-[#123B32]/20 shrink-0">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm sm:text-base font-black text-[#1B2420] dark:text-[#FAF8F2]">
                        Customer Pickup &amp; OTP Verification
                      </h2>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide bg-[#176B50] text-white">
                        Instant Handover
                      </span>
                    </div>
                    <p className="text-xs text-[#54635A] dark:text-[#A5BCB0] font-medium mt-0.5">
                      Type the customer&apos;s 4-digit pickup OTP or open the touch keypad to verify and complete handover immediately.
                    </p>
                    <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px] font-bold">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {readyOrders.length} Ready for Pickup
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                        <span className="w-2 h-2 rounded-full bg-amber-500 animate-status-pulse" />
                        <Clock className="w-3.5 h-3.5" />
                        {preparingOrders.length} Preparing in Kitchen
                      </span>
                    </div>
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (quickOtpInput.length === 4) {
                      handleQuickOtpVerify(quickOtpInput, quickOtpInputRef.current);
                    } else {
                      try {
                        quickOtpInputRef.current?.blur?.();
                      } catch {}
                      setModalInitialOtp(quickOtpInput);
                      setQuickOtpInput('');
                      setIsOtpModalOpen(true);
                    }
                  }}
                  className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0"
                >
                  <div className="relative">
                    <input
                      ref={quickOtpInputRef}
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={quickOtpInput}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                        setQuickOtpInput(digits);
                        if (digits.length === 4) {
                          handleQuickOtpVerify(digits, e.target);
                        }
                      }}
                      placeholder="4-digit OTP"
                      aria-label="Enter 4-digit customer pickup OTP"
                      className="w-full sm:w-36 px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#0D211B] border-2 border-[#176B50]/40 dark:border-[#C6E56B]/35 text-center font-mono text-sm font-black tracking-[0.25em] text-[#123B32] dark:text-[#C6E56B] placeholder:tracking-normal placeholder:font-sans placeholder:font-semibold placeholder:text-xs focus:outline-none focus:border-[#176B50] focus:ring-4 focus:ring-[#176B50]/15"
                    />
                  </div>

                  <button
                    type="submit"
                    className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-linear-to-r from-[#123B32] to-[#176B50] text-white text-xs sm:text-sm font-black shadow-lg shadow-[#123B32]/25 hover:from-[#0B2620] hover:to-[#123B32] active:scale-95 transition-all cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-amber-300" />
                    <span>Verify Pickup OTP</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      handleTabSwitch('CAFE_STOCK');
                      setStockSection('MENU');
                    }}
                    className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#18382F] border border-[#E8E2D2] dark:border-[#244B3F] text-[#176B50] dark:text-[#C6E56B] text-xs font-bold hover:bg-[#F1EDE2] dark:hover:bg-[#244B3F] transition-colors cursor-pointer"
                  >
                    <Package className="w-3.5 h-3.5" />
                    <span>Quick Stock</span>
                  </button>
                </form>
              </div>
              {quickOtpNotice && (
                <div
                  role="status"
                  aria-live="polite"
                  className="mt-3 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border-2 border-amber-400 dark:border-amber-600 text-amber-900 dark:text-amber-200 text-xs font-black flex items-center gap-2 shadow-sm animate-in fade-in"
                >
                  <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>{quickOtpNotice}</span>
                </div>
              )}
            </section>

            {/* Mobile Tab Pill Switcher */}
            <div className="flex md:hidden p-1 rounded-2xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-2xs">
              <button
                onClick={() => setActiveMobileTab('PREPARING')}
                className={`flex-1 py-2 text-xs font-black rounded-xl transition-all ${
                  activeMobileTab === 'PREPARING'
                    ? 'bg-amber-400 text-[#1e1735] shadow-xs'
                    : 'text-[#1B2420] dark:text-[#FAF8F2]'
                }`}
              >
                🍳 Preparing ({preparingOrders.length})
              </button>
              <button
                onClick={() => setActiveMobileTab('READY')}
                className={`flex-1 py-2 text-xs font-black rounded-xl transition-all ${
                  activeMobileTab === 'READY'
                    ? 'bg-emerald-500 text-white shadow-xs'
                    : 'text-[#1B2420] dark:text-[#FAF8F2]'
                }`}
              >
                ✨ Ready ({readyOrders.length})
              </button>
              <button
                onClick={() => setActiveMobileTab('COMPLETED')}
                className={`flex-1 py-2 text-xs font-black rounded-xl transition-all ${
                  activeMobileTab === 'COMPLETED'
                    ? 'bg-[#123B32] dark:bg-[#176B50] text-[#FAF8F2] shadow-xs'
                    : 'text-[#1B2420] dark:text-[#FAF8F2]'
                }`}
              >
                ✓ Completed ({completedOrders.length})
              </button>
            </div>

            {/* Faculty & Non-Teaching Staff Priority Delivery Alert Banner */}
            {readyFacultyStaffCount > 0 && (
              <div className="mb-4 p-3.5 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-400 text-amber-950 font-black border-2 border-amber-600 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 animate-pulse">
                <div className="flex items-center gap-2.5">
                  <Award className="w-5 h-5 text-amber-950 shrink-0" />
                  <div>
                    <span className="text-xs uppercase tracking-wider font-black block">
                      ⚡ FACULTY & STAFF PRIORITY QUEUE ACTIVE ({readyFacultyStaffCount} Ready for Pickup)
                    </span>
                    <span className="text-[11px] font-semibold text-amber-950/90 block leading-tight">
                      Express Delivery Policy: Faculty & Non-Teaching Staff orders must be handed over first before delivering student orders.
                    </span>
                  </div>
                </div>
                <span className="self-start sm:self-auto px-3 py-1 bg-amber-950 text-amber-200 text-xs font-black rounded-xl uppercase tracking-wider shrink-0">
                  Deliver First
                </span>
              </div>
            )}

            {/* 3-Column Kanban Board */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Column 1: PREPARING */}
              <div className={`space-y-3 ${activeMobileTab !== 'PREPARING' ? 'hidden md:block' : ''}`}>
                <div className="flex items-center justify-between p-3 rounded-2xl bg-amber-500/10 dark:bg-amber-950/30 border border-amber-300/40 dark:border-amber-800/40">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse"></span>
                    <h3 className="text-xs font-black uppercase tracking-wider text-amber-800 dark:text-amber-300">
                      Kitchen Preparing ({preparingOrders.length})
                    </h3>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {preparingOrders.map((order) => {
                    const isExpanded = expandedOrderId === order.id;
                    return (
                    <div
                      key={order.id}
                      className={`rounded-2xl bg-white dark:bg-[#122B24] border-2 transition-all ${
                        isFacultyOrStaffOrder(order)
                          ? 'border-amber-400 dark:border-amber-500 shadow-md ring-1 ring-amber-400/40'
                          : 'border-amber-200/60 dark:border-[#244B3F] shadow-sm'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                        aria-expanded={isExpanded}
                        className="w-full p-3 sm:p-3.5 flex items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-[#176B50] dark:text-[#C6E56B] truncate">
                              Order #{order.id}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 shrink-0">
                              OTP: {order.otp}
                            </span>
                          </div>
                          <div className="text-[11px] font-bold text-[#1B2420] dark:text-[#FAF8F2] truncate mt-0.5">
                            {order.user?.name || 'Customer'} • {order.items?.length || 1} items
                          </div>
                          <div className="text-[10px] text-[#647369] dark:text-[#9BB2A6] font-medium mt-0.5">
                            {new Date(order.created_at || Date.now()).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-mono font-black text-[#176B50] dark:text-[#C6E56B] tabular-nums">
                            ₹{order.total_amount}
                          </span>
                          <ChevronDown className={`w-4 h-4 text-[#647369] transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                        </div>
                      </button>

                      {isExpanded && (
                      <div className="px-3.5 pb-3.5 pt-2 border-t border-[#E8E2D2]/80 dark:border-[#244B3F]/80 space-y-3">

                      {/* Faculty / Non-Teaching Staff Priority Tag */}
                      {isFacultyOrStaffOrder(order) && (
                        <div className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-[10px] font-black uppercase flex items-center gap-1">
                          <Award className="w-3 h-3 text-amber-600 shrink-0" />
                          <span>⭐ Priority: Faculty & Staff</span>
                        </div>
                      )}

                      {/* Bulk Catering Order & Confidential Profit Indicator */}
                      {(order.order_type === 'BULK_EVENT' || order.is_bulk) && (
                        <div className="flex items-center justify-between px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[10px]">
                          <span className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                            <Package className="w-3 h-3 text-emerald-600" />
                            <span>Bulk Catering ({order.event_title || order.department || 'Event'})</span>
                          </span>
                          <span className="font-mono font-black text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                            <Lock className="w-2.5 h-2.5" />
                            <span>Profit: ₹{order.total_profit !== undefined ? order.total_profit : Math.round((Number(order.total_amount) || 0) * 0.35)}</span>
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2]">
                        <div className="truncate flex items-center gap-1.5">
                          <span>{order.user?.name || 'Customer'}</span>
                          {(order.user?.studentClass || order.user?.userType) && (
                            <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-[#176B50]/10 dark:bg-[#176B50]/30 text-[#176B50] dark:text-[#C6E56B] border border-[#E8E2D2] dark:border-[#244B3F]">
                              {order.user?.studentClass || order.user?.userType}
                            </span>
                          )}
                        </div>
                        <span className="text-[#176B50] font-mono shrink-0">₹{order.total_amount}</span>
                      </div>

                      <div className="space-y-1 text-xs text-[#1B2420] dark:text-[#FAF8F2]/90 border-t border-[#E8E2D2] dark:border-[#244B3F] pt-2">
                        {order.items?.map((item) => (
                          <div key={item.id} className="flex justify-between">
                            <span>{item.quantity}x {item.item?.name}</span>
                            <span className="font-mono text-[11px]">₹{item.price_at_time * item.quantity}</span>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-1.5 pt-1">
                        {(order.order_type === 'BULK_EVENT' || order.is_bulk) &&
                          order.status !== 'CANCELLED' &&
                          order.payment_status !== 'FULLY_PAID' &&
                          Number(order.balance_due ?? 0) > 0 && (
                            <button
                              type="button"
                              onClick={async () => {
                                setActionInProgress(order.id);
                                try {
                                  const updated = await ordersApi.completeBulkBalancePayment(order.id, 'CASH', 'CONFIRM_PAID');
                                  setOrders((prev) => prev.map((o) => (String(o.id) === String(order.id) ? updated : o)));
                                } catch (err) {
                                  alert(err?.message || 'Failed to mark cash payment as verified.');
                                } finally {
                                  setActionInProgress(null);
                                }
                              }}
                              disabled={actionInProgress === order.id}
                              className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs shadow-xs transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
                            >
                              <Banknote className="w-3.5 h-3.5" />
                              <span>Mark 70% Cash Verified (₹{Number(order.balance_due || 0).toFixed(2)})</span>
                            </button>
                          )}

                        <button
                          onClick={() => handleUpdateStatus(order.id, 'READY_FOR_PICKUP')}
                          disabled={actionInProgress === order.id}
                          className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>Mark Ready for Pickup</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedBillOrder(order)}
                          className="w-full py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#18382F] text-slate-800 dark:text-slate-200 font-bold text-xs shadow-2xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>View Official Bill & OTP</span>
                        </button>
                      </div>
                      </div>
                      )}
                    </div>
                    );
                  })}

                  {preparingOrders.length === 0 && (
                    <div className="p-8 text-center text-xs text-[#647369] dark:text-[#9BB2A6] rounded-3xl border border-dashed border-[#E8E2D2] dark:border-[#244B3F]">
                      No orders currently in preparation
                    </div>
                  )}
                </div>
              </div>

              {/* Column 2: READY FOR PICKUP */}
              <div className={`space-y-3 ${activeMobileTab !== 'READY' ? 'hidden md:block' : ''}`}>
                <div className="flex items-center justify-between p-3 rounded-2xl bg-emerald-500/10 dark:bg-emerald-950/30 border border-emerald-300/40 dark:border-emerald-800/40">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-bounce"></span>
                    <h3 className="text-xs font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                      Ready at Counter ({readyOrders.length})
                    </h3>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {readyOrders.map((order) => {
                    const isExpanded = expandedOrderId === order.id;
                    return (
                    <div
                      key={order.id}
                      className={`rounded-2xl bg-white dark:bg-[#122B24] border-2 transition-all ${
                        isFacultyOrStaffOrder(order)
                          ? 'border-amber-400 dark:border-amber-500 shadow-md ring-2 ring-amber-400/50'
                          : 'border-emerald-400 dark:border-emerald-600 shadow-sm'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                        aria-expanded={isExpanded}
                        className="w-full p-3 sm:p-3.5 flex items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-emerald-700 dark:text-emerald-300 truncate">
                              Order #{order.id}
                            </span>
                            <span className="text-[10px] font-black font-mono px-2 py-0.5 rounded-md bg-emerald-500 text-white tracking-wider shrink-0">
                              OTP {order.otp}
                            </span>
                          </div>
                          <div className="text-[11px] font-bold text-[#1B2420] dark:text-[#FAF8F2] truncate mt-0.5">
                            {order.user?.name || 'Customer'} • {order.items?.length || 1} items
                          </div>
                          <div className="text-[10px] text-[#647369] dark:text-[#9BB2A6] font-medium mt-0.5">
                            {new Date(order.created_at || Date.now()).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-mono font-black text-emerald-600 tabular-nums">
                            ₹{order.total_amount}
                          </span>
                          <ChevronDown className={`w-4 h-4 text-[#647369] transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                        </div>
                      </button>

                      {isExpanded && (
                      <div className="px-3.5 pb-3.5 pt-2 border-t border-[#E8E2D2]/80 dark:border-[#244B3F]/80 space-y-3">

                      {/* Faculty / Non-Teaching Staff Priority Tag */}
                      {isFacultyOrStaffOrder(order) && (
                        <div className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/90 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-[10.5px] font-black uppercase flex items-center justify-between">
                          <span className="flex items-center gap-1">
                            <Award className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span>⭐ Priority Faculty / Staff</span>
                          </span>
                          <span className="px-1.5 py-0.5 rounded-md bg-amber-500 text-amber-950 text-[9px] font-extrabold uppercase">
                            Serve First
                          </span>
                        </div>
                      )}

                      {/* Bulk Catering Order & Confidential Profit Indicator */}
                      {(order.order_type === 'BULK_EVENT' || order.is_bulk) && (
                        <div className="flex items-center justify-between px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[10px]">
                          <span className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                            <Package className="w-3 h-3 text-emerald-600" />
                            <span>Bulk Catering ({order.event_title || order.department || 'Event'})</span>
                          </span>
                          <span className="font-mono font-black text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                            <Lock className="w-2.5 h-2.5" />
                            <span>Profit: ₹{order.total_profit !== undefined ? order.total_profit : Math.round((Number(order.total_amount) || 0) * 0.35)}</span>
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2]">
                        <div className="truncate flex items-center gap-1.5">
                          <span>{order.user?.name || 'Customer'}</span>
                          {(order.user?.studentClass || order.user?.userType) && (
                            <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-[#176B50]/10 dark:bg-[#176B50]/30 text-[#176B50] dark:text-[#C6E56B] border border-[#E8E2D2] dark:border-[#244B3F]">
                              {order.user?.studentClass || order.user?.userType}
                            </span>
                          )}
                        </div>
                        <span className="text-emerald-600 font-mono shrink-0">₹{order.total_amount} ({order.payment_method})</span>
                      </div>

                      <div className="space-y-1 text-xs text-[#1B2420] dark:text-[#FAF8F2]/90 border-t border-[#E8E2D2] dark:border-[#244B3F] pt-2">
                        {order.items?.map((item) => (
                          <div key={item.id} className="flex justify-between">
                            <span>{item.quantity}x {item.item?.name}</span>
                            <span className="font-mono text-[11px]">₹{item.price_at_time * item.quantity}</span>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-1.5 pt-1">
                        {(order.order_type === 'BULK_EVENT' || order.is_bulk) &&
                          order.status !== 'CANCELLED' &&
                          order.payment_status !== 'FULLY_PAID' &&
                          Number(order.balance_due ?? 0) > 0 && (
                            <button
                              type="button"
                              onClick={async () => {
                                setActionInProgress(order.id);
                                try {
                                  const updated = await ordersApi.completeBulkBalancePayment(order.id, 'CASH', 'CONFIRM_PAID');
                                  setOrders((prev) => prev.map((o) => (String(o.id) === String(order.id) ? updated : o)));
                                } catch (err) {
                                  alert(err?.message || 'Failed to mark cash payment as verified.');
                                } finally {
                                  setActionInProgress(null);
                                }
                              }}
                              disabled={actionInProgress === order.id}
                              className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs shadow-xs transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
                            >
                              <Banknote className="w-3.5 h-3.5" />
                              <span>Mark 70% Cash Verified (₹{Number(order.balance_due || 0).toFixed(2)})</span>
                            </button>
                          )}

                        <button
                          onClick={() => handleUpdateStatus(order.id, 'COMPLETED')}
                          disabled={actionInProgress === order.id}
                          className="w-full py-2.5 rounded-xl bg-[#123B32] hover:bg-[#176B50] text-white font-bold text-xs shadow-xs transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Verify & Complete Pickup</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedBillOrder(order)}
                          className="w-full py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#18382F] text-slate-800 dark:text-slate-200 font-bold text-xs shadow-2xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>View Official Bill & OTP</span>
                        </button>
                      </div>
                      </div>
                      )}
                    </div>
                    );
                  })}

                  {readyOrders.length === 0 && (
                    <div className="p-8 text-center text-xs text-[#647369] dark:text-[#9BB2A6] rounded-3xl border border-dashed border-[#E8E2D2] dark:border-[#244B3F]">
                      No orders waiting at pickup counter
                    </div>
                  )}
                </div>
              </div>

              {/* Column 3: COMPLETED ORDERS */}
              <div className={`space-y-3 ${activeMobileTab !== 'COMPLETED' ? 'hidden md:block' : ''}`}>
                <div className="flex items-center justify-between p-3 rounded-2xl bg-[#F1EDE2]0/10 dark:bg-[#18382F] border border-[#176B50]/30/40 dark:border-[#244B3F]/40">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#176B50] dark:text-[#C6E56B]" />
                    <h3 className="text-xs font-black uppercase tracking-wider text-[#1B2420] dark:text-[#FAF8F2]">
                      Completed Pickups ({completedOrders.length})
                    </h3>
                  </div>
                </div>

                <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
                  {completedOrders.map((order) => {
                    const isExpanded = expandedOrderId === order.id;
                    return (
                    <div
                      key={order.id}
                      className="rounded-2xl bg-white/80 dark:bg-[#122B24]/80 border border-[#E8E2D2] dark:border-[#244B3F] transition-all"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedOrderId(isExpanded ? null : order.id)}
                        aria-expanded={isExpanded}
                        className="w-full p-3 flex items-center justify-between gap-2 text-left text-xs font-bold cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[#1B2420] dark:text-[#FAF8F2] truncate">
                              #{order.id} • {order.user?.name || 'Customer'}
                            </span>
                            {order.otp && (
                              <span className="text-[10px] font-mono font-black px-1.5 py-0.5 rounded bg-[#176B50]/12 dark:bg-[#176B50]/30 text-[#176B50] dark:text-[#C6E56B] shrink-0">
                                OTP {order.otp}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#647369] dark:text-[#9BB2A6] font-medium mt-0.5">
                            {new Date(order.created_at || Date.now()).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">₹{order.total_amount}</span>
                          <ChevronDown className={`w-4 h-4 text-[#647369] transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="px-3 pb-3 pt-2 border-t border-[#E8E2D2]/80 dark:border-[#244B3F]/80 space-y-1.5 text-[11px]">
                          {(order.order_type === 'BULK_EVENT' || order.is_bulk) && (
                            <div className="flex items-center justify-between text-[10px] text-emerald-700 dark:text-emerald-300 font-bold">
                              <span>📦 Bulk Catering</span>
                              <span className="font-mono">🔒 Profit: ₹{order.total_profit !== undefined ? order.total_profit : Math.round((Number(order.total_amount) || 0) * 0.35)}</span>
                            </div>
                          )}
                          <p className="text-[#647369] dark:text-[#9BB2A6]">
                            {order.items?.length || 1} items • {order.payment_method}
                          </p>
                          <div className="space-y-0.5 text-[11px] text-[#1B2420] dark:text-[#FAF8F2]/90">
                            {(order.items || []).map((it, idx) => (
                              <div key={it.id || idx} className="flex justify-between">
                                <span>{it.quantity}x {it.item?.name || it.name || 'Item'}</span>
                                <span className="font-mono">₹{Number(it.price_at_time || 0) * Number(it.quantity || 1)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 2: GENERATE REVENUE ================= */}
        {activeTab === 'REVENUE' && (
          <div className="space-y-6">
            {/* Revenue Highlights Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-5 rounded-3xl bg-linear-to-br from-[#123B32] to-[#176B50] text-white shadow-md shadow-[#123B32]/20 space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#C6E56B]">
                  Gross Cafe Revenue
                </span>
                <div className="text-3xl font-black">
                  ₹{revenueStats.grossTotal.toLocaleString('en-IN')}
                </div>
                <p className="text-xs text-[#C6E56B]/80">
                  Total revenue generated across all orders
                </p>
              </div>

              <div className="p-5 rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-xs space-y-2">
                <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
                  <span className="text-[11px] font-black uppercase tracking-wider text-[#647369] dark:text-[#9BB2A6]">
                    UPI Online Collections
                  </span>
                  <Smartphone className="w-4 h-4" />
                </div>
                <div className="text-3xl font-black text-[#1B2420] dark:text-[#FAF8F2]">
                  ₹{revenueStats.upiTotal.toLocaleString('en-IN')}
                </div>
                <p className="text-xs text-emerald-600 font-bold">
                  {revenueStats.upiPct}% of total volume ({revenueStats.upiCount} orders)
                </p>
              </div>

              <div className="p-5 rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-xs space-y-2">
                <div className="flex items-center justify-between text-amber-500">
                  <span className="text-[11px] font-black uppercase tracking-wider text-[#647369] dark:text-[#9BB2A6]">
                    Cash at Register
                  </span>
                  <Banknote className="w-4 h-4" />
                </div>
                <div className="text-3xl font-black text-[#1B2420] dark:text-[#FAF8F2]">
                  ₹{revenueStats.cashTotal.toLocaleString('en-IN')}
                </div>
                <p className="text-xs text-amber-600 font-bold">
                  {revenueStats.cashPct}% of total volume ({revenueStats.cashCount} orders)
                </p>
              </div>

              <div className="p-5 rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-xs space-y-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-[#647369] dark:text-[#9BB2A6]">
                  Average Ticket Value
                </span>
                <div className="text-3xl font-black text-[#1B2420] dark:text-[#FAF8F2]">
                  ₹{revenueStats.avgOrderValue}
                </div>
                <p className="text-xs text-[#176B50] dark:text-[#C6E56B] font-medium">
                  Across {revenueStats.totalOrders} total campus orders
                </p>
              </div>
            </div>

            {/* Payment Method Split & Bulk Event Contributions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-xs space-y-4">
                <h3 className="text-base font-black text-[#1B2420] dark:text-[#FAF8F2]">
                  Payment Method Split
                </h3>
                
                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-xs font-bold mb-1">
                      <span>UPI QR Online Payments</span>
                      <span className="text-emerald-600">₹{revenueStats.upiTotal} ({revenueStats.upiPct}%)</span>
                    </div>
                    <div className="w-full h-3 rounded-full bg-[#F1EDE2] dark:bg-[#18382F] overflow-hidden">
                      <div
                        style={{ width: `${revenueStats.upiPct}%` }}
                        className="h-full bg-emerald-500 rounded-full"
                      ></div>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-bold mb-1">
                      <span>Cash on Pickup</span>
                      <span className="text-amber-500">₹{revenueStats.cashTotal} ({revenueStats.cashPct}%)</span>
                    </div>
                    <div className="w-full h-3 rounded-full bg-[#F1EDE2] dark:bg-[#18382F] overflow-hidden">
                      <div
                        style={{ width: `${revenueStats.cashPct}%` }}
                        className="h-full bg-amber-400 rounded-full"
                      ></div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-5 sm:p-6 rounded-3xl bg-emerald-950/15 dark:bg-emerald-950/35 border border-emerald-500/35 dark:border-emerald-500/30 shadow-xs space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <GraduationCap className="w-5 h-5 text-[#176B50] dark:text-[#C6E56B]" />
                    <h3 className="text-base font-black text-[#1B2420] dark:text-[#FAF8F2]">
                      Bulk Catering & Event Orders
                    </h3>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[9.5px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                    <Lock className="w-2.5 h-2.5" />
                    Owner Summary
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-2xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F]">
                    <div className="text-[10px] font-bold text-[#647369] dark:text-[#9BB2A6]">Total Bulk Revenue</div>
                    <div className="text-lg sm:text-xl font-black font-mono text-[#1B2420] dark:text-[#FAF8F2] mt-0.5">
                      ₹{revenueStats.bulkRev.toLocaleString('en-IN')}
                    </div>
                    <div className="text-[9.5px] text-[#647369] dark:text-[#9BB2A6] mt-0.5">
                      {revenueStats.bulkOrdersCount} Bulk Orders (₹{revenueStats.bulkAdvanceCollected.toLocaleString('en-IN')} advance)
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-500/30">
                    <div className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                      <span>Bulk Net Profit</span>
                    </div>
                    <div className="text-lg sm:text-xl font-black font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
                      ₹{revenueStats.bulkProfit.toLocaleString('en-IN')}
                    </div>
                    <div className="text-[9.5px] font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">
                      {revenueStats.bulkProfitMargin}% Margin
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#647369] dark:text-[#9BB2A6] pt-1 border-t border-[#E8E2D2]/60 dark:border-[#244B3F]/60">
                  <span>Estimated Total Prep Cost:</span>
                  <span className="font-mono font-bold text-[#1B2420] dark:text-[#FAF8F2]">₹{revenueStats.bulkCost.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 3: STOCK (MENU & BULK COMBOS) ================= */}
        {activeTab === 'CAFE_STOCK' && (
          <div className="space-y-6">
            {/* Independent Sub-Section Tabs (2 Sections Only: Menu & Stock, Bulk Combos) */}
            <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-2xl bg-white/95 dark:bg-[#122B24]/95 border border-[#E8E2D2] dark:border-[#244B3F] shadow-2xs">
              {[
                { id: 'MENU', label: `Menu & Stock (${items.length})` },
                { id: 'COMBOS', label: 'Bulk Combos' },
              ].map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setStockSection(sec.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all cursor-pointer ${
                    stockSection === sec.id
                      ? 'bg-linear-to-r from-[#047857] to-[#10B981] text-white shadow-xs'
                      : 'bg-[#ECFDF5]/80 dark:bg-[#18382F] text-[#065F46] dark:text-[#FAF8F2] hover:bg-[#ECFDF5] dark:hover:bg-[#244B3F]'
                  }`}
                >
                  {sec.label}
                </button>
              ))}
            </div>

            {/* Bulk Event Catering Combos Section (Created & Managed by Cafe Owner) */}
            {stockSection === 'COMBOS' && (
            <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-amber-500 fill-amber-500" />
                    <h3 className="text-base font-black text-[#1B2420] dark:text-[#FAF8F2]">
                      Bulk Event Combos & Packages ({bulkCombos.filter((c) => !c.cafe || !c.cafeName || (c.cafe && c.cafe.toLowerCase() === cafeName.toLowerCase()) || (c.cafeName && c.cafeName.toLowerCase() === cafeName.toLowerCase())).length} Packages)
                    </h3>
                  </div>
                  <p className="text-xs text-[#647369] dark:text-[#9BB2A6] mt-0.5">
                    Create readymade catering combos for college fests, department seminars, and campus conferences. Users can select these with 1 click.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleOpenAddCombo}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#123B32] hover:bg-[#176B50] text-[#FAF8F2] text-xs font-bold transition-all shadow-xs cursor-pointer self-start sm:self-auto"
                >
                  <Plus className="w-4 h-4 text-[#C6E56B]" />
                  <span>Create New Combo</span>
                </button>
              </div>

              {bulkCombos.filter((c) => !c.cafe || !c.cafeName || (c.cafe && c.cafe.toLowerCase() === cafeName.toLowerCase()) || (c.cafeName && c.cafeName.toLowerCase() === cafeName.toLowerCase())).length === 0 ? (
                <div className="p-6 rounded-2xl bg-[#FAF8F2] dark:bg-[#18382F]/50 border border-dashed border-[#E8E2D2] dark:border-[#244B3F] text-center space-y-1.5">
                  <Package className="w-7 h-7 mx-auto text-[#647369] dark:text-[#9BB2A6] opacity-60" />
                  <div className="font-bold text-xs text-[#1B2420] dark:text-[#FAF8F2]">
                    No Catering Combos Created for {cafeName} Yet
                  </div>
                  <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6]">
                    Click 'Create New Combo' above to design your first custom bulk combo package with confidential profit margins.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  {bulkCombos
                    .filter((c) => !c.cafe || !c.cafeName || (c.cafe && c.cafe.toLowerCase() === cafeName.toLowerCase()) || (c.cafeName && c.cafeName.toLowerCase() === cafeName.toLowerCase()))
                    .map((combo) => {
                      const costVal = combo.cost_price !== undefined ? Number(combo.cost_price) : Math.round(combo.price * 0.65);
                      const profitVal = Math.max(0, combo.price - costVal);
                      const marginPct = combo.price > 0 ? Math.round((profitVal / combo.price) * 100) : 0;

                      return (
                        <div
                          key={combo.id}
                          className="p-3.5 rounded-2xl bg-[#F1EDE2] dark:bg-[#18382F] border border-[#E8E2D2] dark:border-[#244B3F] space-y-2.5 flex flex-col justify-between"
                        >
                          <div className="flex items-start gap-3">
                            <img
                              src={combo.image_url}
                              alt={combo.name}
                              className="w-14 h-14 rounded-xl object-cover shrink-0 border border-[#E8E2D2] dark:border-[#244B3F]"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                  Bulk Package
                                </span>
                                {combo.is_veg !== undefined && (
                                  <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${
                                    combo.is_veg
                                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                                  }`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${combo.is_veg ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                                    <span>{combo.is_veg ? 'Veg' : 'Non-Veg'}</span>
                                  </span>
                                )}
                                <span className="text-[10px] text-[#647369] dark:text-[#9BB2A6] font-bold">
                                  {combo.category}
                                </span>
                              </div>
                              <div className="font-black text-xs sm:text-sm text-[#1B2420] dark:text-[#FAF8F2] mt-0.5 truncate">
                                {combo.name}
                              </div>
                              <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6] line-clamp-2 mt-0.5">
                                {combo.description}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-[#E8E2D2] dark:border-[#244B3F] text-xs">
                            <div className="flex flex-col">
                              <div className="font-mono font-black text-[#176B50] dark:text-[#C6E56B]">
                                ₹{combo.price} <span className="text-[10px] font-sans font-normal text-[#647369] dark:text-[#9BB2A6]">/ box (Min {combo.min_units || 30})</span>
                              </div>
                              <div className="text-[9.5px] font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1 mt-0.5">
                                <Lock className="w-2.5 h-2.5" />
                                <span>Cost: ₹{costVal} • Profit: ₹{profitVal}/box ({marginPct}%)</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleToggleCombo(combo.id)}
                                className={`text-[9.5px] font-black uppercase px-2 py-0.5 rounded cursor-pointer ${
                                  combo.is_available
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                }`}
                              >
                                {combo.is_available ? 'Available' : 'Paused'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleEditCombo(combo)}
                                className="p-1 text-[#176B50] dark:text-[#C6E56B] hover:text-[#123B32] cursor-pointer"
                                title="Edit Combo"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteCombo(combo.id)}
                                className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer"
                                title="Delete Combo"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
            )}

            {/* Menu Items & Stock Level Table */}
            {(stockSection === 'ALL' || stockSection === 'MENU') && (
            <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-black text-[#1B2420] dark:text-[#FAF8F2]">
                    Live Menu & Stock Inventory ({items.length} items)
                  </h3>
                  <p className="text-xs text-[#647369] dark:text-[#9BB2A6]">
                    Adjust item prices, restock arrival batches, and toggle Sold Out status
                  </p>
                </div>

                <button
                  onClick={() => {
                    setEditingItem(null);
                    setItemFormData({
                      name: '',
                      price: '',
                      category: 'Snacks',
                      is_veg: null, // by default neither veg nor non-veg
                      image_url: '',
                      stock_quantity: 50,
                      is_freshly_prepared: false,
                      is_available: true,
                      is_bulk_available: false,
                      bulk_price: '',
                      bulk_min_units: 30,
                      cost_price: '',
                    });
                    setIsItemFormOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#123B32] hover:bg-[#176B50] text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add New Menu Item</span>
                </button>
              </div>

              {/* Items Inventory Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-2xl bg-[#F1EDE2] dark:bg-[#18382F] border border-[#E8E2D2] dark:border-[#244B3F] space-y-2 hover-lift"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        {item.image_url ? (
                          <img
                            src={item.image_url}
                            alt={item.name}
                            className="w-10 h-10 rounded-xl object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-xl bg-[#176B50]/20 dark:bg-[#244B3F] flex items-center justify-center shrink-0 text-xs font-black text-[#176B50] dark:text-[#C6E56B]">
                            ☕
                          </div>
                        )}
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-black text-[#1B2420] dark:text-[#FAF8F2] truncate max-w-[140px]">
                              {item.name}
                            </span>
                            {item.is_veg === true ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-500/40 text-[9px] font-black text-emerald-700 dark:text-emerald-300">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                                <span>Veg</span>
                              </span>
                            ) : item.is_veg === false ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-md bg-rose-50 dark:bg-rose-950/60 border border-rose-500/40 text-[9px] font-black text-rose-700 dark:text-rose-300">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-600"></span>
                                <span>Non-Veg</span>
                              </span>
                            ) : null}
                            {item.is_bulk_available && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-md bg-amber-50 dark:bg-amber-950/60 border border-amber-500/40 text-[9px] font-black text-amber-700 dark:text-amber-300">
                                <Package className="w-2.5 h-2.5" />
                                <span>Bulk: ₹{item.bulk_price || item.price}</span>
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-[#176B50] dark:text-[#C6E56B] font-bold">
                            ₹{item.price} • {item.category}
                          </span>
                        </div>
                      </div>

                      <button
                        onClick={() => handleToggleStock(item)}
                        className={`text-[9.5px] font-black uppercase px-2 py-0.5 rounded cursor-pointer ${
                          item.is_available
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                        }`}
                      >
                        {item.is_available ? 'In Stock' : 'Sold Out'}
                      </button>
                    </div>

                    {/* Stock Quick Add Bar & Edit Actions */}
                    <div className="flex items-center justify-between text-xs pt-1 border-t border-[#E8E2D2] dark:border-[#244B3F]">
                      <span className="font-bold text-[#1B2420] dark:text-[#FAF8F2]/90">
                        Units: <span className="font-mono text-[#176B50] dark:text-[#C6E56B] font-black">{item.stock_quantity ?? 50}</span>
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleRestock(item, 10)}
                          className="px-2 py-0.5 rounded-md bg-[#176B50]/10 dark:bg-[#176B50]/30 text-[#176B50] dark:text-[#C6E56B] font-bold text-[10px] hover:bg-[#176B50]/20 cursor-pointer"
                        >
                          +10
                        </button>
                        <button
                          onClick={() => handleRestock(item, 25)}
                          className="px-2 py-0.5 rounded-md bg-[#176B50]/10 dark:bg-[#176B50]/30 text-[#176B50] dark:text-[#C6E56B] font-bold text-[10px] hover:bg-[#176B50]/20 cursor-pointer"
                        >
                          +25
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItem(item);
                            setItemFormData({
                              name: item.name,
                              price: item.price,
                              category: item.category || 'Snacks',
                              is_veg: item.is_veg !== undefined ? Boolean(item.is_veg) : null,
                              image_url: item.image_url || '',
                              stock_quantity: item.stock_quantity ?? 50,
                              is_freshly_prepared: Boolean(item.is_freshly_prepared),
                              is_available: Boolean(item.is_available),
                              is_bulk_available: Boolean(item.is_bulk_available),
                              bulk_price: item.bulk_price ? String(item.bulk_price) : String(item.price),
                              bulk_min_units: item.bulk_min_units || 30,
                              cost_price: item.cost_price !== undefined ? String(item.cost_price) : '',
                            });
                            setIsItemFormOpen(true);
                          }}
                          className="p-1 text-[#176B50] dark:text-[#C6E56B] hover:opacity-80 cursor-pointer"
                          title="Edit Item & Veg/Non-Veg status"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteItem(item.id)}
                          className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer"
                          title="Delete Item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            )}
          </div>
        )}

        {/* ================= TAB 4: MANAGE CUSTOMERS ================= */}
        {activeTab === 'CUSTOMERS' && (
          <div className="space-y-5">
            {/* Customer Search & Filter */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-xs">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-purple-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search student patrons by name, phone, or department..."
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 rounded-xl bg-[#F1EDE2] dark:bg-[#18382F] border border-[#E8E2D2] dark:border-[#244B3F] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-500 text-[#1B2420] dark:text-[#FAF8F2]"
                />
              </div>

              <div className="text-xs font-bold text-[#176B50] dark:text-[#C6E56B]">
                {customersList.length} Active Campus Customers Found
              </div>
            </div>

            {/* Customers Directory Table */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {customersList.map((customer) => (
                <div
                  key={customer.email || customer.name}
                  className="p-4 rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-xs space-y-3 hover-lift"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-[#176B50]/10 dark:bg-[#176B50]/30 text-[#176B50] dark:text-[#C6E56B] font-black text-sm flex items-center justify-center shrink-0 shadow-xs">
                      {customer.name.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs font-black text-[#1B2420] dark:text-[#FAF8F2] truncate">
                        {customer.name}
                      </h4>
                      <p className="text-[10px] text-[#176B50] dark:text-[#C6E56B] font-semibold truncate">
                        {customer.userType}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs text-[#1B2420] dark:text-[#FAF8F2]/90 border-t border-[#E8E2D2] dark:border-[#244B3F] pt-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#647369] dark:text-[#9BB2A6] shrink-0">Phone:</span>
                      <span className={`font-mono font-bold truncate ${customer.phone && customer.phone !== '—' ? 'text-[#1B2420] dark:text-[#FAF8F2]' : 'text-[#647369] dark:text-[#9BB2A6] italic font-sans'}`}>
                        {formatCustomerPhone(customer.phone)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#647369] dark:text-[#9BB2A6] shrink-0">Email:</span>
                      <span className="font-medium text-[#1B2420] dark:text-[#FAF8F2] truncate" title={customer.email}>
                        {customer.email}
                      </span>
                    </div>
                    {customer.studentClass && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#647369] dark:text-[#9BB2A6] shrink-0">Class / Dept:</span>
                        <span className="font-semibold text-[#176B50] dark:text-[#C6E56B] truncate">
                          {customer.studentClass}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#647369] dark:text-[#9BB2A6] shrink-0">Total Orders:</span>
                      <span className="font-bold tabular-nums">{customer.ordersCount} pickups</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#647369] dark:text-[#9BB2A6] shrink-0">Lifetime Spent:</span>
                      <span className="font-mono font-black text-emerald-600 dark:text-emerald-400 tabular-nums">₹{Math.round(customer.totalSpent)}</span>
                    </div>
                  </div>

                  <button
                    onClick={() => setSelectedCustomer(customer)}
                    className="w-full py-2 rounded-xl bg-[#F1EDE2] dark:bg-[#18382F] hover:bg-[#176B50]/10 text-[#176B50] dark:text-[#C6E56B] font-bold text-xs transition-colors cursor-pointer"
                  >
                    View Order History ({customer.orders.length})
                  </button>
                </div>
              ))}
            </div>

            {/* Customer Order History Modal */}
            {selectedCustomer && (
              <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-white dark:bg-[#122B24] rounded-3xl max-w-lg w-full p-5 space-y-4 border border-[#E8E2D2] dark:border-[#244B3F] shadow-xl">
                  <div className="flex items-center justify-between border-b border-[#E8E2D2] dark:border-[#244B3F] pb-3">
                    <div>
                      <h3 className="text-sm font-black text-[#1B2420] dark:text-[#FAF8F2]">
                        {selectedCustomer.name} • Order History
                      </h3>
                      <p className="text-[10px] text-[#176B50] dark:text-[#C6E56B] break-words">
                        {selectedCustomer.userType} • {formatCustomerPhone(selectedCustomer.phone)} • {selectedCustomer.email}
                      </p>
                    </div>
                    <button
                      onClick={() => setSelectedCustomer(null)}
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {(selectedCustomer?.orders || []).map((o) => {
                      const rawTs = o.created_at || (!isNaN(Number(o.id)) ? Number(o.id) : Date.now());
                      const orderDateTime = new Date(rawTs).toLocaleString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      });
                      return (
                        <div
                          key={o.id}
                          className="p-3 rounded-2xl bg-[#F1EDE2] dark:bg-[#18382F] border border-[#E8E2D2] dark:border-[#244B3F] text-xs space-y-1.5 text-[#1B2420] dark:text-[#FAF8F2]"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <span>Order #{o.id} ({o.status})</span>
                              <span className="text-[10px] font-mono font-black px-1.5 py-0.5 rounded bg-[#176B50]/15 dark:bg-[#176B50]/35 text-[#176B50] dark:text-[#C6E56B]">
                                OTP: {o.otp || '----'}
                              </span>
                            </div>
                            <span className="font-mono text-[#176B50] dark:text-[#C6E56B] shrink-0">
                              ₹{Number(o.total_amount || 0).toFixed(2)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-semibold text-[#647369] dark:text-[#9BB2A6]">
                            <span>📅 {orderDateTime}</span>
                            <span className="uppercase">{o.payment_method || 'UPI'}</span>
                          </div>
                          <p className="text-[10.5px] text-[#176B50]/90 dark:text-[#9BB2A6]">
                            {o.items?.map((i) => `${i.quantity || 1}x ${i.item?.name || i.name || 'Item'}`).join(', ')}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 5: DEDICATED CAFE PROFILE ================= */}
        {activeTab === 'PROFILE' && (
          <div className="max-w-3xl mx-auto space-y-5">
            {/* Cafe Identity Header Card */}
            <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-14 h-14 rounded-2xl bg-linear-to-br from-[#047857] to-[#10B981] text-white font-black text-xl flex items-center justify-center shrink-0 shadow-md">
                    {cafeName?.charAt(0) || 'C'}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-black text-[#1B2420] dark:text-[#FAF8F2] truncate">
                        {cafeName}
                      </h2>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          liveTimingStatus.isOpen
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {liveTimingStatus.isOpen ? 'Open Now' : 'Closed'}
                      </span>
                    </div>
                    <p className="text-xs text-[#647369] dark:text-[#9BB2A6] font-medium truncate">
                      Owner: {user?.name || 'Cafe Owner'} {user?.email ? `• ${user.email}` : ''}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E8E2D2]/70 dark:border-[#244B3F]/70 text-xs">
                <div className="p-3 rounded-2xl bg-[#F2F7F5] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F]">
                  <span className="text-[10px] font-black uppercase text-[#647369] dark:text-[#9BB2A6] block">College</span>
                  <span className="font-bold text-[#1B2420] dark:text-[#FAF8F2] break-words">{cafeCollege || 'Not configured'}</span>
                </div>
                <div className="p-3 rounded-2xl bg-[#F2F7F5] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F]">
                  <span className="text-[10px] font-black uppercase text-[#647369] dark:text-[#9BB2A6] block">Campus Location</span>
                  <span className="font-bold text-[#1B2420] dark:text-[#FAF8F2] break-words">{cafeCampusAddress || 'Not configured'}</span>
                </div>
                <div className="p-3 rounded-2xl bg-[#F2F7F5] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F]">
                  <span className="text-[10px] font-black uppercase text-[#647369] dark:text-[#9BB2A6] block">Savings / Bank UPI</span>
                  <span className="font-mono font-bold text-[#047857] dark:text-[#C6E56B] break-all">{cafeUpiId || 'Not configured'}</span>
                </div>
              </div>
            </div>

            {/* Cafe Name Editor */}
            <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-xs space-y-3">
              <h3 className="text-sm sm:text-base font-black text-[#1B2420] dark:text-[#FAF8F2]">
                Edit Cafe Display Name
              </h3>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <input
                  type="text"
                  value={cafeNameInput}
                  onChange={(e) => setCafeNameInput(formatInitCapInput(e.target.value))}
                  placeholder="Enter cafe display name"
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-[#FAF8F2] dark:bg-[#18382F] text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2]"
                />
                <button
                  type="button"
                  onClick={handleSaveCafeName}
                  className="px-4 py-2.5 rounded-xl bg-linear-to-r from-[#047857] to-[#10B981] text-white text-xs font-black shadow-xs cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Name</span>
                </button>
              </div>
            </div>

            {/* Location & GPS Geofence Form */}
            <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-xs space-y-4">
              <h3 className="text-sm sm:text-base font-black text-[#1B2420] dark:text-[#FAF8F2]">
                Campus Location &amp; GPS Geofence
              </h3>
              {locationFeedback && (
                <div
                  className={`p-3 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
                    locationFeedback.type === 'error'
                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 text-rose-800 dark:text-rose-300'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 text-emerald-800 dark:text-emerald-300'
                  }`}
                >
                  <span>{locationFeedback.text}</span>
                </div>
              )}
              <form onSubmit={handleSaveCafeLocation} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2] mb-1">
                    College / Educational Institution
                  </label>
                  <input
                    type="text"
                    value={cafeCollege}
                    onChange={(e) => setCafeCollege(e.target.value)}
                    placeholder="e.g. St. Agnes College, Mangalore"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-[#FAF8F2] dark:bg-[#18382F] text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2] mb-1">
                    Specific In-College Location *
                  </label>
                  <input
                    type="text"
                    required
                    value={cafeCampusAddress}
                    onChange={(e) => setCafeCampusAddress(e.target.value)}
                    placeholder="e.g. Centenary Block, Ground Floor"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#18382F] text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2]"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleFetchCoordsFromAddress}
                    disabled={isFetchingCoords}
                    className="px-3 py-1.5 rounded-xl bg-[#ECFDF5] dark:bg-[#18382F] border border-emerald-200 dark:border-[#244B3F] text-xs font-bold text-[#065F46] dark:text-[#C6E56B] cursor-pointer"
                  >
                    {isFetchingCoords ? 'Fetching...' : 'Fetch GPS from Location'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDetectCurrentGps}
                    disabled={isDetectingGps}
                    className="px-3 py-1.5 rounded-xl bg-[#ECFDF5] dark:bg-[#18382F] border border-emerald-200 dark:border-[#244B3F] text-xs font-bold text-[#065F46] dark:text-[#C6E56B] cursor-pointer"
                  >
                    {isDetectingGps ? 'Detecting...' : 'Detect Device GPS'}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    step="any"
                    value={cafeLatitude}
                    onChange={(e) => setCafeLatitude(e.target.value)}
                    placeholder="Latitude"
                    className="w-full px-3 py-2 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#18382F] text-xs font-mono font-bold"
                  />
                  <input
                    type="number"
                    step="any"
                    value={cafeLongitude}
                    onChange={(e) => setCafeLongitude(e.target.value)}
                    placeholder="Longitude"
                    className="w-full px-3 py-2 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#18382F] text-xs font-mono font-bold"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-linear-to-r from-[#047857] to-[#10B981] text-white text-xs font-black shadow-xs cursor-pointer flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Location &amp; GPS</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Savings / Bank UPI ID Editor */}
            <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-xs space-y-3">
              <h3 className="text-sm sm:text-base font-black text-[#1B2420] dark:text-[#FAF8F2]">
                Savings / Bank Account UPI ID
              </h3>
              {upiSaveFeedback && (
                <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                  {upiSaveFeedback}
                </div>
              )}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <input
                  type="text"
                  value={cafeUpiId}
                  onChange={(e) => setCafeUpiId(e.target.value)}
                  placeholder="e.g. yourname@oksbi or 9876543210@ybl"
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-[#FAF8F2] dark:bg-[#18382F] text-xs font-mono font-bold text-[#1B2420] dark:text-[#FAF8F2]"
                />
                <button
                  type="button"
                  onClick={handleSaveUpiSettings}
                  className="px-4 py-2.5 rounded-xl bg-linear-to-r from-[#047857] to-[#10B981] text-white text-xs font-black shadow-xs cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save UPI ID</span>
                </button>
              </div>
            </div>

            {/* Store Operating Hours & Ordering Window (Inside Cafe Profile) */}
            <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Clock className="w-5 h-5 text-[#176B50] dark:text-[#C6E56B]" />
                    <h3 className="text-sm sm:text-base font-black text-[#1B2420] dark:text-[#FAF8F2]">
                      Store Operating Hours &amp; Ordering Window
                    </h3>
                  </div>
                  <p className="text-xs text-[#647369] dark:text-[#9BB2A6] mt-0.5">
                    Managed operating hours and live counter override. Orders can only be placed within these timings.
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black self-start sm:self-auto ${
                    liveTimingStatus.isOpen
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  <span>{liveTimingStatus.detailText}</span>
                </span>
              </div>

              {timingSaveFeedback && (
                <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{timingSaveFeedback}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-2xl bg-[#F2F7F5] dark:bg-[#18382F] border border-[#E8E2D2] dark:border-[#244B3F]">
                <div>
                  <label className="block text-[11px] font-black text-slate-700 dark:text-[#FAF8F2] mb-1">
                    Opening Time (24h)
                  </label>
                  <input
                    type="time"
                    value={timingConfig.openTime}
                    onChange={(e) =>
                      setTimingConfig((prev) => ({ ...prev, openTime: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#122B24] text-xs font-bold text-slate-800 dark:text-[#FAF8F2]"
                  />
                  <span className="text-[10px] text-[#176B50] dark:text-[#C6E56B] mt-0.5 block">
                    Display: {liveTimingStatus.openTime12}
                  </span>
                </div>

                <div>
                  <label className="block text-[11px] font-black text-slate-700 dark:text-[#FAF8F2] mb-1">
                    Closing Time (24h)
                  </label>
                  <input
                    type="time"
                    value={timingConfig.closeTime}
                    onChange={(e) =>
                      setTimingConfig((prev) => ({ ...prev, closeTime: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#122B24] text-xs font-bold text-slate-800 dark:text-[#FAF8F2]"
                  />
                  <span className="text-[10px] text-[#176B50] dark:text-[#C6E56B] mt-0.5 block">
                    Display: {liveTimingStatus.closeTime12}
                  </span>
                </div>

                <div className="flex flex-col justify-center">
                  <label className="text-[11px] font-black text-slate-700 dark:text-[#FAF8F2] mb-1">
                    Breakfast Service
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer mt-1">
                    <input
                      type="checkbox"
                      checked={Boolean(timingConfig.providesBreakfast)}
                      onChange={(e) =>
                        setTimingConfig((prev) => ({
                          ...prev,
                          providesBreakfast: e.target.checked,
                          openTime: e.target.checked ? '08:00' : prev.openTime,
                        }))
                      }
                      className="w-4 h-4 rounded text-[#176B50]"
                    />
                    <span className="text-xs font-bold text-slate-700 dark:text-[#FAF8F2]">
                      Serve Breakfast (8 AM)
                    </span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setTimingConfig((prev) => ({ ...prev, manualStatus: null }))}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    !timingConfig.manualStatus
                      ? 'bg-linear-to-r from-[#047857] to-[#10B981] text-white border-emerald-600 shadow-xs'
                      : 'bg-white dark:bg-[#18382F] border-slate-200 dark:border-[#244B3F] text-slate-700 dark:text-[#FAF8F2]'
                  }`}
                >
                  Auto (Clock-Based)
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    const todayYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
                    setTimingConfig((prev) => ({
                      ...prev,
                      manualStatus: 'FORCE_OPEN',
                      manualUpdatedDate: todayYmd,
                    }));
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    timingConfig.manualStatus === 'FORCE_OPEN'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-white dark:bg-[#18382F] border-slate-200 dark:border-[#244B3F] text-slate-700 dark:text-[#FAF8F2]'
                  }`}
                >
                  Force Open (Today)
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setTimingConfig((prev) => ({ ...prev, manualStatus: 'FORCE_CLOSED' }))
                  }
                  className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    timingConfig.manualStatus === 'FORCE_CLOSED'
                      ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                      : 'bg-white dark:bg-[#18382F] border-slate-200 dark:border-[#244B3F] text-slate-700 dark:text-[#FAF8F2]'
                  }`}
                >
                  Force Closed
                </button>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveTimingSettings}
                  className="px-4 py-2 rounded-xl bg-linear-to-r from-[#047857] to-[#10B981] text-white font-black text-xs shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Operating Hours</span>
                </button>
              </div>
            </div>

            {/* Outlet Deletion (tucked inside Cafe Profile) */}
            <div className="p-5 rounded-3xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-rose-700 dark:text-rose-400">
                  Decommission Outlet
                </h3>
                <p className="text-[11px] text-rose-800/80 dark:text-rose-300/80 font-medium mt-0.5">
                  Submit a formal outlet deletion request to Campus Admin.
                </p>
              </div>
              {deletionStatus === 'PENDING' ? (
                <span className="px-3 py-1.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 text-xs font-black shrink-0">
                  Deletion Pending Admin Review
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsDeleteCafeModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black shrink-0 cursor-pointer"
                >
                  Request Cafe Deletion
                </button>
              )}
            </div>
          </div>
        )}

        {/* ================= TAB 6: BULK ORDER REFUNDS (Enabled only when cancelled bulk refunds exist) ================= */}
        {activeTab === 'REFUNDS' && refundOrders.length > 0 && (
          <div className="space-y-4">
            <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-[#1B2420] dark:text-[#FAF8F2] flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  <span>Cancelled Bulk Order Refunds</span>
                </h2>
                <p className="text-xs text-[#647369] dark:text-[#9BB2A6] mt-0.5">
                  Customers who cancelled eligible bulk orders submit their UPI ID here. Click Pay Refund to transfer the 30% advance back.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-black bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                {pendingRefundCount} Pending Payout
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {refundOrders.map((o) => {
                const refAmount = Number(o.refund_amount ?? Number(o.total_amount || 0) * 0.3);
                const isPaid = o.refund_status === 'PAID';
                const hasCustomerUpi = Boolean(o.refund_upi_id && o.refund_upi_id.trim());

                return (
                  <div
                    key={o.id}
                    className="p-4 rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-xs space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-black text-[#1B2420] dark:text-[#FAF8F2]">
                          Bulk Order #{o.id}
                        </span>
                        <p className="text-[11px] font-semibold text-[#647369] dark:text-[#9BB2A6]">
                          Customer: <strong className="text-[#1B2420] dark:text-[#FAF8F2]">{o.user?.name || 'Campus User'}</strong>
                          {o.user?.phone ? ` • ${o.user.phone}` : ''}
                        </p>
                        {o.bulk_event_date && (
                          <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6]">
                            Event Date: {o.bulk_event_date}
                          </p>
                        )}
                      </div>

                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                          isPaid
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                            : hasCustomerUpi
                            ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {isPaid ? 'REFUNDED' : hasCustomerUpi ? 'READY TO PAY' : 'AWAITING UPI ID'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="p-2.5 rounded-xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F]">
                        <span className="text-[10px] font-bold text-[#647369] dark:text-[#9BB2A6] block">Refund Amount</span>
                        <span className="font-mono font-black text-sm text-rose-600 dark:text-rose-400 tabular-nums">
                          ₹{refAmount.toFixed(2)}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F]">
                        <span className="text-[10px] font-bold text-[#647369] dark:text-[#9BB2A6] block">Customer UPI ID</span>
                        <span className="font-mono font-bold text-xs text-[#176B50] dark:text-[#C6E56B] truncate block">
                          {hasCustomerUpi ? o.refund_upi_id : 'Not submitted yet'}
                        </span>
                      </div>
                    </div>

                    {isPaid ? (
                      <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
                        <span>✅ Refund Completed</span>
                        {o.refund_txn_id && <span className="font-mono text-[10px]">Ref: {o.refund_txn_id}</span>}
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!hasCustomerUpi || isPayingRefund}
                        onClick={() => handleOneClickPayRefund(o)}
                        className={`w-full py-2.5 px-4 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all ${
                          hasCustomerUpi
                            ? 'premium-btn-primary cta-sheen cursor-pointer disabled:opacity-60'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        <RotateCcw className={`w-3.5 h-3.5 ${isPayingRefund && payingRefundId === o.id ? 'animate-spin' : ''}`} />
                        <span>
                          {isPayingRefund && payingRefundId === o.id
                            ? `Paying Refund ₹${refAmount.toFixed(2)}...`
                            : hasCustomerUpi
                            ? `Pay Refund ₹${refAmount.toFixed(2)} to Customer`
                            : 'Waiting for Customer to Enter UPI ID'}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= TAB 7: ORDER HISTORY & INVOICES ================= */}
        {activeTab === 'HISTORY' && (
          <OrderHistorySearchSection
            orders={orders}
            role="OWNER"
            title={`${cafeName} — Order & Invoice History`}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Dock (All 4 Owner Sections Visible Simultaneously) */}
      <nav
        aria-label="Owner Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white/95 dark:bg-[#122B24]/95 backdrop-blur-md border-t border-[#E8E2D2] dark:border-[#244B3F] px-2 py-1.5 flex items-center justify-around gap-1 pb-safe min-h-[60px] shadow-lg"
      >
        <button
          type="button"
          onClick={() => handleTabSwitch('ACTIVITIES')}
          className={`flex-1 py-1.5 px-1 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center gap-0.5 min-h-[44px] relative cursor-pointer transition-all ${
            activeTab === 'ACTIVITIES'
              ? 'bg-linear-to-r from-[#047857] to-[#10B981] text-white shadow-xs'
              : 'text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#ECFDF5] dark:hover:bg-[#18382F]'
          }`}
        >
          <div className="relative">
            <Utensils className="w-4 h-4" />
            {preparingOrders.length > 0 && (
              <span className="absolute -top-1 -right-2 w-3.5 h-3.5 rounded-full bg-amber-400 text-[#123B32] text-[9px] font-black flex items-center justify-center">
                {preparingOrders.length}
              </span>
            )}
          </div>
          <span>Kitchen</span>
        </button>

        <button
          type="button"
          onClick={() => handleTabSwitch('REVENUE')}
          className={`flex-1 py-1.5 px-1 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer transition-all ${
            activeTab === 'REVENUE'
              ? 'bg-linear-to-r from-[#047857] to-[#10B981] text-white shadow-xs'
              : 'text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#ECFDF5] dark:hover:bg-[#18382F]'
          }`}
        >
          <IndianRupee className="w-4 h-4" />
          <span>Revenue</span>
        </button>

        <button
          type="button"
          onClick={() => handleTabSwitch('CAFE_STOCK')}
          className={`flex-1 py-1.5 px-1 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer transition-all ${
            activeTab === 'CAFE_STOCK'
              ? 'bg-linear-to-r from-[#047857] to-[#10B981] text-white shadow-xs'
              : 'text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#ECFDF5] dark:hover:bg-[#18382F]'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Stock</span>
        </button>

        <button
          type="button"
          onClick={() => handleTabSwitch('CUSTOMERS')}
          className={`flex-1 py-1.5 px-1 rounded-xl text-[10.5px] font-bold flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer transition-all ${
            activeTab === 'CUSTOMERS'
              ? 'bg-linear-to-r from-[#047857] to-[#10B981] text-white shadow-xs'
              : 'text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#ECFDF5] dark:hover:bg-[#18382F]'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Customers</span>
        </button>

        <button
          type="button"
          onClick={() => handleTabSwitch('PROFILE')}
          className={`flex-1 py-1.5 px-1 rounded-xl text-[10.5px] font-bold flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer transition-all ${
            activeTab === 'PROFILE'
              ? 'bg-linear-to-r from-[#047857] to-[#10B981] text-white shadow-xs'
              : 'text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#ECFDF5] dark:hover:bg-[#18382F]'
          }`}
        >
          <Store className="w-4 h-4" />
          <span>Profile</span>
        </button>

        <button
          type="button"
          onClick={() => handleTabSwitch('HISTORY')}
          className={`flex-1 py-1.5 px-1 rounded-xl text-[10.5px] font-bold flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer transition-all ${
            activeTab === 'HISTORY'
              ? 'bg-linear-to-r from-[#047857] to-[#10B981] text-white shadow-xs'
              : 'text-[#1B2420] dark:text-[#FAF8F2] hover:bg-[#ECFDF5] dark:hover:bg-[#18382F]'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>History</span>
        </button>

        {refundOrders.length > 0 && (
          <button
            type="button"
            onClick={() => handleTabSwitch('REFUNDS')}
            className={`flex-1 py-1.5 px-1 rounded-xl text-[10.5px] font-bold flex flex-col items-center justify-center gap-0.5 min-h-[44px] relative cursor-pointer transition-all ${
              activeTab === 'REFUNDS'
                ? 'bg-linear-to-r from-[#047857] to-[#10B981] text-white shadow-xs'
                : 'text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30'
            }`}
          >
            <div className="relative">
              <RotateCcw className="w-4 h-4" />
              {pendingRefundCount > 0 && (
                <span className="absolute -top-1 -right-2 w-3.5 h-3.5 rounded-full bg-rose-600 text-white text-[9px] font-black flex items-center justify-center">
                  {pendingRefundCount}
                </span>
              )}
            </div>
            <span>Refunds</span>
          </button>
        )}
      </nav>

      {/* OTP Verification Modal */}
      <OtpNumpadModal
        isOpen={isOtpModalOpen}
        initialOtp={modalInitialOtp}
        onClose={() => {
          setIsOtpModalOpen(false);
          setModalInitialOtp('');
        }}
        onOrderCompleted={() => fetchOrders(true)}
      />

      {/* Item Form Modal (Add / Edit) */}
      {isItemFormOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#122B24] rounded-3xl max-w-md w-full p-6 space-y-4 border border-[#E8E2D2] dark:border-[#244B3F] shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E8E2D2] dark:border-[#244B3F] pb-3">
              <h3 className="text-sm font-black text-[#1B2420] dark:text-[#FAF8F2]">
                {editingItem ? `Edit '${editingItem.name}'` : 'Add New Cafe Menu Item'}
              </h3>
              <button
                onClick={() => setIsItemFormOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {itemFeedback && (
              <div className={`p-2.5 rounded-xl text-xs font-bold ${itemFeedback.type === 'error' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'}`}>
                {itemFeedback.text}
              </div>
            )}

            <form onSubmit={handleSaveItem} className="space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-[#1B2420] dark:text-[#FAF8F2]">Item Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Masala Dosa, Cold Coffee, Egg Frankie"
                  value={itemFormData.name}
                  onChange={(e) => setItemFormData({ ...itemFormData, name: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#18382F]"
                />
              </div>

              {/* Mandatory Veg / Non-Veg Selector (2 Buttons with Green and Red round dots, mutually exclusive) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-black text-[#1B2420] dark:text-[#FAF8F2]">
                    Food Classification *
                  </label>
                  <span className="text-[10px] font-black uppercase text-rose-600 dark:text-rose-400">
                    Mandatory
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {/* Veg Option */}
                  <button
                    type="button"
                    onClick={() => setItemFormData({ ...itemFormData, is_veg: true })}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      itemFormData.is_veg === true
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-800 dark:text-emerald-200 ring-2 ring-emerald-500/40 shadow-xs'
                        : 'bg-white dark:bg-[#18382F] border-[#E8E2D2] dark:border-[#244B3F] text-[#647369] dark:text-[#9BB2A6] hover:border-emerald-300'
                    }`}
                  >
                    <span className="w-3.5 h-3.5 rounded-full bg-emerald-600 flex items-center justify-center shrink-0 shadow-2xs">
                      <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
                    </span>
                    <span className="font-black text-emerald-800 dark:text-emerald-300">Veg</span>
                  </button>

                  {/* Non-Veg Option */}
                  <button
                    type="button"
                    onClick={() => setItemFormData({ ...itemFormData, is_veg: false })}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      itemFormData.is_veg === false
                        ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-800 dark:text-rose-200 ring-2 ring-rose-500/40 shadow-xs'
                        : 'bg-white dark:bg-[#18382F] border-[#E8E2D2] dark:border-[#244B3F] text-[#647369] dark:text-[#9BB2A6] hover:border-rose-300'
                    }`}
                  >
                    <span className="w-3.5 h-3.5 rounded-full bg-rose-600 flex items-center justify-center shrink-0 shadow-2xs">
                      <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
                    </span>
                    <span className="font-black text-rose-800 dark:text-rose-300">Non-Veg</span>
                  </button>
                </div>

                {itemFormData.is_veg === null && (
                  <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-1 font-semibold flex items-center gap-1">
                    <span>⚠️ Default is unselected. You must click either Veg or Non-Veg before saving.</span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#1B2420] dark:text-[#FAF8F2]">Price (₹) *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="40"
                    value={itemFormData.price}
                    onChange={(e) => setItemFormData({ ...itemFormData, price: e.target.value })}
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#18382F]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#1B2420] dark:text-[#FAF8F2]">Category</label>
                  <select
                    value={itemFormData.category}
                    onChange={(e) => setItemFormData({ ...itemFormData, category: e.target.value })}
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#122B24] text-[#1B2420] dark:text-[#FAF8F2] font-bold text-xs"
                  >
                    <option value="Snacks">Snacks</option>
                    <option value="Beverages">Beverages</option>
                    <option value="Meals">Meals</option>
                    <option value="Desserts">Desserts</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-[#1B2420] dark:text-[#FAF8F2]">Stock Quantity</label>
                <input
                  type="number"
                  min="0"
                  value={itemFormData.stock_quantity}
                  onChange={(e) => setItemFormData({ ...itemFormData, stock_quantity: Number(e.target.value) })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#18382F]"
                />
              </div>

              {/* Bulk Catering Availability & Confidential Margin */}
              <div className="p-3 rounded-2xl bg-[#F1EDE2]/60 dark:bg-[#18382F]/60 border border-[#E8E2D2] dark:border-[#244B3F] space-y-2">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-xs text-[#1B2420] dark:text-[#FAF8F2]">
                  <input
                    type="checkbox"
                    checked={itemFormData.is_bulk_available}
                    onChange={(e) => setItemFormData({ ...itemFormData, is_bulk_available: e.target.checked })}
                    className="w-4 h-4 rounded text-[#176B50] focus:ring-[#176B50]"
                  />
                  <span>Available for Bulk Catering Orders (Min 30 units)</span>
                </label>

                {itemFormData.is_bulk_available && (
                  <div className="grid grid-cols-2 gap-2.5 pt-1 pl-6 animate-fade-in">
                    <div>
                      <label className="font-bold text-[11px] text-[#1B2420] dark:text-[#FAF8F2] block">
                        Selling Price (₹)
                      </label>
                      <input
                        type="number"
                        min="1"
                        placeholder={itemFormData.price || '40'}
                        value={itemFormData.bulk_price || ''}
                        onChange={(e) => setItemFormData({ ...itemFormData, bulk_price: e.target.value })}
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#122B24] font-mono text-xs font-bold"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-[11px] text-[#1B2420] dark:text-[#FAF8F2] flex items-center gap-1">
                        <span>Unit Price (₹)</span>
                      </label>
                      <input
                        type="number"
                        min="1"
                        placeholder="e.g. 25"
                        value={itemFormData.cost_price || ''}
                        onChange={(e) => setItemFormData({ ...itemFormData, cost_price: e.target.value })}
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#122B24] font-mono text-xs font-bold"
                      />
                    </div>

                    {itemFormData.bulk_price && itemFormData.cost_price && (
                      <div className="col-span-2 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center justify-between pt-1">
                        <span>Unit Margin:</span>
                        <span>
                          ₹{Math.max(0, Number(itemFormData.bulk_price) - Number(itemFormData.cost_price))}/unit
                          {' '}({Math.round(((Number(itemFormData.bulk_price) - Number(itemFormData.cost_price)) / Number(itemFormData.bulk_price)) * 100)}%)
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="font-bold text-[#1B2420] dark:text-[#FAF8F2]">Image URL (Optional)</label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={itemFormData.image_url}
                  onChange={(e) => setItemFormData({ ...itemFormData, image_url: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#18382F]"
                />
              </div>

              <button
                type="submit"
                disabled={isItemSaving}
                className="w-full py-2.5 rounded-xl bg-[#123B32] hover:bg-[#176B50] text-white font-bold transition-all shadow-xs cursor-pointer active:scale-98"
              >
                {isItemSaving ? 'Saving...' : editingItem ? 'Save Item Changes' : 'Add to Cafe Menu'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Combo Form Modal (Add / Edit) */}
      {isComboFormOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#122B24] rounded-3xl max-w-md w-full p-6 space-y-4 border border-[#E8E2D2] dark:border-[#244B3F] shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E8E2D2] dark:border-[#244B3F] pb-3">
              <h3 className="text-sm font-black text-[#1B2420] dark:text-[#FAF8F2] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500 fill-amber-500" />
                <span>{editingCombo ? 'Edit Event Catering Combo' : 'Create New Event Catering Combo'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsComboFormOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {comboFeedback && (
              <div
                className={`p-2.5 rounded-xl text-xs font-bold ${
                  comboFeedback.type === 'error'
                    ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                    : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                }`}
              >
                {comboFeedback.text}
              </div>
            )}

            <form onSubmit={handleSaveCombo} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-[#1B2420] dark:text-[#FAF8F2] block mb-1">Combo Package Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Department Seminar High-Tea Box"
                  value={comboFormData.name}
                  onChange={(e) => setComboFormData((p) => ({ ...p, name: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#18382F] font-bold text-xs"
                />
              </div>

              {/* Mandatory Food Classification: Veg / Non-Veg Toggle with round icons */}
              <div>
                <label className="font-bold text-[#1B2420] dark:text-[#FAF8F2] block mb-1">
                  Food Classification <span className="text-rose-500">*</span>
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setComboFormData((p) => ({ ...p, is_veg: true }))}
                    className={`flex-1 py-2 px-3 rounded-xl border flex items-center justify-center gap-2 font-bold text-xs transition-all cursor-pointer ${
                      comboFormData.is_veg === true
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 ring-2 ring-emerald-500/30'
                        : 'border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#18382F] text-[#647369] dark:text-[#9BB2A6] opacity-70 hover:opacity-100'
                    }`}
                  >
                    <span className="w-3 h-3 rounded-full bg-emerald-500 shrink-0" />
                    <span>Veg</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setComboFormData((p) => ({ ...p, is_veg: false }))}
                    className={`flex-1 py-2 px-3 rounded-xl border flex items-center justify-center gap-2 font-bold text-xs transition-all cursor-pointer ${
                      comboFormData.is_veg === false
                        ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 ring-2 ring-rose-500/30'
                        : 'border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#18382F] text-[#647369] dark:text-[#9BB2A6] opacity-70 hover:opacity-100'
                    }`}
                  >
                    <span className="w-3 h-3 rounded-full bg-rose-500 shrink-0" />
                    <span>Non-Veg</span>
                  </button>
                </div>
                {comboFormData.is_veg === null && (
                  <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-1 font-medium">
                    * Required: Please select either Veg or Non-Veg.
                  </p>
                )}
              </div>

              {/* One-by-One Menu Item Selector for Custom Combo */}
              <div className="p-3 rounded-2xl bg-[#FAF8F2] dark:bg-[#0D211B] border border-[#E8E2D2] dark:border-[#244B3F] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-[#1B2420] dark:text-[#FAF8F2]">
                    Select Existing Menu Items One by One
                  </span>
                  {comboSelectedItems.length > 0 && (
                    <span className="text-[10px] font-bold text-[#176B50] dark:text-[#C6E56B]">
                      {comboSelectedItems.reduce((s, i) => s + i.qty, 0)} selected
                    </span>
                  )}
                </div>

                {items.length === 0 ? (
                  <p className="text-[10.5px] text-[#647369] dark:text-[#9BB2A6]">
                    No existing menu items found yet. Add menu items first or enter items manually below.
                  </p>
                ) : (
                  <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                    {items.map((menuItem) => {
                      const picked = comboSelectedItems.find((p) => String(p.id) === String(menuItem.id));
                      return (
                        <div
                          key={menuItem.id}
                          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border text-xs ${
                            picked
                              ? 'bg-[#176B50]/10 border-[#176B50]/40 dark:bg-[#176B50]/25'
                              : 'bg-white dark:bg-[#122B24] border-[#E8E2D2] dark:border-[#244B3F]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-[#1B2420] dark:text-[#FAF8F2] truncate">{menuItem.name}</div>
                            <div className="text-[10px] text-[#647369] dark:text-[#9BB2A6] font-mono">
                              Selling ₹{menuItem.bulk_price || menuItem.price}
                            </div>
                          </div>
                          {picked ? (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleToggleComboItem(menuItem, -1)}
                                className="w-6 h-6 rounded-lg bg-white dark:bg-[#18382F] border border-[#E8E2D2] dark:border-[#244B3F] font-black cursor-pointer"
                              >
                                -
                              </button>
                              <span className="font-mono font-black text-xs w-4 text-center">{picked.qty}</span>
                              <button
                                type="button"
                                onClick={() => handleToggleComboItem(menuItem, 1)}
                                className="w-6 h-6 rounded-lg bg-[#176B50] text-white font-black cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleToggleComboItem(menuItem, 1)}
                              className="px-2.5 py-1 rounded-lg bg-[#176B50]/10 hover:bg-[#176B50] text-[#176B50] dark:text-[#C6E56B] hover:text-white text-[10.5px] font-bold transition-colors cursor-pointer shrink-0"
                            >
                              + Add
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {comboSelectedItems.length > 0 && (
                  <button
                    type="button"
                    onClick={handleConfirmComboItems}
                    className="w-full py-2 rounded-xl bg-[#176B50] hover:bg-[#123B32] text-white text-xs font-black transition-colors cursor-pointer"
                  >
                    {comboItemsConfirmed
                      ? '✓ Items & Summed Prices Confirmed'
                      : `Confirm ${comboSelectedItems.length} Selected Item(s) & Sum Prices`}
                  </button>
                )}
              </div>

              <div>
                <label className="font-bold text-[#1B2420] dark:text-[#FAF8F2] block mb-1">
                  Included Food Items & Description
                </label>
                <textarea
                  required
                  rows={2}
                  placeholder="Select items above and click Confirm, or type included items"
                  value={comboFormData.description}
                  onChange={(e) => setComboFormData((p) => ({ ...p, description: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#18382F] font-medium text-xs"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="font-bold text-[#1B2420] dark:text-[#FAF8F2] block mb-1">Selling Price (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    placeholder="e.g. 65"
                    value={comboFormData.price}
                    onChange={(e) => setComboFormData((p) => ({ ...p, price: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#18382F] font-bold text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="font-bold text-[#1B2420] dark:text-[#FAF8F2] block mb-1 flex items-center gap-1">
                    <span>Unit Price (₹)</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    placeholder="e.g. 35"
                    value={comboFormData.cost_price}
                    onChange={(e) => setComboFormData((p) => ({ ...p, cost_price: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#18382F] font-bold text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="font-bold text-[#1B2420] dark:text-[#FAF8F2] block mb-1">Category</label>
                  <select
                    value={comboFormData.category}
                    onChange={(e) => setComboFormData((p) => ({ ...p, category: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#122B24] text-[#1B2420] dark:text-[#FAF8F2] font-bold text-xs"
                  >
                    <option value="High Tea">High Tea</option>
                    <option value="Lunch & Meals">Lunch & Meals</option>
                    <option value="South Indian Breakfast">Breakfast</option>
                    <option value="Fast Food">Fast Food</option>
                    <option value="Event Package">Event Package</option>
                  </select>
                </div>
              </div>

              {/* Owner Margin Preview */}
              {comboFormData.price && (
                <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500/30 space-y-1">
                  <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
                    <span>Net Margin Per Box:</span>
                    <span className="font-mono font-black text-xs">
                      ₹{Math.max(0, Number(comboFormData.price) - (Number(comboFormData.cost_price) || Math.round(Number(comboFormData.price) * 0.65)))}
                      {' '}({Number(comboFormData.price) > 0 ? Math.round(((Number(comboFormData.price) - (Number(comboFormData.cost_price) || Math.round(Number(comboFormData.price) * 0.65))) / Number(comboFormData.price)) * 100) : 0}% margin)
                    </span>
                  </div>
                  <div className="text-[10px] text-emerald-700 dark:text-emerald-400 flex items-center justify-between">
                    <span>At 30 Units Min Order:</span>
                    <span className="font-bold font-mono">
                      ₹{30 * Math.max(0, Number(comboFormData.price) - (Number(comboFormData.cost_price) || Math.round(Number(comboFormData.price) * 0.65)))} Net Profit
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label className="font-bold text-[#1B2420] dark:text-[#FAF8F2] block mb-1">Combo Photo Image URL</label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={comboFormData.image_url}
                  onChange={(e) => setComboFormData((p) => ({ ...p, image_url: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#E8E2D2] dark:border-[#244B3F] bg-white dark:bg-[#18382F] text-xs font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsComboFormOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-[#18382F] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#123B32] hover:bg-[#176B50] text-[#FAF8F2] text-xs font-bold shadow-xs cursor-pointer"
                >
                  {editingCombo ? 'Save Changes' : 'Create Combo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invoice / Bill Modal for Cafe Owner (includes 4-digit OTP) */}
      {selectedBillOrder && (
        <InvoiceModal
          isOpen={Boolean(selectedBillOrder)}
          onClose={() => setSelectedBillOrder(null)}
          order={selectedBillOrder}
        />
      )}

      {/* Request Cafe Deletion Confirmation Modal (Proceed & Cancel) */}
      {isDeleteCafeModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl relative space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto shadow-xs">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1.5">
              <h3 className="text-lg font-black text-[#1B2420] dark:text-[#FAF8F2] tracking-tight">
                Confirm Cafe Deletion Request
              </h3>
              <p className="text-xs text-[#647369] dark:text-[#9BB2A6] font-medium leading-relaxed">
                Are you sure you want to request deletion of <strong className="text-[#1B2420] dark:text-white">"{cafeName}"</strong>?
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-[11px] text-rose-800 dark:text-rose-300 leading-tight space-y-1.5">
              <div className="font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-rose-600 shrink-0" />
                <span>Formal Decommissioning Process</span>
              </div>
              <p>
                1. A formal request is sent to <strong>Campus Admin</strong> for review.
              </p>
              <p>
                2. Once Admin accepts, this cafe will be permanently removed from student view and menus.
              </p>
              <p>
                3. Historical transaction records, revenue statistics, and completed orders will remain preserved in the college database for audit and accounting.
              </p>
            </div>

            {/* Proceed & Cancel Options with distinct colors */}
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsDeleteCafeModalOpen(false)}
                disabled={isSubmittingDeletion}
                className="py-2.5 px-4 rounded-xl font-bold text-xs bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-all cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleRequestCafeDeletion}
                disabled={isSubmittingDeletion}
                className="py-2.5 px-4 rounded-xl font-black text-xs bg-rose-600 hover:bg-rose-700 active:scale-95 text-white transition-all shadow-md shadow-rose-600/25 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isSubmittingDeletion ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <span>Proceed</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <PwaDiagnosticsModal
        isOpen={showPwaDiagModal}
        onClose={() => setShowPwaDiagModal(false)}
      />

      <LogoutModal
        isOpen={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
        onConfirm={confirmLogout}
      />
    </div>
  );
}
