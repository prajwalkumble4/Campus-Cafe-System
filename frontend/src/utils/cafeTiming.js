// Cafe Operating Hours and Order Validation Engine
// Standard Academic Schedule:
// - Monday to Friday: 8:00 AM to 5:00 PM (08:00 – 17:00)
// - Saturday: 8:00 AM to 2:00 PM (08:00 – 14:00)
// - Sunday: Closed all day (College Holiday - No classes)
// Minimum Order Value: ₹50 per cafe for all students and faculties

export const MIN_ORDER_AMOUNT = 50;

/**
 * Format "HH:mm" (24h) to "h:mm A" (12h)
 */
export function formatTime12Hour(time24 = '08:00') {
  if (!time24 || !time24.includes(':')) return time24;
  const [hStr, mStr] = time24.split(':');
  let h = parseInt(hStr, 10);
  const m = parseInt(mStr || '0', 10);
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  const mFormatted = m < 10 ? `0${m}` : m;
  return m === 0 ? `${h}:00 ${ampm}` : `${h}:${mFormatted} ${ampm}`;
}

/**
 * Retrieves the timing configuration for a cafe
 */
export function getCafeTimingConfig(cafeOrName) {
  const cafeName = typeof cafeOrName === 'string' ? cafeOrName : cafeOrName?.name || 'Campus Cafe';
  const objConfig = cafeOrName && typeof cafeOrName === 'object' ? cafeOrName : {};

  // Check custom configuration set by owner in LocalStorage
  const stored = localStorage.getItem(`campus_cafe_timing_${cafeName}`);
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      if (parsed) {
        return {
          cafeName,
          weekdayOpen: parsed.weekdayOpen || parsed.openTime || objConfig.weekdayOpen || '08:00',
          weekdayClose: parsed.weekdayClose || parsed.closeTime || objConfig.weekdayClose || '17:00',
          saturdayOpen: parsed.saturdayOpen || objConfig.saturdayOpen || '08:00',
          saturdayClose: parsed.saturdayClose || objConfig.saturdayClose || '14:00',
          sundayClosed: true,
          providesBreakfast: true,
          manualStatus: parsed.manualStatus || null, // null | 'FORCE_OPEN' | 'FORCE_CLOSED'
          manualUpdatedDate: parsed.manualUpdatedDate || null,
        };
      }
    } catch (e) {
      console.warn('Failed to parse cafe timing config:', e);
    }
  }

  // Default Standard College Schedule:
  // Mon - Fri: 8:00 AM – 5:00 PM
  // Sat: 8:00 AM – 2:00 PM
  // Sun: Closed (Holiday)
  return {
    cafeName,
    weekdayOpen: objConfig.weekdayOpen || '08:00',
    weekdayClose: objConfig.weekdayClose || '17:00',
    saturdayOpen: objConfig.saturdayOpen || '08:00',
    saturdayClose: objConfig.saturdayClose || '14:00',
    sundayClosed: true,
    providesBreakfast: true,
    manualStatus: objConfig.manualStatus || null,
    manualUpdatedDate: objConfig.manualUpdatedDate || null,
  };
}

/**
 * Evaluates whether a cafe is open right now, returning Google-style status strings
 */
export function getCafeTimingStatus(cafeOrName, referenceDate = new Date()) {
  const config = getCafeTimingConfig(cafeOrName);
  const cafeName = config.cafeName;

  const now = referenceDate;
  const day = now.getDay(); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const isSunday = day === 0;
  const isSaturday = day === 6;

  let openTime = config.weekdayOpen || '08:00';
  let closeTime = config.weekdayClose || '17:00';

  if (isSaturday) {
    openTime = config.saturdayOpen || '08:00';
    closeTime = config.saturdayClose || '14:00';
  }

  const [openH, openM] = openTime.split(':').map((v) => parseInt(v, 10) || 0);
  const [closeH, closeM] = closeTime.split(':').map((v) => parseInt(v, 10) || 0);

  const openMinutes = openH * 60 + openM;
  const closeMinutes = closeH * 60 + closeM;

  let isWithinHours = false;
  if (!isSunday) {
    isWithinHours = currentMinutes >= openMinutes && currentMinutes < closeMinutes;
  }

  // Expire stale FORCE_OPEN overrides from previous days (or legacy entries without date)
  const todayYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const effectiveManualStatus =
    config.manualStatus === 'FORCE_OPEN' && config.manualUpdatedDate !== todayYmd
      ? null
      : config.manualStatus;

  let isOpen = isWithinHours;
  if (effectiveManualStatus === 'FORCE_OPEN') {
    isOpen = true;
  } else if (effectiveManualStatus === 'FORCE_CLOSED') {
    isOpen = false;
  }

  const open12 = formatTime12Hour(openTime);
  const close12 = formatTime12Hour(closeTime);
  const timingDisplay = 'Mon–Fri: 8:00 AM – 5:00 PM | Sat: 8:00 AM – 2:00 PM | Sun: Holiday';

  // Dynamic Google-Maps style status text
  let detailText = '';
  if (effectiveManualStatus === 'FORCE_OPEN') {
    detailText = 'Force Open • Counter Override Active';
  } else if (effectiveManualStatus === 'FORCE_CLOSED') {
    detailText = 'Force Closed • Kitchen Break';
  } else if (isSunday) {
    detailText = 'Sunday Holiday • Closed (No College)';
  } else if (isOpen) {
    detailText = `Open Now • Closes at ${close12}`;
  } else if (currentMinutes < openMinutes) {
    detailText = `Closed • Opens at ${open12}`;
  } else if (isSaturday) {
    detailText = 'Closed for the Day • Reopens Monday 8:00 AM';
  } else if (day === 5) {
    // Friday evening
    detailText = 'Closed for the Day • Opens Saturday 8:00 AM';
  } else {
    detailText = `Closed for the Day • Opens Tomorrow at 8:00 AM`;
  }

  return {
    cafeName,
    isOpen,
    isSunday,
    isSaturday,
    statusLabel: isOpen ? 'Open Now' : isSunday ? 'Sunday Holiday' : 'Closed',
    detailText,
    timingDisplay,
    openTime,
    closeTime,
    open12,
    close12,
    providesBreakfast: true,
    manualStatus: effectiveManualStatus,
    minOrderAmount: MIN_ORDER_AMOUNT,
  };
}

/**
 * Validates whether an order can be placed for a cafe
 */
export function validateOrderEligibility(cafeName, subtotal = 0) {
  const status = getCafeTimingStatus(cafeName);

  if (!status.isOpen) {
    let closedReason = `${cafeName} is currently closed. Operating hours are: Mon–Fri 8:00 AM – 5:00 PM, Sat 8:00 AM – 2:00 PM (Closed on Sundays).`;
    if (status.isSunday) {
      closedReason = `${cafeName} is closed today for Sunday College Holiday. Orders resume Monday at 8:00 AM.`;
    } else if (status.isSaturday && !status.isOpen) {
      closedReason = `${cafeName} operates 8:00 AM to 2:00 PM on Saturdays. Orders resume Monday at 8:00 AM.`;
    }

    return {
      allowed: false,
      code: 'CAFE_CLOSED',
      message: closedReason,
      status,
    };
  }

  if (Number(subtotal) < MIN_ORDER_AMOUNT) {
    const deficit = MIN_ORDER_AMOUNT - Number(subtotal);
    return {
      allowed: false,
      code: 'MIN_ORDER_NOT_MET',
      message: `Minimum order value is ₹${MIN_ORDER_AMOUNT} per cafe. Please add ₹${deficit.toFixed(
        0
      )} more to proceed with your order.`,
      status,
      deficit,
    };
  }

  return {
    allowed: true,
    code: 'OK',
    message: null,
    status,
  };
}

/**
 * Returns bulk OTP window state:
 * - 'UNLOCKED': 1 day before bulk_event_date OR on bulk_event_date (valid until day-end)
 * - 'LOCKED': 2+ days before bulk_event_date
 * - 'EXPIRED': after bulk_event_date has passed
 */
export function getBulkOtpState(bulkEventDateYmd) {
  if (!bulkEventDateYmd || typeof bulkEventDateYmd !== 'string') return 'UNLOCKED';
  const parts = bulkEventDateYmd.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return 'UNLOCKED';
  const [yr, mo, dy] = parts;
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const eventMidnight = new Date(yr, mo - 1, dy).getTime();
  const daysUntilEvent = Math.round((eventMidnight - todayMidnight) / (1000 * 60 * 60 * 24));
  if (daysUntilEvent < 0) return 'EXPIRED';
  if (daysUntilEvent <= 1) return 'UNLOCKED';
  return 'LOCKED';
}

/**
 * Bulk order OTP is unlocked ONLY from 1 day before the delivery/event date until day-end of the delivery date.
 */
export function isBulkOtpUnlocked(bulkEventDateYmd) {
  return getBulkOtpState(bulkEventDateYmd) === 'UNLOCKED';
}

/**
 * Returns formatted date label (1 day prior to bulk_event_date) when OTP unlocks.
 */
export function getBulkOtpUnlockDateLabel(bulkEventDateYmd) {
  if (!bulkEventDateYmd || typeof bulkEventDateYmd !== 'string') return '1 day before delivery';
  const parts = bulkEventDateYmd.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return '1 day before delivery';
  const [yr, mo, dy] = parts;
  const unlockDate = new Date(yr, mo - 1, dy - 1);
  return unlockDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}
