/**
 * Bulk Event Combos & Catering Packages Utility
 * Cafe Owners create and manage readymade catering combos and packages for their specific cafe.
 * Scoped strictly by Cafe Name. Dummy combos are deleted.
 */

import { db } from '../firebase/config';
import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  updateDoc,
  query,
  where,
} from 'firebase/firestore';

export const DEFAULT_BULK_COMBOS = [];

const STORAGE_KEY = 'campus_cafe_bulk_combos';
const DUMMY_IDS = new Set(['combo_101', 'combo_102', 'combo_103', 'combo_104']);

/**
 * Filter out legacy dummy combos and clean localStorage
 */
function sanitizeCombos(combosList) {
  if (!Array.isArray(combosList)) return [];
  return combosList.filter((c) => c && !DUMMY_IDS.has(c.id));
}

/**
 * Synchronous combo getter for UI rendering.
 * Filters strictly by cafeName if provided.
 */
export function getBulkCombos(cafeName = null) {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const sanitized = sanitizeCombos(parsed);
    if (sanitized.length !== parsed.length) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
    }
    if (cafeName && cafeName !== 'All') {
      return sanitized.filter(
        (c) => (c.cafe && c.cafe.toLowerCase() === cafeName.toLowerCase()) ||
               (c.cafeName && c.cafeName.toLowerCase() === cafeName.toLowerCase())
      );
    }
    return sanitized;
  } catch (err) {
    console.error('Failed to parse bulk combos from storage:', err);
    return [];
  }
}

/**
 * Save combos to localStorage and dispatch event for reactive UI updates
 */
export function saveBulkCombos(combos) {
  if (typeof window === 'undefined') return;
  try {
    const sanitized = sanitizeCombos(combos);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
    window.dispatchEvent(new CustomEvent('bulk_combos_updated', { detail: sanitized }));
  } catch (err) {
    console.error('Failed to save bulk combos to storage:', err);
  }
}

/**
 * Fetch combos from Firestore and merge with local store
 */
export async function fetchBulkCombosFromFirestore(cafeName = null) {
  try {
    let q = collection(db, 'bulk_combos');
    if (cafeName && cafeName !== 'All') {
      q = query(collection(db, 'bulk_combos'), where('cafe', '==', cafeName));
    }
    const snap = await getDocs(q);
    const remoteList = [];
    snap.forEach((d) => {
      const data = d.data();
      if (!DUMMY_IDS.has(d.id)) {
        remoteList.push({ id: d.id, ...data });
      }
    });

    // Merge remote with local non-dummy combos
    const local = getBulkCombos();
    const map = new Map();
    local.forEach((c) => map.set(c.id, c));
    remoteList.forEach((c) => map.set(c.id, c));
    const merged = Array.from(map.values());
    saveBulkCombos(merged);
    return cafeName && cafeName !== 'All'
      ? merged.filter((c) => (c.cafe && c.cafe.toLowerCase() === cafeName.toLowerCase()) || (c.cafeName && c.cafeName.toLowerCase() === cafeName.toLowerCase()))
      : merged;
  } catch (err) {
    console.warn('Firestore bulk combos fetch fallback to local:', err);
    return getBulkCombos(cafeName);
  }
}

/**
 * Add a new custom bulk combo created by a Cafe Owner
 */
export async function addBulkCombo(comboData, cafeName = null) {
  const existing = getBulkCombos();
  const resolvedCafe = (cafeName || comboData.cafe || comboData.cafeName || localStorage.getItem('campus_cafe_selected_cafe') || 'Campus Cafe').trim();
  const sellingPrice = Number(comboData.price) || 50;
  const costPrice = comboData.cost_price !== undefined ? Number(comboData.cost_price) : Math.round(sellingPrice * 0.65);

  const newCombo = {
    id: `combo_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
    name: comboData.name.trim(),
    description: comboData.description?.trim() || '',
    price: sellingPrice,
    cost_price: costPrice, // Confidential cost price for cafe owner
    category: comboData.category || 'High Tea',
    is_veg: comboData.is_veg !== undefined ? Boolean(comboData.is_veg) : true,
    cafe: resolvedCafe,
    cafeName: resolvedCafe,
    image_url:
      comboData.image_url?.trim() ||
      'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=400&q=80',
    is_combo: true,
    is_available: true,
    min_units: Number(comboData.min_units) || 30,
    max_units: Number(comboData.max_units) || 500,
    createdAt: new Date().toISOString(),
  };

  const updated = [newCombo, ...existing];
  saveBulkCombos(updated);

  // Sync with Firestore
  try {
    await setDoc(doc(db, 'bulk_combos', newCombo.id), newCombo);
  } catch (fsErr) {
    console.warn('Firestore addBulkCombo sync warning:', fsErr);
  }

  return newCombo;
}

/**
 * Update an existing bulk combo
 */
export async function updateBulkCombo(comboId, updatedFields) {
  const existing = getBulkCombos();
  const updated = existing.map((c) => {
    if (c.id === comboId) {
      return { ...c, ...updatedFields };
    }
    return c;
  });
  saveBulkCombos(updated);

  // Sync with Firestore
  try {
    await updateDoc(doc(db, 'bulk_combos', comboId), updatedFields);
  } catch (fsErr) {
    console.warn('Firestore updateBulkCombo sync warning:', fsErr);
  }

  return updated;
}

/**
 * Delete a bulk combo permanently
 */
export async function deleteBulkCombo(comboId) {
  const existing = getBulkCombos();
  const updated = existing.filter((c) => c.id !== comboId);
  saveBulkCombos(updated);

  // Sync with Firestore
  try {
    await deleteDoc(doc(db, 'bulk_combos', comboId));
  } catch (fsErr) {
    console.warn('Firestore deleteBulkCombo sync warning:', fsErr);
  }

  return updated;
}

/**
 * Toggle bulk combo availability (Available vs Paused)
 */
export async function toggleBulkComboAvailability(comboId) {
  const existing = getBulkCombos();
  let nextState = true;
  const updated = existing.map((c) => {
    if (c.id === comboId) {
      nextState = !c.is_available;
      return { ...c, is_available: nextState };
    }
    return c;
  });
  saveBulkCombos(updated);

  // Sync with Firestore
  try {
    await updateDoc(doc(db, 'bulk_combos', comboId), { is_available: nextState });
  } catch (fsErr) {
    console.warn('Firestore toggleBulkComboAvailability sync warning:', fsErr);
  }

  return updated;
}
