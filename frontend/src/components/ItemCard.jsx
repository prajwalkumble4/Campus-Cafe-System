import React, { useState } from 'react';
import { Plus, Minus, Flame, Package, Lock } from 'lucide-react';
import { useCart } from '../context/CartContext';

export default function ItemCard({
  item,
  restaurantName = null,
  isCafeClosed = false,
  isOutsideZone = false,
}) {
  const { cartItems, addToCart, updateQuantity } = useCart();
  const [imgError, setImgError] = useState(false);

  const cartItem = cartItems.find((i) => i.id === item.id);
  const quantity = cartItem ? cartItem.quantity : 0;

  const stock = item.stock_quantity !== undefined ? Number(item.stock_quantity) : 50;
  const isItemAvailable = Boolean(item.is_available) && stock > 0;
  
  // Can order only if item is in stock, cafe is open, and user is within 1 km campus zone
  const canOrder = isItemAvailable && !isCafeClosed && !isOutsideZone;
  const isLowStock = canOrder && stock <= 5;
  const isMaxReached = quantity >= stock;

  const resolvedRestaurant = restaurantName || (Array.isArray(item.cafes) && item.cafes[0]) || 'Campus Cafe';

  const handleAdd = () => {
    if (!canOrder) return;
    addToCart(item, 1, resolvedRestaurant);
  };

  const fallbackImage = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80';

  return (
    <div
      className={`group relative interactive-card rounded-2xl overflow-hidden flex flex-col ${
        canOrder && quantity > 0 ? 'is-selected' : ''
      } ${!canOrder ? 'opacity-65 grayscale select-none' : ''}`}
    >
      {/* Item Image with Category Badge & Availability Indicator */}
      <div className="relative h-32 sm:h-36 w-full bg-[#F4F0E6] dark:bg-[#0D211B] overflow-hidden">
        <img
          src={imgError || !item.image_url ? fallbackImage : item.image_url}
          alt={item.name}
          onError={() => setImgError(true)}
          className={`w-full h-full object-cover transition-transform duration-300 ${
            canOrder ? 'group-hover:scale-105' : 'filter grayscale'
          }`}
          loading="lazy"
        />

        <div className="absolute top-2 left-2 flex flex-wrap gap-1 items-center">
          <span className="px-2 py-0.5 text-[10px] font-black tracking-wider uppercase bg-[#1B2420]/80 backdrop-blur-md text-[#FAF8F2] rounded-full shadow-2xs">
            {item.category}
          </span>

          {/* Prepared Live Tag - Only shown when active */}
          {item.is_freshly_prepared && canOrder && (
            <span className="px-2 py-0.5 text-[9.5px] font-black tracking-wide bg-[#D97852] text-white rounded-full shadow-2xs flex items-center gap-1">
              <Flame className="w-2.5 h-2.5 fill-amber-200 text-amber-200" />
              <span>Prepared Live</span>
            </span>
          )}
        </div>

        {/* Live Counter Stock Badge: Only shown when CAN order (hidden when closed/unavailable like Zomato) */}
        <div className="absolute top-2 right-2">
          {canOrder ? (
            stock > 10 ? (
              <div className="px-2 py-0.5 text-[10px] font-black tracking-wide rounded-full bg-[#123B32]/90 text-[#C6E56B] shadow-md flex items-center gap-1 backdrop-blur-xs border border-[#C6E56B]/30">
                <span className="w-1.5 h-1.5 rounded-full bg-[#C6E56B] animate-pulse"></span>
                <span>{stock} in Counter</span>
              </div>
            ) : (
              <div className="px-2 py-0.5 text-[10px] font-black tracking-wide rounded-full bg-[#D97852] text-white shadow-md flex items-center gap-1 backdrop-blur-xs animate-bounce">
                <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
                <span>Only {stock} Left!</span>
              </div>
            )
          ) : (
            <div className="px-2 py-0.5 text-[10px] font-black tracking-wide rounded-full bg-[#1B2420]/85 text-white/90 shadow-md backdrop-blur-xs border border-white/10 flex items-center gap-1">
              <Lock className="w-2.5 h-2.5 text-[#C6E56B]" />
              <span>{isCafeClosed ? 'Cafe Closed' : isOutsideZone ? 'Outside 1km' : 'Unavailable'}</span>
            </div>
          )}
        </div>

        {/* Overlay when item is not orderable */}
        {!canOrder && (
          <div className="absolute inset-0 bg-[#091A16]/65 backdrop-blur-[2px] flex items-center justify-center p-2 text-center">
            <span className="bg-[#123B32]/95 border border-white/20 text-[#FAF8F2] font-black text-[10.5px] sm:text-xs px-2.5 py-1 rounded-full uppercase tracking-wider shadow-md flex items-center gap-1">
              <Lock className="w-3 h-3 text-[#C6E56B]" />
              <span>
                {isOutsideZone
                  ? 'Outside Campus Perimeter'
                  : isCafeClosed
                  ? 'Cafe Closed'
                  : 'Out of Stock'}
              </span>
            </span>
          </div>
        )}
      </div>

      {/* Item Info & Actions */}
      <div className="p-3 sm:p-3.5 flex-1 flex flex-col justify-between">
        <div>
          {/* Food Classification (Veg / Non-Veg Indicator) */}
          <div className="flex items-center gap-1.5 mb-1">
            {item.is_veg === true ? (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-500/40 text-[9.5px] font-black text-emerald-700 dark:text-emerald-300">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                <span>Veg</span>
              </span>
            ) : item.is_veg === false ? (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-md bg-rose-50 dark:bg-rose-950/60 border border-rose-500/40 text-[9.5px] font-black text-rose-700 dark:text-rose-300">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-600"></span>
                <span>Non-Veg</span>
              </span>
            ) : null}
            <span className="text-[10px] text-[#647369] dark:text-[#9BB2A6] font-medium">• {item.category}</span>
          </div>

          <h3 className="font-black text-[#1B2420] dark:text-[#FAF8F2] text-sm leading-snug line-clamp-1 group-hover:text-[#176B50] dark:group-hover:text-[#C6E56B] transition-colors">
            {item.name}
          </h3>

          {/* Meter: Only show live counter status when orderable. Hide live count when closed/unavailable */}
          <div className="mt-1.5 flex items-center justify-between text-[10.5px]">
            <span className="font-bold flex items-center gap-1">
              <Package className="w-3 h-3 text-[#176B50] dark:text-[#C6E56B]" />
              {canOrder ? (
                <span
                  className={
                    isLowStock
                      ? 'text-amber-600 dark:text-amber-400 font-black'
                      : 'text-[#647369] dark:text-[#9BB2A6] font-bold'
                  }
                >
                  {stock} Units in Counter
                </span>
              ) : (
                <span className="text-[#647369] dark:text-[#9BB2A6] font-medium italic">
                  {isCafeClosed
                    ? 'Ordering paused while cafe is closed'
                    : isOutsideZone
                    ? 'Orders restricted to 1 km campus zone'
                    : 'Currently unavailable for orders'}
                </span>
              )}
            </span>
            {canOrder && quantity > 0 && (
              <span className="text-[9.5px] font-black text-[#123B32] dark:text-[#C6E56B] bg-[#C6E56B]/40 dark:bg-[#176B50]/40 px-1.5 py-0.5 rounded-full">
                {quantity} in cart
              </span>
            )}
          </div>
        </div>

        {/* Footer: Price and Order Action */}
        <div className="mt-3 flex items-center justify-between pt-2.5 border-t border-[#F1EDE2] dark:border-[#1E4338]">
          <div>
            <span className="text-[9.5px] font-extrabold text-[#647369] dark:text-[#9BB2A6] uppercase tracking-wider block">
              Price
            </span>
            {/* HIDE PRICE when item is not available to order as requested in Point 2 */}
            {canOrder ? (
              <div className="text-base sm:text-lg font-bold text-[#18181B] dark:text-[#FAF8F5] tabular-nums">
                ₹{Number(item.price).toFixed(0)}
              </div>
            ) : (
              <div className="text-[10.5px] font-semibold text-[#52525B] dark:text-[#A1A1AA] italic mt-0.5 flex items-center gap-1">
                <Lock className="w-3 h-3 text-[#D95D24]" />
                <span>{isOutsideZone ? 'Unavailable (Outside 1km)' : isCafeClosed ? 'Cafe Closed' : 'Unavailable'}</span>
              </div>
            )}
          </div>

          {/* Cart Quantity Action Controls */}
          {canOrder ? (
            quantity > 0 ? (
              <div className="flex items-center gap-1 bg-[#EFECE6] dark:bg-[#232329] border border-[#D4D4D8] dark:border-white/15 p-0.5 rounded-[10px]">
                <button
                  type="button"
                  onClick={() => updateQuantity(item.id, quantity - 1)}
                  className="w-7 h-7 rounded-lg bg-white dark:bg-[#1A1A1F] text-[#D95D24] hover:bg-[#D95D24] hover:text-white flex items-center justify-center transition-all duration-150 shadow-2xs active:scale-90 cursor-pointer"
                  aria-label={`Decrease quantity of ${item.name}`}
                >
                  <Minus className="w-3.5 h-3.5 stroke-[2.5]" />
                </button>
                <span
                  className="w-6 text-center text-xs font-bold text-[#18181B] dark:text-[#FAF8F5] tabular-nums select-none"
                  aria-label={`Current quantity: ${quantity}`}
                >
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (!isMaxReached) {
                      handleAdd();
                    }
                  }}
                  disabled={isMaxReached}
                  className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-150 shadow-2xs active:scale-90 ${
                    isMaxReached
                      ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                      : 'btn-primary-brand cursor-pointer'
                  }`}
                  aria-label={`Increase quantity of ${item.name}`}
                  title={isMaxReached ? `Maximum available stock (${stock}) reached` : 'Increase quantity'}
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleAdd}
                className="btn-primary-brand flex items-center gap-1 px-3.5 py-1.5 min-h-[34px] rounded-[10px] font-semibold text-xs shadow-xs cursor-pointer"
                aria-label={`Add ${item.name} to cart for ₹${Number(item.price).toFixed(0)}`}
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Add</span>
              </button>
            )
          ) : (
            <div className="px-2.5 py-1 rounded-lg bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/10 text-[11px] font-bold text-[#647369] dark:text-[#9BB2A6] italic pointer-events-none flex items-center gap-1">
              <Lock className="w-3 h-3 text-[#176B50] dark:text-[#C6E56B]" />
              <span>{isOutsideZone ? 'Outside 1km' : isCafeClosed ? 'Closed' : 'Unavailable'}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
