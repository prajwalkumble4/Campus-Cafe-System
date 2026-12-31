import React, { createContext, useContext, useState, useEffect } from 'react';

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const [cartItems, setCartItems] = useState(() => {
    try {
      const saved = localStorage.getItem('campus_cafe_cart');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [activeRestaurant, setActiveRestaurant] = useState(() => {
    return localStorage.getItem('campus_cafe_cart_restaurant') || null;
  });

  const [restaurantConflict, setRestaurantConflict] = useState(null);
  const [isCartOpen, setIsCartOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem('campus_cafe_cart', JSON.stringify(cartItems));
      if (cartItems.length === 0) {
        localStorage.removeItem('campus_cafe_cart_restaurant');
        setActiveRestaurant(null);
      } else if (activeRestaurant) {
        localStorage.setItem('campus_cafe_cart_restaurant', activeRestaurant);
      }
    } catch (e) {
      console.error('Error saving cart to localStorage:', e);
    }
  }, [cartItems, activeRestaurant]);

  const addToCart = (item, addQty = 1, itemRestaurant = null) => {
    const maxStock = item.stock_quantity !== undefined ? Number(item.stock_quantity) : 999;
    if (maxStock <= 0) return;

    const targetRestaurant = itemRestaurant || (Array.isArray(item.cafes) && item.cafes[0]) || 'Campus Cafe';

    // Multi-Restaurant Cart Check:
    // If cart has items from restaurant A and user tries adding from restaurant B, trigger conflict dialog
    if (cartItems.length > 0 && activeRestaurant && activeRestaurant !== targetRestaurant) {
      setRestaurantConflict({
        currentRestaurant: activeRestaurant,
        newRestaurant: targetRestaurant,
        pendingItem: item,
        pendingQty: addQty,
      });
      return false;
    }

    setActiveRestaurant(targetRestaurant);

    setCartItems((prev) => {
      const existing = prev.find((i) => i.id === item.id);
      if (existing) {
        const nextQty = Math.min(existing.quantity + addQty, maxStock);
        return prev.map((i) =>
          i.id === item.id ? { ...i, ...item, restaurant: targetRestaurant, quantity: nextQty } : i
        );
      }
      return [...prev, { ...item, restaurant: targetRestaurant, quantity: Math.min(addQty, maxStock) }];
    });

    return true;
  };

  const resolveConflictAndReplace = () => {
    if (!restaurantConflict) return;
    const { newRestaurant, pendingItem, pendingQty } = restaurantConflict;
    setCartItems([{ ...pendingItem, restaurant: newRestaurant, quantity: pendingQty }]);
    setActiveRestaurant(newRestaurant);
    setRestaurantConflict(null);
  };

  const dismissConflict = () => {
    setRestaurantConflict(null);
  };

  const updateQuantity = (itemId, quantity) => {
    if (quantity <= 0) {
      removeFromCart(itemId);
      return;
    }
    setCartItems((prev) =>
      prev.map((i) => {
        if (i.id === itemId) {
          const maxStock = i.stock_quantity !== undefined ? Number(i.stock_quantity) : 999;
          return { ...i, quantity: Math.min(quantity, maxStock) };
        }
        return i;
      })
    );
  };

  const removeFromCart = (itemId) => {
    setCartItems((prev) => prev.filter((i) => i.id !== itemId));
  };

  const clearCart = () => {
    setCartItems([]);
  };

  // Synchronize cart items with fresh live counter stock
  const syncCartWithStock = (freshItems) => {
    if (!Array.isArray(freshItems) || freshItems.length === 0) return;
    setCartItems((prev) => {
      let changed = false;
      const next = prev
        .map((cartItem) => {
          const fresh = freshItems.find((fi) => fi.id === cartItem.id);
          if (fresh && fresh.stock_quantity !== undefined) {
            const freshStock = Number(fresh.stock_quantity);
            const freshAvailable = Boolean(fresh.is_available) && freshStock > 0;
            const cappedQty = freshStock <= 0 ? 0 : Math.min(cartItem.quantity, freshStock);
            if (
              cartItem.stock_quantity !== freshStock ||
              cartItem.is_available !== freshAvailable ||
              cartItem.quantity !== cappedQty
            ) {
              changed = true;
              return {
                ...cartItem,
                stock_quantity: freshStock,
                is_available: freshAvailable,
                quantity: cappedQty,
              };
            }
          }
          return cartItem;
        })
        .filter((i) => i.quantity > 0);

      return changed ? next : prev;
    });
  };

  useEffect(() => {
    const handleStorageUpdate = (e) => {
      const changedKey = e?.detail?.key || e?.key;
      // Strictly ignore events that are not related to items stock
      if (changedKey !== 'campus_cafe_offline_items') {
        return;
      }
      try {
        const raw = localStorage.getItem('campus_cafe_offline_items');
        if (raw) {
          const freshItems = JSON.parse(raw);
          if (Array.isArray(freshItems)) {
            syncCartWithStock(freshItems);
          }
        }
      } catch (err) {
        console.warn('Cart stock auto-sync error:', err);
      }
    };

    window.addEventListener('storage', handleStorageUpdate);
    window.addEventListener('campus_cafe_storage_sync', handleStorageUpdate);

    return () => {
      window.removeEventListener('storage', handleStorageUpdate);
      window.removeEventListener('campus_cafe_storage_sync', handleStorageUpdate);
    };
  }, []);

  const safeCart = Array.isArray(cartItems) ? cartItems : [];
  const totalItemsCount = safeCart.reduce((sum, item) => sum + (Number(item?.quantity) || 0), 0);
  const cartSubtotal = safeCart.reduce(
    (sum, item) => sum + (Number(item?.price) || 0) * (Number(item?.quantity) || 0),
    0
  );
  // Zero surprise checkout fees: All regular student/faculty menu prices are 100% tax-inclusive
  const cartTax = 0;
  // Internal statutory tax breakdown (5% GST: CGST 2.5% + SGST 2.5% calculated from gross inclusive amount)
  const cartInclusiveTax = Number(((cartSubtotal * 5) / 105).toFixed(2));
  const cartTotal = Number(cartSubtotal.toFixed(2));

  return (
    <CartContext.Provider
      value={{
        cartItems,
        activeRestaurant,
        restaurantConflict,
        resolveConflictAndReplace,
        dismissConflict,
        isCartOpen,
        setIsCartOpen,
        addToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
        syncCartWithStock,
        totalItemsCount,
        cartSubtotal,
        cartTax,
        cartInclusiveTax,
        cartTotal,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}
