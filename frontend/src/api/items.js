import { apiRequest } from './client';
import {
  fetchCafesFromFirestore,
  saveCafeToFirestore,
  requestCafeDeletionInFirestore,
  approveCafeDeletionInFirestore,
  rejectCafeDeletionInFirestore,
  fetchItemsFromFirestore,
  saveItemToFirestore,
  deleteItemFromFirestore,
} from '../services/cafeSyncService';

function filterItemsList(items, availableOnly = true, category = null, cafe = null) {
  let result = Array.isArray(items) ? [...items] : [];
  if (availableOnly) {
    result = result.filter((i) => i.is_available !== false && (i.stock_quantity === undefined || Number(i.stock_quantity) > 0));
  }
  if (category && category !== 'All') {
    result = result.filter((i) => i.category && i.category.toLowerCase() === category.toLowerCase());
  }
  if (cafe && cafe !== 'All') {
    result = result.filter((i) => !i.cafes || (Array.isArray(i.cafes) && i.cafes.includes(cafe)));
  }
  return result;
}

export const itemsApi = {
  getItems: async (availableOnly = true, category = null, cafe = null) => {
    try {
      const firestoreItems = await fetchItemsFromFirestore();
      return filterItemsList(firestoreItems, availableOnly, category, cafe);
    } catch (e) {
      console.warn('Firestore getItems fallback:', e);
    }
    let url = `/items/?available_only=${availableOnly}`;
    if (category && category !== 'All') {
      url += `&category=${encodeURIComponent(category)}`;
    }
    if (cafe && cafe !== 'All') {
      url += `&cafe=${encodeURIComponent(cafe)}`;
    }
    return apiRequest(url, { method: 'GET' });
  },

  getCafes: async (includeDeleted = false) => {
    try {
      return await fetchCafesFromFirestore(includeDeleted);
    } catch (e) {
      console.warn('Firestore getCafes fallback:', e);
    }
    return apiRequest(`/cafes/${includeDeleted ? '?include_deleted=true' : ''}`, { method: 'GET' });
  },

  requestCafeDeletion: async (cafeName) => {
    try {
      await requestCafeDeletionInFirestore(cafeName);
    } catch {}
    return apiRequest('/cafes/request-deletion', {
      method: 'POST',
      body: JSON.stringify({ cafeName }),
    });
  },

  approveCafeDeletion: async (cafeName) => {
    try {
      await approveCafeDeletionInFirestore(cafeName);
    } catch {}
    return apiRequest('/cafes/approve-deletion', {
      method: 'POST',
      body: JSON.stringify({ cafeName }),
    });
  },

  rejectCafeDeletion: async (cafeName) => {
    try {
      await rejectCafeDeletionInFirestore(cafeName);
    } catch {}
    return apiRequest('/cafes/reject-deletion', {
      method: 'POST',
      body: JSON.stringify({ cafeName }),
    });
  },

  createCafe: async (cafeData) => {
    const savedCafe = await saveCafeToFirestore(cafeData);
    try {
      await apiRequest('/cafes/', {
        method: 'POST',
        body: JSON.stringify(savedCafe),
      });
    } catch {}
    return savedCafe;
  },

  getAllItemsAdmin: async () => {
    try {
      return await fetchItemsFromFirestore();
    } catch (e) {
      console.warn('Firestore getAllItemsAdmin fallback:', e);
    }
    return apiRequest('/items/all', { method: 'GET' });
  },

  toggleAvailability: async (itemId) => {
    const updated = await apiRequest(`/items/${itemId}/toggle-availability`, { method: 'PUT' });
    try {
      await saveItemToFirestore(updated);
    } catch (e) {
      console.warn('Firestore toggleAvailability sync warning:', e);
    }
    return updated;
  },

  restockItem: async (itemId, quantity) => {
    const updated = await apiRequest(`/items/${itemId}/restock`, {
      method: 'POST',
      body: JSON.stringify({ quantity: Number(quantity) }),
    });
    try {
      await saveItemToFirestore(updated);
    } catch (e) {
      console.warn('Firestore restockItem sync warning:', e);
    }
    return updated;
  },

  createItem: async (itemData) => {
    const created = await apiRequest('/items/', {
      method: 'POST',
      body: JSON.stringify(itemData),
    });
    try {
      await saveItemToFirestore(created);
    } catch (e) {
      console.warn('Firestore createItem sync warning:', e);
    }
    return created;
  },

  updateItem: async (itemId, itemData) => {
    const updated = await apiRequest(`/items/${itemId}`, {
      method: 'PUT',
      body: JSON.stringify(itemData),
    });
    try {
      await saveItemToFirestore(updated);
    } catch (e) {
      console.warn('Firestore updateItem sync warning:', e);
    }
    return updated;
  },

  deleteItem: async (itemId) => {
    const res = await apiRequest(`/items/${itemId}`, {
      method: 'DELETE',
    });
    await deleteItemFromFirestore(itemId);
    return res;
  },

  getCafeName: async () => {
    try {
      const res = await apiRequest('/settings/cafe-name', { method: 'GET' });
      return res?.name || 'Campus Cafe';
    } catch {
      return localStorage.getItem('campus_cafe_name') || 'Campus Cafe';
    }
  },

  updateCafeName: async (name) => {
    const cleanName = (name || 'Campus Cafe').trim();
    localStorage.setItem('campus_cafe_name', cleanName);
    try {
      const res = await apiRequest('/settings/cafe-name', {
        method: 'PUT',
        body: JSON.stringify({ name: cleanName }),
      });
      return res?.name || cleanName;
    } catch {
      return cleanName;
    }
  },
};
