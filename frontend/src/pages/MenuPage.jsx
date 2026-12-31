import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  ShoppingBag,
  Utensils,
  RefreshCw,
  Sparkles,
  Store,
  MapPin,
  Clock,
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  CheckCircle2,
  Leaf,
  KeyRound,
  BookOpen,
  X,
  SlidersHorizontal,
  MapPinOff,
  Lock
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { itemsApi } from '../api/items';
import { ordersApi } from '../api/orders';
import { subscribeToCafes, subscribeToItems, subscribeToOrders } from '../services/cafeSyncService';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import ItemCard from '../components/ItemCard';
import CartDrawer from '../components/CartDrawer';
import RestaurantConflictModal from '../components/RestaurantConflictModal';
import { getCafeTimingStatus, MIN_ORDER_AMOUNT } from '../utils/cafeTiming';
import { useCampusGeofence } from '../utils/campusValidation';

const isExternalMapUrl = (value) => {
  const str = String(value || '').trim();
  return /^https?:\/\//i.test(str) || /maps\.app\.goo\.gl|google\.com\/maps|goo\.gl\/maps/i.test(str);
};

const extractPlaceFromGoogleMapsUrl = (url) => {
  const str = String(url || '').trim();
  if (!str) return '';
  try {
    const placeMatch = str.match(/\/maps\/place\/([^/@?]+)/i);
    if (placeMatch?.[1]) {
      return decodeURIComponent(placeMatch[1].replace(/\+/g, ' ')).trim();
    }
    const queryMatch = str.match(/[?&](?:q|query)=([^&]+)/i);
    if (queryMatch?.[1]) {
      const decoded = decodeURIComponent(queryMatch[1].replace(/\+/g, ' ')).trim();
      if (!/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(decoded)) {
        return decoded;
      }
    }
  } catch {}
  return '';
};

const getCleanCampusLocation = (cafe, resolvedPlaces = {}) => {
  const candidates = [cafe?.campus_address, cafe?.location];
  for (const raw of candidates) {
    const val = String(raw || '').trim();
    if (!val || isExternalMapUrl(val)) continue;
    return val;
  }

  for (const raw of candidates) {
    if (isExternalMapUrl(raw)) {
      const extracted = extractPlaceFromGoogleMapsUrl(raw);
      if (extracted) {
        return /^inside\b/i.test(extracted) ? extracted : `Inside ${extracted}`;
      }
    }
  }

  const cafeKey = String(cafe?.name || '').trim().toLowerCase();
  const resolved = cafeKey ? resolvedPlaces[cafeKey] : '';
  if (resolved) {
    return /^inside\b/i.test(resolved) ? resolved : `Inside ${resolved}`;
  }

  const collegeName = String(cafe?.college || '').trim();
  if (collegeName && !isExternalMapUrl(collegeName)) {
    return /^inside\b/i.test(collegeName) ? collegeName : `Inside ${collegeName}`;
  }

  return 'Inside Campus';
};

function getCampusGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function isWithinFirstMonth(createdAt) {
  if (!createdAt) return false;
  const ts = new Date(createdAt).getTime();
  if (isNaN(ts)) return false;
  return Date.now() - ts <= THIRTY_DAYS_MS;
}

export default function MenuPage() {
  const { user } = useAuth();
  const { totalItemsCount, cartSubtotal, setIsCartOpen, syncCartWithStock } = useCart();
  const geofence = useCampusGeofence();
  const isOutsideZone = !geofence.isInside || geofence.locationEnabled === false;
  const [showLocationPromptModal, setShowLocationPromptModal] = useState(false);

  // Data states
  const [cafes, setCafes] = useState([]);
  const [allItems, setAllItems] = useState([]);
  const [_isLoading, setIsLoading] = useState(true);
  const [menuError, setMenuError] = useState(null);

  // Active Orders for Persistent HomeScreen OTP Card (Point 12)
  const [userActiveOrders, setUserActiveOrders] = useState([]);
  // Silent order counts per cafe (used only to rank popular cafes first without exposing labels)
  const [cafeOrderCounts, setCafeOrderCounts] = useState({});
  // Place names reverse-geocoded from cafe coordinates / Google Maps links
  const [resolvedPlaces, setResolvedPlaces] = useState({});

  // View state: 'HOME' (Swiggy/Zomato style discovery) or 'RESTAURANT' (Selected cafe's dedicated menu)
  const [viewMode, setViewMode] = useState('HOME');
  const [selectedCafe, setSelectedCafe] = useState(null);
  const [greeting] = useState(getCampusGreeting);

  // Point 7 & Update 10: Veg / Non-Veg / All Dietary Filter (Default: ALL = all items without categorization)
  const [dietaryFilter, setDietaryFilter] = useState('ALL'); // 'ALL' | 'VEG' | 'NON_VEG'
  const isVegOnly = dietaryFilter === 'VEG';

  // Point 10: In-Cafe Filters (All, Veg Only, Non-Veg Only, Price: Low to High, Price: High to Low)
  const [cafeFilter, setCafeFilter] = useState('ALL'); // 'ALL' | 'VEG' | 'NON_VEG' | 'PRICE_ASC' | 'PRICE_DESC'

  // Point 9: Zomato-style Floating Menu Shortcut
  const [isFloatingMenuOpen, setIsFloatingMenuOpen] = useState(false);
  const [timingTick, setTimingTick] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setTimingTick((t) => t + 1), 30000);
    return () => clearInterval(timer);
  }, []);

  const selectedCafeTiming = useMemo(() => {
    if (!selectedCafe) return null;
    return getCafeTimingStatus(selectedCafe);
  }, [selectedCafe, timingTick]);

  // Resolve place name (e.g. "St. Agnes College, Mangaluru") from cafe coordinates when address is a Google Maps link
  useEffect(() => {
    if (!Array.isArray(cafes) || cafes.length === 0) return;
    let cancelled = false;

    const resolvePlaces = async () => {
      const nextResolved = {};
      for (const cafe of cafes) {
        const cafeKey = String(cafe?.name || '').trim().toLowerCase();
        if (!cafeKey) continue;

        const hasTextAddress = [cafe?.campus_address, cafe?.location].some(
          (v) => v && String(v).trim() && !isExternalMapUrl(v)
        );
        if (hasTextAddress) continue;

        const hasUrlPlace = [cafe?.campus_address, cafe?.location].some(
          (v) => isExternalMapUrl(v) && Boolean(extractPlaceFromGoogleMapsUrl(v))
        );
        if (hasUrlPlace) continue;

        const lat = Number(cafe?.latitude);
        const lon = Number(cafe?.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

        const cacheKey = `campus_cafe_place_${cafeKey}_${lat.toFixed(5)}_${lon.toFixed(5)}`;
        try {
          const cached = localStorage.getItem(cacheKey);
          if (cached) {
            nextResolved[cafeKey] = cached;
            continue;
          }
        } catch {}

        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=18&addressdetails=1`
          );
          if (!res.ok) continue;
          const data = await res.json();
          const addr = data?.address || {};
          const placeName =
            addr.college ||
            addr.university ||
            addr.amenity ||
            addr.school ||
            data?.name ||
            '';
          const city = addr.city || addr.town || addr.village || addr.state_district || '';
          const formatted = [placeName, city].filter(Boolean).join(', ');
          if (formatted) {
            nextResolved[cafeKey] = formatted;
            try {
              localStorage.setItem(cacheKey, formatted);
            } catch {}
          }
        } catch {}
      }

      if (!cancelled && Object.keys(nextResolved).length > 0) {
        setResolvedPlaces((prev) => ({ ...prev, ...nextResolved }));
      }
    };

    resolvePlaces();
    return () => {
      cancelled = true;
    };
  }, [cafes]);

  // Handle hardware / browser back gesture when viewing a specific cafe to return smoothly to All Cafes (Mainscreen)
  useEffect(() => {
    if (viewMode === 'RESTAURANT') {
      if (window.history.state?.view !== 'RESTAURANT') {
        window.history.pushState(
          { ...(window.history.state || {}), view: 'RESTAURANT' },
          '',
          window.location.href
        );
      }
      const handlePopState = () => {
        setViewMode('HOME');
        setSelectedCafe(null);
        setSearchQuery('');
        setCafeFilter('ALL');
        setIsFloatingMenuOpen(false);
      };
      window.addEventListener('popstate', handlePopState);
      return () => window.removeEventListener('popstate', handlePopState);
    }
  }, [viewMode]);

  // Location Access Permission Check:
  // Once allowed by user, it is stored in localStorage ('campus_location_granted') and NEVER requested again
  // until and unless the user manually turns off location in Settings.
  useEffect(() => {
    if (geofence.locationEnabled === false) {
      setShowLocationPromptModal(false);
      return;
    }
    const alreadyGranted = localStorage.getItem('campus_location_granted') === 'true';
    if (!alreadyGranted && !geofence.coords && !geofence.isSimulated) {
      setShowLocationPromptModal(true);
    }
  }, [geofence.coords, geofence.locationEnabled, geofence.isSimulated]);

  const handleGrantLocation = () => {
    localStorage.setItem('campus_location_granted', 'true');
    localStorage.setItem('campus_location_enabled', 'true');
    setShowLocationPromptModal(false);
    geofence.refreshLocation();
  };

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  // Categories: 'ALL_CAFES' | 'ALL_ITEMS' | 'Snacks' | 'Beverages' | 'Meals' | 'Desserts'
  const [selectedCategory, setSelectedCategory] = useState('ALL_CAFES');
  const searchInputRef = useRef(null);

  // Global PC/Mac shortcut listener: '/' or Ctrl+K / Cmd+K to focus search
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        if (searchInputRef.current) {
          searchInputRef.current.focus();
          searchInputRef.current.select();
        }
        return;
      }

      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName)) {
        e.preventDefault();
        if (searchInputRef.current) {
          searchInputRef.current.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Dynamic Categories: 'All' plus only categories that actually have items in the selected cafe
  const restaurantCategories = useMemo(() => {
    if (!selectedCafe) return ['All'];
    const cafeNameLower = (selectedCafe.name || '').trim().toLowerCase();
    const cafeItems = allItems.filter(
      (item) =>
        Array.isArray(item.cafes) &&
        item.cafes.some((c) => (c || '').trim().toLowerCase() === cafeNameLower)
    );
    const presentCats = new Set(
      cafeItems.map((it) => (it.category || '').trim()).filter(Boolean)
    );
    const orderedStandard = ['Snacks', 'Beverages', 'Meals', 'Desserts'].filter((std) =>
      Array.from(presentCats).some((p) => p.toLowerCase() === std.toLowerCase())
    );
    const extraCats = Array.from(presentCats).filter(
      (p) => !['snacks', 'beverages', 'meals', 'desserts'].includes(p.toLowerCase())
    );
    return ['All', ...orderedStandard, ...extraCats];
  }, [selectedCafe, allItems]);

  const FOOD_CATEGORIES = [
    {
      name: 'ALL_CAFES',
      label: 'All Cafes',
      tagline: 'All Food Courts',
      image: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=300&q=80',
      alt: 'All St. Agnes Campus Cafes & Kiosks',
    },
    {
      name: 'ALL_ITEMS',
      label: 'All Items',
      tagline: 'Live Stock Sync',
      image: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=300&q=80',
      alt: 'All Menu Items Across Cafes',
    },
    {
      name: 'Snacks',
      label: 'Snacks',
      tagline: 'Crispy & Quick',
      image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=300&q=80',
      alt: 'Hot Samosas & Savory Snacks',
    },
    {
      name: 'Beverages',
      label: 'Beverages',
      tagline: 'Chilled & Brews',
      image: 'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?auto=format&fit=crop&w=300&q=80',
      alt: 'Iced Coffee & Refreshing Drinks',
    },
    {
      name: 'Meals',
      label: 'Meals',
      tagline: 'Thalis & Bowls',
      image: 'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?auto=format&fit=crop&w=300&q=80',
      alt: 'Authentic Meals & Thali Platters',
    },
    {
      name: 'Desserts',
      label: 'Desserts',
      tagline: 'Sweet Treats',
      image: 'https://images.unsplash.com/photo-1587314168485-3236d6710814?auto=format&fit=crop&w=300&q=80',
      alt: 'Cakes, Pastries & Desserts',
    },
  ];

  // In-flight request lock to prevent overlapping or rapid refetches
  const isLoadingDataRef = useRef(false);

  // Fetch all restaurants and items
  const loadData = async (silent = false) => {
    if (isLoadingDataRef.current) return;
    isLoadingDataRef.current = true;
    if (!silent) setIsLoading(true);
    setMenuError(null);
    try {
      const [cafesData, itemsData] = await Promise.all([
        itemsApi.getCafes(),
        itemsApi.getItems(false),
      ]);
      const freshCafes = Array.isArray(cafesData) ? cafesData : [];
      const freshItems = Array.isArray(itemsData) ? itemsData : [];

      setCafes((prev) => {
        if (prev.length === freshCafes.length && JSON.stringify(prev) === JSON.stringify(freshCafes)) {
          return prev;
        }
        return freshCafes;
      });

      setAllItems((prev) => {
        if (
          prev.length === freshItems.length &&
          prev.every((item, idx) => {
            const fresh = freshItems[idx];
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
        return freshItems;
      });

      if (syncCartWithStock) {
        syncCartWithStock(freshItems);
      }
    } catch (err) {
      console.error('Failed to load menu data:', err);
      if (!silent) setMenuError('Unable to load cafe menu. Please refresh.');
    } finally {
      isLoadingDataRef.current = false;
      if (!silent) setIsLoading(false);
    }
  };

  // Poll Active Orders for prominent HomeScreen OTP Highlight Card (Point 12)
  const pollActiveOrders = async () => {
    if (!user || user.role === 'ADMIN' || user.role === 'OWNER') {
      setUserActiveOrders([]);
      return;
    }
    try {
      const orders = await ordersApi.getMyOrders(user);
      if (Array.isArray(orders)) {
        // STRICT USER ISOLATION FILTER:
        // Guarantee only orders placed by the current authenticated user are ever shown on homescreen
        const active = orders.filter((o) => {
          const isStatusActive = o.status === 'PREPARING' || o.status === 'READY_FOR_PICKUP';
          if (!isStatusActive) return false;

          const matchId = user.id && o.user_id && String(o.user_id) === String(user.id);
          const matchUid = user.uid && o.user_id && String(o.user_id) === String(user.uid);
          const matchOrderUid = user.uid && o.user?.uid && String(o.user.uid) === String(user.uid);
          const matchOrderId = user.id && o.user?.id && String(o.user.id) === String(user.id);
          const matchEmail = user.email && o.user?.email && user.email.trim().toLowerCase() === o.user.email.trim().toLowerCase();
          const matchUsername = user.username && o.user?.username && user.username.trim().toLowerCase() === o.user.username.trim().toLowerCase();

          return Boolean(matchId || matchUid || matchOrderUid || matchOrderId || matchEmail || matchUsername);
        });
        setUserActiveOrders(active);
      }
    } catch {
      // quiet fallback
    }
  };

  useEffect(() => {
    // Real-time Cloud Firestore sync for campus cafes and menu items
    const unsubCafes = subscribeToCafes((liveCafes) => {
      if (Array.isArray(liveCafes)) {
        setCafes(liveCafes);
      }
    });
    const unsubItems = subscribeToItems((liveItems) => {
      if (Array.isArray(liveItems)) {
        const available = liveItems.filter(
          (i) => i.is_available !== false && (i.stock_quantity === undefined || Number(i.stock_quantity) > 0)
        );
        setAllItems(available);
        if (syncCartWithStock) {
          syncCartWithStock(available);
        }
      }
    });
    const unsubOrders = subscribeToOrders((liveOrders) => {
      if (Array.isArray(liveOrders)) {
        const counts = {};
        liveOrders.forEach((o) => {
          if (o && o.status !== 'CANCELLED' && o.cafe) {
            const key = o.cafe.trim().toLowerCase();
            counts[key] = (counts[key] || 0) + 1;
          }
        });
        setCafeOrderCounts(counts);
      }
      if (!user || user.role === 'ADMIN' || user.role === 'OWNER' || !Array.isArray(liveOrders)) {
        setUserActiveOrders([]);
        return;
      }
      const active = liveOrders.filter((o) => {
        const isStatusActive = o.status === 'PREPARING' || o.status === 'READY_FOR_PICKUP';
        if (!isStatusActive) return false;
        const matchId = user.id && o.user_id && String(o.user_id) === String(user.id);
        const matchUid = user.uid && o.user_id && String(o.user_id) === String(user.uid);
        const matchOrderUid = user.uid && o.user?.uid && String(o.user.uid) === String(user.uid);
        const matchOrderId = user.id && o.user?.id && String(o.user.id) === String(user.id);
        const matchEmail = user.email && o.user?.email && user.email.trim().toLowerCase() === o.user.email.trim().toLowerCase();
        const matchUsername = user.username && o.user?.username && user.username.trim().toLowerCase() === o.user.username.trim().toLowerCase();
        return Boolean(matchId || matchUid || matchOrderUid || matchOrderId || matchEmail || matchUsername);
      });
      setUserActiveOrders(active);
    });

    loadData(false);
    pollActiveOrders();

    // Automatic silent background refresh every 10 seconds
    const pollInterval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadData(true);
      pollActiveOrders();
    }, 10000);

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        loadData(true);
        pollActiveOrders();
      }
    };

    let syncTimeout = null;
    const handleSync = (e) => {
      const changedKey = e?.detail?.key || e?.key;
      if (changedKey !== 'campus_cafe_offline_items') return;
      if (syncTimeout) clearTimeout(syncTimeout);
      syncTimeout = setTimeout(() => {
        loadData(true);
        pollActiveOrders();
      }, 400);
    };

    window.addEventListener('storage', handleSync);
    window.addEventListener('campus_cafe_storage_sync', handleSync);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(pollInterval);
      if (syncTimeout) clearTimeout(syncTimeout);
      if (typeof unsubCafes === 'function') unsubCafes();
      if (typeof unsubItems === 'function') unsubItems();
      if (typeof unsubOrders === 'function') unsubOrders();
      window.removeEventListener('storage', handleSync);
      window.removeEventListener('campus_cafe_storage_sync', handleSync);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [user?.id, user?.uid, user?.email]);

  // Sync selectedCafe when cafes refresh
  useEffect(() => {
    if (selectedCafe) {
      const freshSelected = cafes.find(
        (c) => c?.id === selectedCafe?.id || (c?.name && selectedCafe?.name && c.name.toLowerCase() === selectedCafe.name.toLowerCase())
      );
      if (freshSelected && JSON.stringify(freshSelected) !== JSON.stringify(selectedCafe)) {
        setSelectedCafe(freshSelected);
      }
    }
  }, [cafes]);

  // Filter restaurants matching search query and dietary filter
  const filteredCafes = useMemo(() => {
    let result = cafes;

    // Dietary Filter: 'VEG' (veg items only) | 'NON_VEG' (non-veg items only) | 'ALL' (no filter)
    if (dietaryFilter === 'VEG') {
      result = result.filter((c) => {
        const cafeItems = allItems.filter(
          (item) => Array.isArray(item.cafes) && item.cafes.some((name) => name.toLowerCase() === (c.name || '').toLowerCase())
        );
        return cafeItems.some((item) => item.is_veg === true);
      });
    } else if (dietaryFilter === 'NON_VEG') {
      result = result.filter((c) => {
        const cafeItems = allItems.filter(
          (item) => Array.isArray(item.cafes) && item.cafes.some((name) => name.toLowerCase() === (c.name || '').toLowerCase())
        );
        return cafeItems.some((item) => item.is_veg === false);
      });
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (c) =>
          (c?.name && c.name.toLowerCase().includes(q)) ||
          getCleanCampusLocation(c, resolvedPlaces).toLowerCase().includes(q)
      );
    }

    // Silently rank cafes by order/purchase volume (most-ordered cafes first, zero labels shown)
    return [...result].sort((a, b) => {
      const countA = cafeOrderCounts[(a?.name || '').trim().toLowerCase()] || 0;
      const countB = cafeOrderCounts[(b?.name || '').trim().toLowerCase()] || 0;
      return countB - countA;
    });
  }, [cafes, searchQuery, dietaryFilter, allItems, cafeOrderCounts, resolvedPlaces]);

  // Items for the dedicated restaurant menu with In-Cafe Filters (Point 10)
  const restaurantItems = useMemo(() => {
    if (!selectedCafe) return [];
    const cafeName = selectedCafe.name;

    let items = allItems.filter((item) => {
      // Must belong strictly to this restaurant
      const belongs =
        Array.isArray(item.cafes) &&
        item.cafes.some((c) => (c || '').trim().toLowerCase() === (cafeName || '').trim().toLowerCase());
      if (!belongs) return false;

      // Category filter
      if (selectedCategory !== 'All' && selectedCategory !== 'ALL_ITEMS' && selectedCategory !== 'ALL_CAFES') {
        if (item.category?.toLowerCase() !== selectedCategory.toLowerCase()) {
          return false;
        }
      }

      // Global dietary filter (ALL / VEG / NON_VEG)
      if (dietaryFilter === 'VEG' && !item.is_veg) {
        return false;
      }
      if (dietaryFilter === 'NON_VEG' && item.is_veg) {
        return false;
      }

      // Point 10: In-Cafe Veg / Non-Veg filter
      if (cafeFilter === 'VEG' && !item.is_veg) {
        return false;
      }
      if (cafeFilter === 'NON_VEG' && item.is_veg) {
        return false;
      }

      // Search query within restaurant
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = item.name?.toLowerCase().includes(q);
        const matchesCat = item.category?.toLowerCase().includes(q);
        return matchesName || matchesCat;
      }

      return true;
    });

    // Point 10: Price Sorting
    if (cafeFilter === 'PRICE_ASC') {
      items = [...items].sort((a, b) => Number(a.price) - Number(b.price));
    } else if (cafeFilter === 'PRICE_DESC') {
      items = [...items].sort((a, b) => Number(b.price) - Number(a.price));
    }

    return items;
  }, [selectedCafe, allItems, selectedCategory, searchQuery, dietaryFilter, cafeFilter]);

  // Global Items list for "All Items" circular category thumbnail & search (Point 8)
  const allAvailableItems = useMemo(() => {
    let items = allItems;
    if (dietaryFilter === 'VEG') {
      items = items.filter((it) => it.is_veg === true);
    } else if (dietaryFilter === 'NON_VEG') {
      items = items.filter((it) => it.is_veg === false);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      items = items.filter(
        (it) =>
          (it?.name && it.name.toLowerCase().includes(q)) ||
          (it?.category && it.category.toLowerCase().includes(q)) ||
          (Array.isArray(it?.cafes) && it.cafes.some((c) => typeof c === 'string' && c.toLowerCase().includes(q)))
      );
    }
    return items;
  }, [allItems, dietaryFilter, searchQuery]);

  // Global search matching items across all restaurants for category discovery
  const globalCategoryItems = useMemo(() => {
    if (selectedCategory === 'ALL_CAFES' && !searchQuery.trim()) return [];
    if (selectedCategory === 'ALL_ITEMS') return allAvailableItems;

    return allItems.filter((item) => {
      if (dietaryFilter === 'VEG' && !item.is_veg) return false;
      if (dietaryFilter === 'NON_VEG' && item.is_veg) return false;
      const matchesCat =
        selectedCategory === 'All' ||
        selectedCategory === 'ALL_ITEMS' ||
        item.category?.toLowerCase() === selectedCategory.toLowerCase();
      const matchesSearch =
        !searchQuery.trim() ||
        item.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.category?.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCat && matchesSearch;
    });
  }, [allItems, selectedCategory, searchQuery, dietaryFilter, allAvailableItems]);

  // Open restaurant menu
  const handleOpenRestaurant = (cafe) => {
    setSelectedCafe(cafe);
    setViewMode('RESTAURANT');
    setSelectedCategory('All');
    setCafeFilter('ALL');
    setSearchQuery('');
    localStorage.setItem('campus_cafe_selected_cafe', cafe.name);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Back to Swiggy/Zomato restaurant discovery
  const handleBackToDiscovery = () => {
    if (window.history.state?.view === 'RESTAURANT') {
      window.history.back();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setViewMode('HOME');
    setSelectedCafe(null);
    setSearchQuery('');
    setCafeFilter('ALL');
    setIsFloatingMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div
      data-theme="user"
      className="surface-canvas premium-canvas min-h-screen min-h-dvh w-full max-w-full overflow-x-clip text-[#1C1917] dark:text-[#FAF8F5] pb-36 md:pb-24 transition-colors relative"
    >
      {/* Background Ambience */}
      <div className="absolute inset-0 campus-vector-bg pointer-events-none z-0"></div>

      {/* Main Content */}
      <div className="relative z-10">
        {/* ============================================================ */}
        {/* 1. DISCOVERY VIEW (SWIGGY/ZOMATO HOMEPAGE)                    */}
        {/* ============================================================ */}
        {viewMode === 'HOME' && (
          <div>
            {/* Top Hero Banner - Sleek, High-Density Food Tech Header */}
            <div className="forest-hero-gradient text-white px-4 pt-4 pb-5 sm:py-6 sm:px-6 border-b border-[#244B3F]/30 shadow-md">
              <div className="max-w-6xl mx-auto space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                  <div>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/12 backdrop-blur-md text-[#C6E56B] border border-white/20 text-[11px] font-black mb-1.5">
                      <Sparkles className="w-3 h-3 text-[#C6E56B]" />
                      <span>{greeting}, {user?.name || 'Scholar'}!</span>
                    </div>
                    <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-white leading-tight">
                      Hungry on Campus? Skip the Line.
                    </h1>
                    <p className="text-[11.5px] sm:text-xs text-[#FAF8F2]/90 font-medium max-w-xl leading-relaxed mt-0.5">
                      Explore top campus food courts, kiosks, and cafes. Pre-order freshly prepared food and pick up with your 4-digit OTP.
                    </p>
                  </div>

                  {/* Top Controls: Live Sync & Veg Toggle (Point 7) */}
                  <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                    {/* POINT 7 & UPDATE 10: ALL / VEG / NON-VEG SELECTOR */}
                    <div className="inline-flex items-center p-1 rounded-[12px] bg-white/12 backdrop-blur-md border border-white/20 text-[11px] font-semibold shadow-xs gap-0.5">
                      <button
                        type="button"
                        onClick={() => setDietaryFilter('ALL')}
                        className={`px-3 py-1 rounded-[9px] transition-all duration-150 cursor-pointer ${dietaryFilter === 'ALL'
                        ? 'btn-primary-brand shadow-xs'
                        : 'text-white/80 hover:text-white hover:bg-white/10'
                        }`}
                      title="Show all food items without categorization"
                      >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => setDietaryFilter('VEG')}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-[9px] transition-all duration-150 cursor-pointer ${dietaryFilter === 'VEG'
                        ? 'bg-[#047857] text-white shadow-xs'
                        : 'text-white/80 hover:text-white hover:bg-white/10'
                        }`}
                      title="Show only Vegetarian items"
                    >
                      <span className="w-2 h-2 rounded-full bg-[#10B981] inline-block shadow-xs" />
                      <span>Veg</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDietaryFilter('NON_VEG')}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-[9px] transition-all duration-150 cursor-pointer ${dietaryFilter === 'NON_VEG'
                        ? 'bg-[#BE123C] text-white shadow-xs'
                        : 'text-white/80 hover:text-white hover:bg-white/10'
                        }`}
                      title="Show only Non-Vegetarian items"
                    >
                      <span className="w-2 h-2 rounded-full bg-[#FB7185] inline-block shadow-xs" />
                      <span>Non-Veg</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Search Bar - Sleek & Native Proportions */}
              <div className="relative max-w-xl mt-2.5">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#C6E56B]" />
                <input
                  ref={searchInputRef}
                  id="campus-cafe-search-input"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      if (searchQuery) setSearchQuery('');
                      e.target.blur();
                    } else if (e.key === 'Enter') {
                      e.target.blur();
                    }
                  }}
                  placeholder="Search for restaurants, samosas, chai, burgers..."
                  className="w-full pl-10 pr-14 py-2.5 rounded-xl bg-white/15 backdrop-blur-md text-white placeholder-white/70 text-xs sm:text-sm border border-white/25 focus:outline-none focus:bg-white/25 focus:border-[#C6E56B] transition-all shadow-inner"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      searchInputRef.current?.focus();
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-[#C6E56B] hover:text-white font-bold cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

            {menuError && (
              <div className="max-w-6xl mx-auto px-4 sm:px-6 mt-4">
                <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-between">
                  <span>{menuError}</span>
                  <button type="button" onClick={() => loadData(false)} className="underline font-bold cursor-pointer">
                    Retry
                  </button>
                </div>
              </div>
            )}

            {/* ============================================================ */}
        {/* POINT 12: PROMINENT ACTIVE OTP CARD ON HOMESCREEN            */}
        {/* Displayed separately without covering any navbar/buttons     */}
        {/* Persists until cafe owner marks order as COMPLETED           */}
        {/* ============================================================ */}
        {userActiveOrders.length > 0 && (
          <div className="max-w-6xl mx-auto px-4 sm:px-8 pt-4 sm:pt-5">
            <div className="space-y-2.5">
              {userActiveOrders.map((activeOrder) => (
                <div
                  key={activeOrder.id}
                  className="p-3 sm:p-4 rounded-2xl bg-gradient-to-r from-[#123B32] via-[#176B50] to-[#0D2E24] text-white border border-[#C6E56B] shadow-lg shadow-[#123B32]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all animate-scale"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#C6E56B] text-[#123B32] flex items-center justify-center shrink-0 shadow-xs">
                      <KeyRound className="w-5 h-5 stroke-[2.5]" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-[#C6E56B] text-[#123B32]">
                          {activeOrder.status === 'READY_FOR_PICKUP' ? '⚡ Ready For Pickup' : '⏳ Preparing in Kitchen'}
                        </span>
                        <span className="text-xs text-[#C6E56B] font-bold truncate">
                          Order #{activeOrder.id} • {activeOrder.cafe || 'Campus Outlet'}
                        </span>
                      </div>
                      <p className="text-xs text-white/90 font-medium mt-0.5 truncate">
                        {(activeOrder.items || []).map((i) => `${i.quantity}x ${i.item?.name || i.name || 'Item'}`).join(', ')}
                      </p>
                      <p className="text-[10.5px] text-[#FAF8F2]/75 font-semibold">
                        Show this 4-Digit OTP at cafe counter to receive your food
                      </p>
                    </div>
                  </div>

                  {/* Highlighted 4-Digit OTP Display */}
                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t border-white/10 sm:border-t-0">
                    <div className="text-center sm:text-right">
                      <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-[#C6E56B] block">
                        Counter Handover OTP
                      </span>
                      <span className="text-2xl font-mono font-black text-[#C6E56B] tracking-widest drop-shadow-sm">
                        {activeOrder.otp}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Content Container */}
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-4 sm:py-6 space-y-6">
          {/* Persistent Out-of-Campus Location Warning Banner */}
          {isOutsideZone && (
            <div className="p-2.5 sm:p-3 rounded-2xl bg-gradient-to-r from-red-500/10 via-amber-500/10 to-transparent dark:from-red-950/40 dark:via-amber-950/20 border border-red-500/30 dark:border-red-500/40 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 animate-fade-in text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-red-600/15 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                  <MapPinOff className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-black text-xs text-red-700 dark:text-red-300 uppercase tracking-wide">
                      Outside 1 km Boundary • {geofence.campusName || 'Campus Cafe'}
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-md bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300 border border-red-200 dark:border-red-800/50">
                      {geofence.distanceKm ? `${geofence.distanceKm} km away` : '1.0 km limit'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#647369] dark:text-[#9BB2A6] font-medium leading-snug mt-0.5">
                    Menu browsing is active. Food ordering is enabled when within the 1 km campus perimeter.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                {geofence.locationEnabled === false ? (
                  <button
                    type="button"
                    onClick={() => {
                      localStorage.setItem('campus_location_enabled', 'true');
                      localStorage.setItem('campus_location_granted', 'true');
                      window.dispatchEvent(new CustomEvent('campus_location_toggle', { detail: { enabled: true } }));
                      geofence.refreshLocation();
                    }}
                    className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-xs shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    <MapPin className="w-3.5 h-3.5 text-white" />
                    <span>Enable Location</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={geofence.refreshLocation}
                    className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-xs shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${geofence.isChecking ? 'animate-spin' : ''}`} />
                    <span>{geofence.isChecking ? 'Verifying...' : 'Refresh Location'}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* POINT 8: "In the Mood For?" (All Cafes, All Items, Categories) */}
          <section aria-label="In the Mood For Food Categories">
            <div className="flex items-center justify-between mb-3 sm:mb-4">
              <div>
                <h2 className="text-base sm:text-xl font-black text-[#1B2420] dark:text-[#FAF8F2] flex items-center gap-2 tracking-tight">
                  <Utensils className="w-4 h-4 sm:w-5 sm:h-5 text-[#176B50] dark:text-[#C6E56B] shrink-0" />
                  <span>In the Mood For?</span>
                </h2>
                <p className="text-[10.5px] sm:text-[11.5px] text-[#647369] dark:text-[#9BB2A6] mt-0.5 font-medium">
                  Select <strong>All Cafes</strong>, <strong>All Items</strong> with live stock, or specific cuisine categories
                </p>
              </div>

              {selectedCategory !== 'ALL_CAFES' && (
                <button
                  type="button"
                  onClick={() => setSelectedCategory('ALL_CAFES')}
                  className="text-[11px] font-bold text-[#176B50] dark:text-[#C6E56B] hover:underline cursor-pointer px-2 py-0.5 rounded-lg hover:bg-[#176B50]/10 transition-colors"
                >
                  Show All Cafes
                </button>
              )}
            </div>

            {/* Circular Thumbnails Grid - Balanced & Native Proportions */}
            <div className="flex flex-wrap items-start justify-center gap-x-2 gap-y-3 xs:gap-x-3 xs:gap-y-4 sm:gap-4 md:gap-5 max-w-4xl mx-auto px-1">
              {FOOD_CATEGORIES.map((cat) => {
                const isSelected = selectedCategory === cat.name;
                return (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => setSelectedCategory(cat.name)}
                    aria-pressed={isSelected}
                    className="group flex flex-col items-center cursor-pointer transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#176B50] rounded-2xl p-1 sm:p-1.5 w-[calc(33.333%-8px)] xs:w-[calc(33.333%-10px)] sm:w-20 md:w-22 active:scale-95"
                  >
                    {/* Circular Image Frame */}
                    <div className="relative">
                      <div
                        className={`w-13 h-13 xs:w-15 xs:h-15 sm:w-16 sm:h-16 md:w-18 md:h-18 rounded-full p-0.5 transition-all duration-150 flex items-center justify-center ${isSelected
                          ? 'ring-2 ring-[#D95D24] bg-gradient-to-tr from-[#A93F10] via-[#D95D24] to-[#EC7B38] shadow-md scale-105'
                          : 'ring-1 ring-[#D4D4D8] dark:ring-white/15 bg-white dark:bg-[#1A1A1F] group-hover:ring-[#D95D24]/60 group-hover:scale-105 group-hover:shadow-xs'
                          }`}
                      >
                        <div className="w-full h-full rounded-full overflow-hidden bg-[#F1EDE2] dark:bg-[#18382F] relative shadow-inner">
                          <img
                            src={cat.image}
                            alt={cat.alt}
                            loading="lazy"
                            className={`w-full h-full object-cover rounded-full pointer-events-none select-none transition-transform duration-300 ${isSelected ? 'scale-110' : 'group-hover:scale-110'
                              }`}
                          />
                        </div>
                      </div>

                      {isSelected && (
                        <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 bg-[#D95D24] text-white text-[8px] sm:text-[9px] font-bold px-1.5 py-0.2 rounded-full uppercase tracking-wider shadow-xs flex items-center gap-0.5 animate-scale whitespace-nowrap border border-white/40">
                          <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                          <span>Active</span>
                        </span>
                      )}
                    </div>

                    {/* Category Name Underneath */}
                    <div className="mt-1.5 text-center">
                      <span
                        className={`block text-[11px] sm:text-xs font-black tracking-tight leading-tight transition-colors ${isSelected
                          ? 'text-[#176B50] dark:text-[#C6E56B]'
                          : 'text-[#1B2420] dark:text-[#FAF8F2] group-hover:text-[#176B50] dark:group-hover:text-[#C6E56B]'
                          }`}
                      >
                        {cat.label}
                      </span>
                      <span className="hidden sm:block text-[9.5px] text-[#647369] dark:text-[#9BB2A6] font-medium leading-none mt-0.5 truncate max-w-[80px]">
                        {cat.tagline}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* POINT 8: "All Items" Discovery or Specific Category Filter View */}
          {(selectedCategory === 'ALL_ITEMS' || (selectedCategory !== 'ALL_CAFES' && selectedCategory !== 'All') || searchQuery.trim()) && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-lg font-black text-[#1B2420] dark:text-[#FAF8F2]">
                    {selectedCategory === 'ALL_ITEMS'
                      ? `All Campus Items Across Cafes (${globalCategoryItems.length})`
                      : `Matching Items (${globalCategoryItems.length})`}
                  </h2>
                  <p className="text-xs text-[#647369] dark:text-[#9BB2A6] mt-0.5">
                    Live stock availability & respective campus cafe locations
                  </p>
                </div>

                <button
                  onClick={() => setSelectedCategory('ALL_CAFES')}
                  className="text-xs font-bold text-[#176B50] dark:text-[#C6E56B] hover:underline cursor-pointer"
                >
                  View All Cafes
                </button>
              </div>

              {globalCategoryItems.length === 0 ? (
                <div className="bg-white dark:bg-[#122B24] p-8 rounded-3xl text-center border border-[#E8E2D2] dark:border-[#244B3F]">
                  <p className="text-sm text-[#647369] dark:text-[#9BB2A6]">
                    {dietaryFilter === 'VEG'
                      ? 'No vegetarian items found matching your selection.'
                      : dietaryFilter === 'NON_VEG'
                        ? 'No non-vegetarian items found matching your selection.'
                        : 'No food items found matching your search query.'}
                  </p>
                </div>
              ) : (
                <div className="stagger-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {globalCategoryItems.map((item) => {
                    const itemCafeName = (Array.isArray(item.cafes) && item.cafes[0]) || (cafes[0]?.name) || 'Campus Cafe';
                    const cafeObj = cafes.find((c) => c.name === itemCafeName);
                    const timing = cafeObj ? getCafeTimingStatus(cafeObj) : null;
                    const isCafeClosed = timing ? !timing.isOpen : false;

                    return (
                      <div key={item.id} className="relative">
                        <ItemCard
                          item={item}
                          restaurantName={itemCafeName}
                          isCafeClosed={isCafeClosed}
                          isOutsideZone={isOutsideZone}
                        />
                        {item.cafes && item.cafes.length > 0 && (
                          <div className="mt-1 px-2 text-[10px] font-black text-[#176B50] dark:text-[#C6E56B] flex items-center gap-1">
                            <Store className="w-3 h-3" />
                            <span>Available at {item.cafes.join(', ')}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Campus Restaurants Listing (Featured Cafes) */}
          {(selectedCategory === 'ALL_CAFES' || selectedCategory === 'All') && (
            <div>
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h2 className="text-xl sm:text-2xl font-black text-[#1B2420] dark:text-[#FAF8F2] flex items-center gap-2">
                    <Store className="w-6 h-6 text-[#176B50] dark:text-[#C6E56B]" />
                    <span>Featured Campus Restaurants ({filteredCafes.length})</span>
                  </h2>
                  <p className="text-xs text-[#647369] dark:text-[#9BB2A6] mt-0.5">
                    {isVegOnly
                      ? 'Showing food courts serving Pure Vegetarian campus options'
                      : 'Select a food court to browse its counter menu and place instant pickup orders'}
                  </p>
                </div>
              </div>

              {filteredCafes.length === 0 ? (
                <div className="bg-white dark:bg-[#122B24] p-8 sm:p-12 rounded-3xl text-center border border-[#E8E2D2] dark:border-[#244B3F] max-w-md mx-auto space-y-3 my-6">
                  <div className="w-14 h-14 rounded-2xl bg-black overflow-hidden mx-auto flex items-center justify-center p-2 border border-white/10 shadow-md">
                    <img src="/logo.png" alt="Campus Cafe Official Logo" className="w-full h-full object-contain" />
                  </div>
                  <h3 className="text-base font-black text-[#1B2420] dark:text-[#FAF8F2]">
                    {cafes.length === 0 ? 'No Campus Outlets Currently Available' : 'No matching cafes found'}
                  </h3>
                  <p className="text-xs text-[#647369] dark:text-[#9BB2A6] leading-relaxed">
                    {cafes.length === 0
                      ? 'Campus food court outlets will appear here once open. Please check back shortly.'
                      : isVegOnly
                        ? 'No cafes found serving pure vegetarian items for this filter.'
                        : 'No food courts match your search filter.'}
                  </p>
                  {user && user.role === 'ADMIN' && cafes.length === 0 && (
                    <Link
                      to="/admin"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B50] text-white text-xs font-black hover:bg-[#123B32] transition-colors mt-2"
                    >
                      Go to Admin Directorate to Register Cafes
                    </Link>
                  )}
                </div>
              ) : (
                <div className="stagger-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                  {filteredCafes.map((cafe) => {
                    const timing = getCafeTimingStatus(cafe);
                    return (
                      <div
                        key={cafe.id}
                        onClick={() => handleOpenRestaurant(cafe)}
                        className="group interactive-card premium-card-interactive rounded-2xl overflow-hidden cursor-pointer flex flex-col justify-between"
                      >
                        <div className="relative h-40 sm:h-44 overflow-hidden bg-gradient-to-br from-[#27150E] via-[#431407] to-[#9A3412] p-4 flex flex-col justify-between">
                          <div className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-[#EC7B38]/20 blur-xl pointer-events-none"></div>
                          <div className="absolute -left-6 -bottom-6 w-28 h-28 rounded-full bg-white/5 blur-lg pointer-events-none"></div>

                          <div className="relative flex items-center justify-between gap-2 min-h-[22px]">
                            {isWithinFirstMonth(cafe.created_at) ? (
                              <span className="bg-[#FFF5EE] text-[#431407] text-[9.5px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full shadow-xs">
                                New Outlet
                              </span>
                            ) : (
                              <span />
                            )}
                          </div>

                          <div className="relative my-auto py-1">
                            <h3 className="font-bold text-xl sm:text-2xl text-white tracking-tight leading-snug line-clamp-2 drop-shadow-sm group-hover:text-[#FDE6D8] transition-colors">
                              {cafe.name}
                            </h3>
                          </div>

                          <div className="relative">
                            <div className="flex items-center gap-1 text-[10.5px] text-[#FDE6D8] font-semibold truncate">
                              <MapPin className="w-3 h-3 shrink-0" />
                              <span className="truncate">{getCleanCampusLocation(cafe, resolvedPlaces)}</span>
                            </div>
                          </div>
                        </div>

                        <div className="p-3 sm:p-3.5 space-y-2.5 bg-white dark:bg-[#122B24]">
                          <div className="flex items-start gap-1.5 text-[11px] font-semibold text-[#647369] dark:text-[#9BB2A6] min-w-0">
                            <Clock className="w-3.5 h-3.5 text-[#176B50] dark:text-[#C6E56B] shrink-0 mt-0.5" />
                            <span className="leading-snug break-words">{timing.timingDisplay || cafe.timing}</span>
                          </div>

                          <div className="pt-2 border-t border-[#E8E2D2] dark:border-[#244B3F] flex items-center justify-between">
                            <span
                              className={`text-[9.5px] font-black uppercase px-2 py-0.5 rounded-full ${timing.isOpen
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                }`}
                            >
                              {timing.isOpen ? 'Open Now' : 'Closed'}
                            </span>

                            <div className="flex items-center gap-1 text-xs font-black text-[#176B50] dark:text-[#C6E56B] group-hover:translate-x-0.5 transition-transform">
                              <span>Explore Menu</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
        )}

      {/* ============================================================ */}
      {/* 2. DEDICATED RESTAURANT VIEW                                 */}
      {/* ============================================================ */}
      {viewMode === 'RESTAURANT' && selectedCafe && (
        <div className="animate-in fade-in duration-200">
          {/* Restaurant Hero Banner */}
          <div className="relative bg-gradient-to-br from-[#27150E] via-[#431407] to-[#9A3412] text-white overflow-hidden">
            <div className="absolute -right-16 -top-16 w-56 h-56 rounded-full bg-[#EC7B38]/15 blur-2xl pointer-events-none"></div>
            <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent pointer-events-none"></div>

            <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-6 space-y-3">
              <button
                onClick={handleBackToDiscovery}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-[11px] font-black backdrop-blur-md border border-white/20 transition-all cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Restaurants</span>
              </button>

              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-1">
                <div className="space-y-1.5">
                  {isWithinFirstMonth(selectedCafe.created_at) && (
                    <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF5EE] text-[#431407] text-[10px] font-bold uppercase tracking-wider">
                      <span>New Outlet</span>
                    </div>
                  )}
                  <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight leading-tight">
                    {selectedCafe.name}
                  </h1>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#FAF8F2]/85 pt-0.5">
                    <span className="flex items-center gap-1 text-[#FDE6D8] font-semibold">
                      <MapPin className="w-3 h-3 shrink-0" />
                      {getCleanCampusLocation(selectedCafe, resolvedPlaces)}
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-[#FDE6D8]" />
                      {selectedCafeTiming?.timingDisplay || selectedCafe.timing}
                    </span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/20 text-white font-bold border border-white/20 text-[10.5px] tabular-nums">
                      Min. Order ₹{MIN_ORDER_AMOUNT}
                    </span>
                  </div>
                </div>
              </div>

              {/* Compact Out-of-Campus Alert in Restaurant View */}
              {isOutsideZone && (
                <div className="p-2 sm:p-2.5 rounded-xl bg-red-600/20 dark:bg-red-950/60 border border-red-500/40 flex items-center justify-between gap-2.5 text-xs text-red-100 animate-fade-in">
                  <div className="flex items-center gap-2 min-w-0">
                    <MapPinOff className="w-4 h-4 text-red-300 shrink-0" />
                    <span className="font-bold text-[11px] sm:text-xs text-red-100 leading-snug">
                      Outside College Campus ({geofence.distanceKm ? `${geofence.distanceKm} km away` : '1.0 km limit'})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={geofence.refreshLocation}
                    className="px-2.5 py-1 rounded-lg bg-red-500/30 hover:bg-red-500/40 text-red-100 font-bold text-[10.5px] border border-red-400/40 shrink-0 cursor-pointer active:scale-95 transition-all"
                  >
                    Refresh
                  </button>
                </div>
              )}

              {/* Compact Closed Cafe Alert in Restaurant View */}
              {!selectedCafeTiming?.isOpen && (
                <div className="p-2 sm:p-2.5 rounded-xl bg-amber-500/20 border border-amber-400/30 text-amber-100 text-xs flex items-center justify-between gap-2.5 animate-fade-in">
                  <div className="flex items-center gap-2 min-w-0">
                    <Lock className="w-4 h-4 text-amber-300 shrink-0" />
                    <span className="font-bold text-[11px] sm:text-xs text-amber-100 leading-snug">
                      {selectedCafe.name} closed
                    </span>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200 border border-amber-400/30 shrink-0">
                    Browsing Only
                  </span>
                </div>
              )}

              {/* In-Restaurant Search Bar */}
              <div className="relative max-w-xl pt-2">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#C6E56B]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search within ${selectedCafe.name}...`}
                  className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white/15 backdrop-blur-md text-white placeholder-white/70 text-xs sm:text-sm border border-white/20 focus:outline-none focus:bg-white/25 focus:border-[#C6E56B] transition-all"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#C6E56B] hover:text-white font-bold"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Menu Items Container */}
          <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 space-y-6">
            {/* Category Filter Tabs (Dynamic per cafe: All + only categories with items) */}
            <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none border-b border-[rgba(24,24,27,0.08)] dark:border-white/10">
              {restaurantCategories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-4 py-2 rounded-[10px] text-xs shrink-0 cursor-pointer ${selectedCategory === cat
                    ? 'nav-pill-active'
                    : 'nav-pill-idle bg-white dark:bg-[#1A1A1F] border border-[#D4D4D8] dark:border-white/15'
                    }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* POINT 10: IN-CAFE FILTERS (Zomato / Swiggy inspired) */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              <span className="text-[11px] font-black uppercase text-[#647369] dark:text-[#9BB2A6] flex items-center gap-1 shrink-0 mr-1">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#176B50] dark:text-[#C6E56B]" />
                <span>Filters:</span>
              </span>

              <button
                type="button"
                onClick={() => setCafeFilter('ALL')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${cafeFilter === 'ALL'
                  ? 'bg-[#123B32] text-white shadow-xs'
                  : 'bg-white dark:bg-[#122B24] text-[#1B2420] dark:text-[#FAF8F2] border border-[#E8E2D2] dark:border-[#244B3F]'
                  }`}
              >
                All Items
              </button>

              <button
                type="button"
                onClick={() => setCafeFilter(cafeFilter === 'VEG' ? 'ALL' : 'VEG')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${cafeFilter === 'VEG'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-white dark:bg-[#122B24] text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800'
                  }`}
              >
                <Leaf className="w-3.5 h-3.5 text-emerald-500" />
                <span>Veg Only</span>
              </button>

              <button
                type="button"
                onClick={() => setCafeFilter(cafeFilter === 'NON_VEG' ? 'ALL' : 'NON_VEG')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${cafeFilter === 'NON_VEG'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-white dark:bg-[#122B24] text-rose-700 dark:text-rose-400 border border-rose-300 dark:border-rose-800'
                  }`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-rose-600"></span>
                <span>Non-Veg</span>
              </button>

              <button
                type="button"
                onClick={() => setCafeFilter(cafeFilter === 'PRICE_ASC' ? 'ALL' : 'PRICE_ASC')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${cafeFilter === 'PRICE_ASC'
                  ? 'bg-[#176B50] text-white shadow-xs'
                  : 'bg-white dark:bg-[#122B24] text-[#1B2420] dark:text-[#FAF8F2] border border-[#E8E2D2] dark:border-[#244B3F]'
                  }`}
              >
                ₹ Price: Low to High
              </button>

              <button
                type="button"
                onClick={() => setCafeFilter(cafeFilter === 'PRICE_DESC' ? 'ALL' : 'PRICE_DESC')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${cafeFilter === 'PRICE_DESC'
                  ? 'bg-[#176B50] text-white shadow-xs'
                  : 'bg-white dark:bg-[#122B24] text-[#1B2420] dark:text-[#FAF8F2] border border-[#E8E2D2] dark:border-[#244B3F]'
                  }`}
              >
                ₹ Price: High to Low
              </button>
            </div>

            {/* Menu Items Grid */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-black text-[#1B2420] dark:text-[#FAF8F2]">
                  {selectedCategory === 'All' ? 'All Counter Dishes' : selectedCategory} ({restaurantItems.length})
                </h2>
              </div>

              {restaurantItems.length === 0 ? (
                <div className="bg-white dark:bg-[#122B24] p-10 rounded-3xl text-center border border-[#E8E2D2] dark:border-[#244B3F]">
                  <p className="text-sm text-[#647369] dark:text-[#9BB2A6] font-medium">
                    No dishes found matching this filter for {selectedCafe.name}.
                  </p>
                </div>
              ) : (
                <div className="stagger-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {restaurantItems.map((item) => (
                    <div key={item.id} id={`item-${item.id}`} className="scroll-mt-24">
                      <ItemCard
                        item={item}
                        restaurantName={selectedCafe.name}
                        isCafeClosed={!selectedCafeTiming?.isOpen}
                        isOutsideZone={isOutsideZone}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* POINT 9: ZOMATO-STYLE FLOATING MENU SHORTCUT */}
          <div
            className={`fixed right-4 md:right-8 z-30 transition-all ${
              totalItemsCount > 0 && !isOutsideZone ? 'bottom-40 md:bottom-24' : 'bottom-24 md:bottom-8'
            }`}
          >
            <button
              type="button"
              onClick={() => setIsFloatingMenuOpen(!isFloatingMenuOpen)}
              className="btn-primary-brand flex items-center gap-2 px-4 py-3 rounded-full font-bold text-xs shadow-2xl border-2 border-white/80 cursor-pointer group"
              title="Browse Full Cafe Menu"
            >
              <BookOpen className="w-4 h-4 text-white" />
              <span className="uppercase tracking-wider">Menu</span>
              <span className="bg-white text-[#D95D24] px-1.5 py-0.2 rounded-full text-[10px] font-bold tabular-nums">
                {restaurantItems.length}
              </span>
            </button>

            {/* Floating Menu Category / Item Navigation Popover */}
            {isFloatingMenuOpen && (
              <div className="absolute bottom-16 right-0 w-72 sm:w-80 max-h-96 rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-2xl p-4 animate-scale overflow-y-auto space-y-3 z-50">
                <div className="flex items-center justify-between pb-2 border-b border-[#E8E2D2] dark:border-[#244B3F]">
                  <span className="text-xs font-black uppercase tracking-wider text-[#1B2420] dark:text-[#FAF8F2]">
                    Quick Jump to Item
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsFloatingMenuOpen(false)}
                    className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-[#647369]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="divide-y divide-[#E8E2D2]/50 dark:divide-[#244B3F]/50 max-h-72 overflow-y-auto pr-1">
                  {restaurantItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setIsFloatingMenuOpen(false);
                        const el = document.getElementById(`item-${item.id}`);
                        if (el) {
                          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          el.classList.add('ring-4', 'ring-[#C6E56B]');
                          setTimeout(() => el.classList.remove('ring-4', 'ring-[#C6E56B]'), 2000);
                        }
                      }}
                      className="w-full py-2 px-1 text-left flex items-center justify-between hover:bg-[#F4F0E6] dark:hover:bg-[#18382F] rounded-xl transition-colors cursor-pointer group"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="text-xs font-bold text-[#1B2420] dark:text-[#FAF8F2] truncate group-hover:text-[#176B50] dark:group-hover:text-[#C6E56B]">
                          {item.name}
                        </p>
                        <span className="text-[10px] text-[#647369] dark:text-[#9BB2A6]">
                          {item.category || 'Dish'}
                        </span>
                      </div>
                      <span className="font-mono font-black text-xs text-[#176B50] dark:text-[#C6E56B] shrink-0">
                        ₹{Number(item.price).toFixed(0)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>

      {/* Floating Bottom Cart Bar */ }
  {
    totalItemsCount > 0 && !isOutsideZone && (
      <div className="fixed bottom-20 md:bottom-4 left-4 right-4 z-40 max-w-xl mx-auto animate-in slide-in-from-bottom duration-300">
        <div
          onClick={() => setIsCartOpen(true)}
          className="btn-primary-brand p-3.5 sm:p-4 rounded-2xl shadow-xl flex items-center justify-between cursor-pointer border border-white/25"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center font-black text-sm text-[#C6E56B]">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-black uppercase tracking-wider text-[#C6E56B]">
                {totalItemsCount} {totalItemsCount === 1 ? 'Item' : 'Items'} in Pickup Cart
              </div>
              <div className="text-base font-black">
                ₹{cartSubtotal.toFixed(2)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-xs font-black bg-[#C6E56B] text-[#123B32] hover:bg-[#B7D858] px-4 py-2.5 rounded-2xl shadow-xs">
            <span>View Cart</span>
            <ArrowRight className="w-4 h-4 stroke-[3]" />
          </div>
        </div>
      </div>
    )
  }

  {/* Cart Drawer */ }
  <CartDrawer />

  {/* Multiple-Restaurant Cart Conflict Modal */ }
  <RestaurantConflictModal />

  {/* Mandatory Location Access Prompt on Login / App Open */ }
  {
    showLocationPromptModal && (
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
      >
        <div className="relative w-full max-w-sm rounded-3xl bg-white dark:bg-[#122B24] border border-[#E8E2D2] dark:border-[#244B3F] shadow-2xl p-6 sm:p-7 space-y-5 animate-scale text-center">
          <div className="w-14 h-14 rounded-2xl bg-[#176B50]/15 dark:bg-[#176B50]/30 text-[#176B50] dark:text-[#C6E56B] border border-[#176B50]/30 flex items-center justify-center mx-auto shadow-xs">
            <MapPin className="w-7 h-7" />
          </div>

          <div className="space-y-1.5">
            <h3 className="text-lg font-black text-[#1B2420] dark:text-[#FAF8F2] tracking-tight">
              Campus Location Access Required
            </h3>
            <p className="text-xs text-[#647369] dark:text-[#9BB2A6] leading-relaxed">
              Campus Cafe requires location access to verify you are within 1 km of <b>St. Agnes College</b>. This ensures your meal can be prepared on the way and collected hot from the counter.
            </p>
          </div>

          <div className="pt-1 space-y-2">
            <button
              type="button"
              onClick={handleGrantLocation}
              className="w-full py-3.5 px-4 rounded-2xl bg-[#123B32] hover:bg-[#176B50] text-[#FAF8F2] text-xs font-black shadow-md shadow-[#123B32]/25 transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-98"
            >
              <MapPin className="w-4 h-4 text-[#C6E56B]" />
              <span>Allow Location Access</span>
            </button>
            <p className="text-[10.5px] text-[#647369] dark:text-[#9BB2A6]">
              You can configure location anytime in your Profile & Settings.
            </p>
          </div>
        </div>
      </div>
    )
  }
    </div >
  );
}
