import { db } from '../firebase/config';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  runTransaction,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import { toInitCap } from '../utils/usernameValidator';

const normalizedCafeDocIds = new Set();
const normalizedUserDocIds = new Set();
const autoCancelledCashOrderIds = new Set();

function expireUncollectedCashOrders(ordersList) {
  if (!Array.isArray(ordersList) || ordersList.length === 0) return ordersList;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const ONE_HOUR_MS = 3600000;

  return ordersList.map((order) => {
    if (!order || typeof order !== 'object') return order;
    const isBulk = order.is_bulk || order.order_type === 'BULK_EVENT';
    if (isBulk || order.payment_method !== 'CASH') return order;
    if (order.status !== 'PREPARING' && order.status !== 'READY_FOR_PICKUP') return order;

    const createdMs = order.created_at ? new Date(order.created_at).getTime() : 0;
    if (!createdMs || isNaN(createdMs) || nowMs - createdMs < ONE_HOUR_MS) return order;

    const cancelledOrder = {
      ...order,
      status: 'CANCELLED',
      otp_disabled: true,
      auto_cancelled_cash_1h: true,
      cancelled_at: order.cancelled_at || nowIso,
      cancellation_reason:
        order.cancellation_reason || 'Auto-cancelled: Cash order not collected within 1 hour',
    };

    const docId = String(order.id || '');
    if (docId && !autoCancelledCashOrderIds.has(docId)) {
      autoCancelledCashOrderIds.add(docId);
      updateDoc(doc(db, 'orders', docId), {
        status: 'CANCELLED',
        otp_disabled: true,
        auto_cancelled_cash_1h: true,
        cancelled_at: cancelledOrder.cancelled_at,
        cancellation_reason: cancelledOrder.cancellation_reason,
        updated_at: serverTimestamp(),
      }).catch(() => {
        autoCancelledCashOrderIds.delete(docId);
      });
    }

    return cancelledOrder;
  });
}

function normalizeCafesInitCap(cafesList) {
  if (!Array.isArray(cafesList)) return [];
  return cafesList.map((c) => {
    if (!c || typeof c !== 'object') return c;
    const nextName = c.name ? toInitCap(c.name) : c.name;
    const nextOwner = c.ownerName ? toInitCap(c.ownerName) : c.ownerName;
    const changed = (nextName && nextName !== c.name) || (nextOwner && nextOwner !== c.ownerName);
    if (changed && c.id && !normalizedCafeDocIds.has(c.id)) {
      normalizedCafeDocIds.add(c.id);
      const updates = { updated_at: new Date().toISOString() };
      if (nextName) updates.name = nextName;
      if (nextOwner) updates.ownerName = nextOwner;
      updateDoc(doc(db, 'cafes', String(c.id)), updates).catch(() => {});
    }
    return changed ? { ...c, name: nextName, ownerName: nextOwner } : c;
  });
}

function normalizeUsersInitCap(usersList) {
  if (!Array.isArray(usersList)) return [];
  return usersList.map((u) => {
    if (!u || typeof u !== 'object') return u;
    const nextName = u.name ? toInitCap(u.name) : u.name;
    const nextOwnerNames = u.ownerNames ? toInitCap(u.ownerNames) : u.ownerNames;
    const nextCafeName = u.cafeName ? toInitCap(u.cafeName) : u.cafeName;
    const changed =
      (nextName && nextName !== u.name) ||
      (nextOwnerNames && nextOwnerNames !== u.ownerNames) ||
      (nextCafeName && nextCafeName !== u.cafeName);
    const docId = u.id || u.uid;
    if (changed && docId && !normalizedUserDocIds.has(String(docId))) {
      normalizedUserDocIds.add(String(docId));
      const updates = {};
      if (nextName) updates.name = nextName;
      if (nextOwnerNames) updates.ownerNames = nextOwnerNames;
      if (nextCafeName) updates.cafeName = nextCafeName;
      updateDoc(doc(db, 'users', String(docId)), updates).catch(() => {});
    }
    return changed
      ? {
          ...u,
          ...(nextName ? { name: nextName } : {}),
          ...(nextOwnerNames ? { ownerNames: nextOwnerNames } : {}),
          ...(nextCafeName ? { cafeName: nextCafeName } : {}),
        }
      : u;
  });
}

const STORAGE_KEY = 'campus_cafe_cafes_list';
const ITEMS_STORAGE_KEY = 'campus_cafe_offline_items';

/**
 * Remove undefined properties recursively so Firestore SDK never rejects payloads
 */
function stripUndefined(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(stripUndefined);
  const clean = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      clean[k] = v && typeof v === 'object' && !(v instanceof Date) ? stripUndefined(v) : v;
    }
  }
  return clean;
}

/**
 * Sync per-cafe metadata (UPI ID, location, timing) into localStorage for offline/payment helpers
 */
function syncCafeMetadataToLocal(cafesList) {
  if (typeof window === 'undefined' || !Array.isArray(cafesList)) return;
  for (const c of cafesList) {
    if (!c || !c.name) continue;
    try {
      if (c.upiId) {
        localStorage.setItem(`campus_cafe_upi_${c.name}`, c.upiId);
      }
      if (c.campus_address || c.latitude || c.longitude) {
        localStorage.setItem(
          `campus_cafe_location_${c.name}`,
          JSON.stringify({
            college: c.college || 'St. Agnes College (Autonomous), Mangaluru',
            campus_address: /^https?:\/\//i.test(c.campus_address || c.location || '') ? '' : (c.campus_address || c.location || ''),
            latitude: c.latitude || 12.87611,
            longitude: c.longitude || 74.85923,
            geofenceRadiusKm: c.geofenceRadiusKm || 1.0,
            updated_at: c.updated_at || new Date().toISOString(),
          })
        );
      }
      if (c.deletion_status) {
        localStorage.setItem(`campus_cafe_deletion_${c.name}`, c.deletion_status);
      }
    } catch {}
  }
}

/**
 * Sanitize cafe objects to avoid any lingering dummy names like Central Food Court
 */
export function sanitizeCafeList(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((c) => {
    if (!c || typeof c !== 'object') return false;
    const name = (c.name || '').trim().toLowerCase();
    // Exclude dummy cafes
    if (name === 'central food court' || name === 'canteen' || name.includes('dummy')) {
      return false;
    }
    return true;
  });
}

/**
 * Fetch all registered cafes from Cloud Firestore and sync with localStorage
 */
export async function fetchCafesFromFirestore(includeDeleted = false) {
  const querySnapshot = await getDocs(collection(db, 'cafes'));
  const firestoreCafes = [];

  querySnapshot.forEach((docSnap) => {
    const data = docSnap.data();
    firestoreCafes.push({
      id: docSnap.id,
      ...data,
    });
  });

  const sanitized = normalizeCafesInitCap(sanitizeCafeList(firestoreCafes));

  // Always mirror authoritative Firestore state to local cache (including empty list)
  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
    syncCafeMetadataToLocal(sanitized);
    window.dispatchEvent(new CustomEvent('campus_cafes_updated', { detail: sanitized }));
  }

  if (includeDeleted) {
    return sanitized;
  }
  return sanitized.filter((c) => !c.is_deleted);
}

/**
 * Subscribe to real-time cafe changes across all devices
 */
export function subscribeToCafes(callback, includeDeleted = false) {
  try {
    const unsubscribe = onSnapshot(
      collection(db, 'cafes'),
      (snapshot) => {
        const firestoreCafes = [];
        snapshot.forEach((docSnap) => {
          firestoreCafes.push({
            id: docSnap.id,
            ...docSnap.data(),
          });
        });

        const sanitized = normalizeCafesInitCap(sanitizeCafeList(firestoreCafes));
        if (typeof window !== 'undefined') {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
          syncCafeMetadataToLocal(sanitized);
          window.dispatchEvent(new CustomEvent('campus_cafes_updated', { detail: sanitized }));
        }

        const filtered = includeDeleted ? sanitized : sanitized.filter((c) => !c.is_deleted);
        callback(filtered);
      },
      (err) => {
        console.warn('Firestore cafes onSnapshot warning:', err);
      }
    );
    return unsubscribe;
  } catch (err) {
    console.warn('subscribeToCafes initialization warning:', err);
    return () => {};
  }
}

/**
 * Save a newly created cafe to Cloud Firestore (Global Sync across all devices)
 */
export async function saveCafeToFirestore(cafeData) {
  const cleanName = toInitCap(cafeData.name || '');
  if (!cleanName) throw new Error('Cafe outlet name is required.');

  // Create clean URL-safe document ID
  const docId = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '_');
  const docRef = doc(db, 'cafes', docId);

  const payload = stripUndefined({
    ...cafeData,
    id: docId,
    name: cleanName,
    is_active: true,
    is_deleted: false,
    deletion_requested: false,
    deletion_status: 'ACTIVE',
    created_at: cafeData.created_at || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  // Authoritative Cloud Firestore write — do not silently swallow errors
  await setDoc(docRef, payload, { merge: true });

  // Update local cache
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const list = raw ? JSON.parse(raw) : [];
      const existingIdx = list.findIndex((c) => (c.name || '').toLowerCase() === cleanName.toLowerCase());
      if (existingIdx >= 0) {
        list[existingIdx] = { ...list[existingIdx], ...payload };
      } else {
        list.push(payload);
      }
      const sanitized = sanitizeCafeList(list);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
      syncCafeMetadataToLocal(sanitized);
      window.dispatchEvent(new CustomEvent('campus_cafes_updated', { detail: sanitized }));
    } catch {}
  }

  return payload;
}

/**
 * Update specific cafe fields (e.g. UPI ID, timing, location) in Cloud Firestore.
 * Only updates existing, non-deleted cafe documents so it never creates ghost cafes.
 */
export async function updateCafeMetadataInFirestore(cafeName, updates) {
  const cleanName = (cafeName || '').replace(/^"|"$/g, '').trim();
  if (!cleanName) return;
  const docId = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '_');
  const docRef = doc(db, 'cafes', docId);
  try {
    const snap = await getDoc(docRef);
    if (!snap.exists() || snap.data()?.is_deleted) {
      return;
    }
    await updateDoc(
      docRef,
      stripUndefined({
        ...updates,
        updated_at: new Date().toISOString(),
      })
    );
  } catch (err) {
    console.warn('Firestore updateCafeMetadata warning:', err);
  }
}

/**
 * Save Owner profile in Firestore users collection so owner can log in on any device
 */
export async function provisionOwnerUserInFirestore(ownerUser) {
  if (!ownerUser || !ownerUser.username) return;
  const username = ownerUser.username.trim().toLowerCase();
  const docId = `owner_${username.replace(/[^a-z0-9]/g, '_')}`;

  try {
    const userDocRef = doc(db, 'users', docId);
    await setDoc(
      userDocRef,
      {
        ...ownerUser,
        ...(ownerUser.name ? { name: toInitCap(ownerUser.name) } : {}),
        ...(ownerUser.ownerNames ? { ownerNames: toInitCap(ownerUser.ownerNames) } : {}),
        ...(ownerUser.cafeName ? { cafeName: toInitCap(ownerUser.cafeName) } : {}),
        username,
        uid: docId,
        role: 'OWNER',
        userType: 'Cafe Owner',
        createdAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('Firestore owner provisioning warning:', err);
  }
}

/**
 * Fetch all user profiles from Cloud Firestore (with localStorage fallback)
 */
export async function fetchUsersFromFirestore() {
  try {
    const q = query(collection(db, 'users'));
    const snap = await getDocs(q);
    const list = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      if (data && !data.isDeleted) {
        list.push({ id: docSnap.id, uid: data.uid || docSnap.id, ...data });
      }
    });
    return normalizeUsersInitCap(list);
  } catch (err) {
    console.warn('Firestore fetchUsers fallback:', err);
    try {
      const raw = localStorage.getItem('campus_cafe_offline_users');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
}

/**
 * Real-time listener for user profiles (phone, email, name, class) across dashboards
 */
export function subscribeToUsers(callback) {
  let localUsers = [];
  try {
    const raw = localStorage.getItem('campus_cafe_offline_users');
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) localUsers = parsed;
  } catch {}
  if (localUsers.length > 0) {
    callback(localUsers);
  }

  try {
    const q = query(collection(db, 'users'));
    return onSnapshot(
      q,
      (snap) => {
        const list = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data();
          if (data && !data.isDeleted) {
            list.push({ id: docSnap.id, uid: data.uid || docSnap.id, ...data });
          }
        });
        callback(normalizeUsersInitCap(list));
      },
      (err) => {
        console.warn('Firestore users subscription error:', err);
      }
    );
  } catch {
    return () => {};
  }
}

/**
 * Request cafe deletion in Cloud Firestore
 */
export async function requestCafeDeletionInFirestore(cafeName) {
  const docId = cafeName.toLowerCase().replace(/[^a-z0-9]/g, '_');
  const docRef = doc(db, 'cafes', docId);

  const updates = {
    deletion_requested: true,
    deletion_requested_at: new Date().toISOString(),
    deletion_status: 'PENDING',
    updated_at: new Date().toISOString(),
  };

  try {
    await updateDoc(docRef, updates);
  } catch (e) {
    console.warn('Firestore request deletion update fallback:', e);
  }

  if (typeof window !== 'undefined') {
    localStorage.setItem(`campus_cafe_deletion_${cafeName}`, 'PENDING');
  }
}

/**
 * Approve cafe deletion in Cloud Firestore
 */
export async function approveCafeDeletionInFirestore(cafeName) {
  const docId = cafeName.toLowerCase().replace(/[^a-z0-9]/g, '_');
  const docRef = doc(db, 'cafes', docId);

  const updates = {
    is_deleted: true,
    is_active: false,
    deletion_requested: false,
    deletion_status: 'APPROVED',
    deleted_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  try {
    await updateDoc(docRef, updates);
  } catch (e) {
    console.warn('Firestore approve deletion update fallback:', e);
  }

  if (typeof window !== 'undefined') {
    localStorage.setItem(`campus_cafe_deletion_${cafeName}`, 'APPROVED');
    // Remove from local active list
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const list = raw ? JSON.parse(raw) : [];
      const updated = list.map((c) => (c.name.toLowerCase() === cafeName.toLowerCase() ? { ...c, ...updates } : c));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent('campus_cafes_updated', { detail: updated }));
    } catch {}
  }
}

/**
 * Reject cafe deletion in Cloud Firestore
 */
export async function rejectCafeDeletionInFirestore(cafeName) {
  const docId = cafeName.toLowerCase().replace(/[^a-z0-9]/g, '_');
  const docRef = doc(db, 'cafes', docId);

  const updates = {
    deletion_requested: false,
    deletion_status: 'REJECTED',
    updated_at: new Date().toISOString(),
  };

  try {
    await updateDoc(docRef, updates);
  } catch (e) {
    console.warn('Firestore reject deletion update fallback:', e);
  }

  if (typeof window !== 'undefined') {
    localStorage.setItem(`campus_cafe_deletion_${cafeName}`, 'REJECTED');
  }
}

function getLocalTodayYmd() {
  const dt = new Date();
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

let lastDailyRestockTriggeredYmd = '';

/**
 * Automatically restocks every item of every cafe back to its default_stock_quantity each new morning
 */
async function applyDailyMorningRestockIfNeeded(firestoreItems) {
  if (!Array.isArray(firestoreItems) || firestoreItems.length === 0) return firestoreItems;
  const todayYmd = getLocalTodayYmd();
  const itemsNeedingRestock = [];

  const updatedList = firestoreItems.map((item) => {
    if (!item || item.last_restocked_date === todayYmd) return item;
    const currentStock =
      item.stock_quantity !== undefined && item.stock_quantity !== null
        ? Number(item.stock_quantity)
        : 50;
    const defaultStock =
      item.default_stock_quantity !== undefined && item.default_stock_quantity !== null
        ? Number(item.default_stock_quantity)
        : currentStock;
    // Only reset stock to defaultStock if item was restocked on an earlier date;
    // if last_restocked_date was never set, preserve currentStock and stamp today's date.
    const nextStock = item.last_restocked_date ? defaultStock : currentStock;
    const nextItem = {
      ...item,
      default_stock_quantity: defaultStock,
      stock_quantity: nextStock,
      is_available: nextStock > 0,
      last_restocked_date: todayYmd,
    };
    itemsNeedingRestock.push(nextItem);
    return nextItem;
  });

  if (itemsNeedingRestock.length > 0 && lastDailyRestockTriggeredYmd !== todayYmd) {
    lastDailyRestockTriggeredYmd = todayYmd;
    Promise.all(itemsNeedingRestock.map((it) => saveItemToFirestore(it).catch(() => {}))).catch(() => {});
  }

  return updatedList;
}

/**
 * Fetch all menu items from Cloud Firestore and sync to localStorage
 */
export async function fetchItemsFromFirestore() {
  const querySnapshot = await getDocs(collection(db, 'items'));
  const rawItems = [];

  querySnapshot.forEach((docSnap) => {
    const data = docSnap.data();
    const numericId = Number(docSnap.id);
    rawItems.push({
      ...data,
      _docId: docSnap.id,
      id: data.id ?? (!isNaN(numericId) && String(numericId) === docSnap.id ? numericId : docSnap.id),
    });
  });

  const firestoreItems = await applyDailyMorningRestockIfNeeded(rawItems);

  if (typeof window !== 'undefined') {
    localStorage.setItem(ITEMS_STORAGE_KEY, JSON.stringify(firestoreItems));
    window.dispatchEvent(
      new CustomEvent('campus_cafe_storage_sync', { detail: { key: ITEMS_STORAGE_KEY, val: firestoreItems } })
    );
  }

  return firestoreItems;
}

/**
 * Subscribe to real-time menu item changes across all devices
 */
export function subscribeToItems(callback) {
  try {
    const unsubscribe = onSnapshot(
      collection(db, 'items'),
      async (snapshot) => {
        const rawItems = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const numericId = Number(docSnap.id);
          rawItems.push({
            ...data,
            _docId: docSnap.id,
            id: data.id ?? (!isNaN(numericId) && String(numericId) === docSnap.id ? numericId : docSnap.id),
          });
        });

        const firestoreItems = await applyDailyMorningRestockIfNeeded(rawItems);

        if (typeof window !== 'undefined') {
          localStorage.setItem(ITEMS_STORAGE_KEY, JSON.stringify(firestoreItems));
          window.dispatchEvent(
            new CustomEvent('campus_cafe_storage_sync', { detail: { key: ITEMS_STORAGE_KEY, val: firestoreItems } })
          );
        }
        callback(firestoreItems);
      },
      (err) => {
        console.warn('Firestore items onSnapshot warning:', err);
      }
    );
    return unsubscribe;
  } catch (err) {
    console.warn('subscribeToItems initialization warning:', err);
    return () => {};
  }
}

/**
 * Save or update a menu item in Cloud Firestore (Global Sync across all devices)
 */
export async function saveItemToFirestore(itemData) {
  if (!itemData || (itemData.id === undefined && !itemData._docId)) return itemData;
  const docId = String(itemData._docId || itemData.id);
  const docRef = doc(db, 'items', docId);
  const { _docId, ...rest } = itemData;
  const payload = stripUndefined({
    ...rest,
    updated_at: new Date().toISOString(),
  });
  await setDoc(docRef, payload, { merge: true });
  return { ...payload, _docId: docId };
}

/**
 * Atomically decrement stock_quantity in Cloud Firestore using a transaction
 * so concurrent orders never overwrite each other and all connected clients
 * (MenuPage & OwnerDashboardPage) receive real-time onSnapshot updates.
 */
export async function decrementItemStocksInFirestore(orderedItems = [], targetCafe = null) {
  if (!Array.isArray(orderedItems) || orderedItems.length === 0) return;

  const qtyByItemKey = new Map();
  for (const entry of orderedItems) {
    const rawId = entry?.item_id ?? entry?.id;
    const itemName = (entry?.item?.name || entry?.name || '').trim();
    const qty = Number(entry?.quantity || 0);
    if ((rawId === undefined || rawId === null) && !itemName) continue;
    if (qty <= 0) continue;
    const key = rawId !== undefined && rawId !== null ? String(rawId) : `name:${itemName.toLowerCase()}`;
    const existing = qtyByItemKey.get(key) || { itemId: rawId, itemName, qty: 0 };
    existing.qty += qty;
    if (!existing.itemName && itemName) existing.itemName = itemName;
    qtyByItemKey.set(key, existing);
  }
  if (qtyByItemKey.size === 0) return;

  let cachedItems = [];
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(ITEMS_STORAGE_KEY);
      cachedItems = raw ? JSON.parse(raw) : [];
    } catch {}
  }

  const todayYmd = getLocalTodayYmd();
  const normalizedTargetCafe = (targetCafe || '').trim().toLowerCase();

  for (const { itemId, itemName, qty } of qtyByItemKey.values()) {
    const itemIdStr = itemId !== undefined && itemId !== null ? String(itemId) : '';
    const cachedMatch = Array.isArray(cachedItems)
      ? cachedItems.find(
          (it) =>
            (itemIdStr && (String(it?.id) === itemIdStr || (it?._docId && String(it._docId) === itemIdStr))) ||
            (itemName &&
              (it?.name || '').trim().toLowerCase() === itemName.toLowerCase() &&
              (!normalizedTargetCafe ||
                (Array.isArray(it?.cafes) && it.cafes.some((c) => (c || '').trim().toLowerCase() === normalizedTargetCafe))))
        )
      : null;

    let targetRef = doc(db, 'items', String(cachedMatch?._docId || cachedMatch?.id || itemIdStr));
    try {
      const preCheck = await getDoc(targetRef);
      if (!preCheck.exists()) {
        const numId = Number(itemIdStr);
        const candidates = [];
        if (itemIdStr && !isNaN(numId) && String(numId) === itemIdStr) {
          const qNum = await getDocs(query(collection(db, 'items'), where('id', '==', numId)));
          qNum.forEach((d) => candidates.push(d.ref));
        }
        if (candidates.length === 0 && itemIdStr) {
          const qStr = await getDocs(query(collection(db, 'items'), where('id', '==', itemIdStr)));
          qStr.forEach((d) => candidates.push(d.ref));
        }
        if (candidates.length === 0 && itemName) {
          const allSnap = await getDocs(collection(db, 'items'));
          allSnap.forEach((d) => {
            const dData = d.data() || {};
            const nameMatch = (dData.name || '').trim().toLowerCase() === itemName.toLowerCase();
            const cafeMatch =
              !normalizedTargetCafe ||
              (Array.isArray(dData.cafes) && dData.cafes.some((c) => (c || '').trim().toLowerCase() === normalizedTargetCafe));
            if (nameMatch && cafeMatch) candidates.push(d.ref);
          });
        }
        if (candidates.length === 0) continue; // Likely a bulk combo, not a menu item
        targetRef = candidates[0];
      }

      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(targetRef);
        if (!snap.exists()) return;
        const data = snap.data() || {};
        const currentStock =
          data.stock_quantity !== undefined && data.stock_quantity !== null
            ? Number(data.stock_quantity)
            : 50;
        const newStock = Math.max(0, currentStock - qty);
        transaction.update(targetRef, {
          stock_quantity: newStock,
          is_available: newStock > 0,
          last_restocked_date: todayYmd,
          updated_at: new Date().toISOString(),
        });
      });
    } catch (err) {
      console.warn(`Firestore atomic stock decrement failed for item ${itemIdStr || itemName}:`, err);
    }
  }

  try {
    await fetchItemsFromFirestore();
  } catch (err) {
    console.warn('Post-order fetchItemsFromFirestore warning:', err);
  }
}

/**
 * Delete a menu item from Cloud Firestore
 */
export async function deleteItemFromFirestore(itemId) {
  if (itemId === undefined || itemId === null) return;
  try {
    await deleteDoc(doc(db, 'items', String(itemId)));
  } catch (err) {
    console.warn('Firestore deleteItem warning:', err);
  }
}

/**
 * Clear all order history & insights locally and in Cloud Firestore for a fresh start
 */
export async function clearAllInsightsAndOrders() {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem('campus_cafe_offline_orders', JSON.stringify([]));
      localStorage.setItem('campus_insights_reset_at', new Date().toISOString());
      window.dispatchEvent(new CustomEvent('campus_cafe_storage_sync', { detail: { key: 'campus_cafe_offline_orders', val: [] } }));
    } catch {}
  }

  try {
    const ordersSnap = await getDocs(collection(db, 'orders'));
    const deletions = [];
    ordersSnap.forEach((docSnap) => {
      deletions.push(deleteDoc(doc(db, 'orders', docSnap.id)));
    });
    if (deletions.length > 0) {
      await Promise.all(deletions);
    }
  } catch (err) {
    console.warn('Firestore clearAllInsightsAndOrders warning:', err);
  }
}

/**
 * Save or update an order (with its 4-digit OTP) in Cloud Firestore so User & Cafe Owner see identical OTP/status across devices
 */
export async function saveOrderToFirestore(orderData) {
  if (!orderData || orderData.id === undefined || orderData.id === null) return orderData;
  const docId = String(orderData.id);
  const docRef = doc(db, 'orders', docId);
  const payload = stripUndefined({
    ...orderData,
    updated_at: new Date().toISOString(),
  });
  await setDoc(docRef, payload, { merge: true });
  return payload;
}

/**
 * Fetch all orders from Cloud Firestore and sync to localStorage cache
 */
export async function fetchOrdersFromFirestore() {
  const querySnapshot = await getDocs(collection(db, 'orders'));
  const remoteOrders = [];
  querySnapshot.forEach((docSnap) => {
    const data = docSnap.data();
    const numericId = Number(docSnap.id);
    remoteOrders.push({
      ...data,
      id: data.id ?? (!isNaN(numericId) && String(numericId) === docSnap.id ? numericId : docSnap.id),
    });
  });

  // Auto-cancel expired 1-hour personal CASH orders & sort newest first
  const processedOrders = expireUncollectedCashOrders(remoteOrders);
  processedOrders.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem('campus_cafe_offline_orders', JSON.stringify(processedOrders));
    } catch {}
  }

  return processedOrders;
}

/**
 * Subscribe to real-time order changes across all devices for instant UI updates without manual refresh
 */
export function subscribeToOrders(callback) {
  try {
    const unsubscribe = onSnapshot(
      collection(db, 'orders'),
      (snapshot) => {
        const remoteOrders = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const numericId = Number(docSnap.id);
          remoteOrders.push({
            ...data,
            id: data.id ?? (!isNaN(numericId) && String(numericId) === docSnap.id ? numericId : docSnap.id),
          });
        });

        const processedOrders = expireUncollectedCashOrders(remoteOrders);
        processedOrders.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem('campus_cafe_offline_orders', JSON.stringify(processedOrders));
          } catch {}
        }

        callback(processedOrders);
      },
      (err) => {
        console.warn('Firestore orders onSnapshot warning:', err);
      }
    );
    return unsubscribe;
  } catch (err) {
    console.warn('subscribeToOrders initialization warning:', err);
    return () => {};
  }
}
