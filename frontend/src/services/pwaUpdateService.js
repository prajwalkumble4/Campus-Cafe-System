import currentBuild from '../version.json';
import { db } from '../firebase/config';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';

// Global state for PWA Update lifecycle
let isCriticalOperationActive = false;
let pendingUpdateInfo = null;
let lastCheckTimestamp = null;
let swRegistration = null;
let isRefreshing = false;
const listeners = new Set();

export const CURRENT_BUILD_INFO = currentBuild;

/**
 * Notify all subscribers of update status changes
 */
const notifySubscribers = (status) => {
  listeners.forEach((cb) => {
    try {
      cb(status);
    } catch {
      // quiet fallback
    }
  });
};

export const subscribePwaStatus = (callback) => {
  listeners.add(callback);
  return () => listeners.delete(callback);
};

/**
 * Register / unregister critical operations (e.g. active payment, submitting orders)
 * Updates will be held safely until critical operations finish
 */
export const setCriticalOperation = (active) => {
  isCriticalOperationActive = Boolean(active);
  if (!isCriticalOperationActive && pendingUpdateInfo) {
    // Critical operation just completed and an update is pending -> safely apply now!
    applyPendingUpdate();
  }
};

export const isSafeToUpdate = () => {
  if (isCriticalOperationActive) return false;
  if (typeof document !== 'undefined') {
    const activeTag = document.activeElement?.tagName;
    if (activeTag && ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag)) {
      return false;
    }
  }
  return true;
};

/**
 * Safely applies an update by reloading the application once
 */
export const applyPendingUpdate = async () => {
  if (isRefreshing) return;
  if (!isSafeToUpdate()) {
    console.log('[PWA Update] Deferring update until active operation completes.');
    return;
  }

  // Ensure we have server version if available
  if (!pendingUpdateInfo) {
    try {
      pendingUpdateInfo = await fetchServerVersion();
    } catch {
      // quiet fallback
    }
  }

  const targetBuildId = pendingUpdateInfo?.buildId || `sw_${Date.now()}`;
  const attemptsKey = `pwa_update_attempts_${targetBuildId}`;
  const attempts = parseInt(sessionStorage.getItem(attemptsKey) || '0', 10);

  // Loop guard: allow up to 2 reload attempts per build in a session to recover from sticky caches
  if (attempts >= 2) {
    console.log('[PWA Update] Build already refreshed in this session. Skipping redundant reload.');
    return;
  }

  sessionStorage.setItem(attemptsKey, String(attempts + 1));
  isRefreshing = true;
  notifySubscribers({ state: 'APPLYING', buildId: targetBuildId });

  // Unregister service workers and purge all Cache Storage entries so mobile/desktop PWAs never serve stale HTML/JS
  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister().catch(() => {})));
    }
  } catch {
    // quiet fallback
  }

  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch {
    // quiet fallback
  }

  // Brief pause so user sees smooth transition
  setTimeout(() => {
    window.location.reload();
  }, 150);
};

/**
 * Fetch latest version metadata directly from server bypassing any cache
 */
export const fetchServerVersion = async () => {
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
    });
    if (!res.ok) return null;
    const data = await res.json();
    lastCheckTimestamp = new Date().toISOString();
    return data;
  } catch (err) {
    console.warn('[PWA Update] Could not fetch server version:', err);
    return null;
  }
};

/**
 * Checks if a newer release has been deployed
 */
export const checkForAppUpdate = async (options = { forceApplyIfSafe: true }) => {
  notifySubscribers({ state: 'CHECKING' });

  // 1. Trigger Service Worker update check
  if (swRegistration) {
    try {
      await swRegistration.update();
    } catch {
      // quiet fallback
    }
  }

  // 2. Fetch server version manifest
  const serverVersion = await fetchServerVersion();
  if (!serverVersion || !serverVersion.buildId) {
    notifySubscribers({ state: 'IDLE' });
    return false;
  }

  const hasNewerVersion = serverVersion.buildId !== CURRENT_BUILD_INFO.buildId;

  if (hasNewerVersion) {
    console.log(
      `[PWA Update] Newer release detected! Running: ${CURRENT_BUILD_INFO.buildId}, Server: ${serverVersion.buildId}`
    );
    pendingUpdateInfo = serverVersion;
    notifySubscribers({ state: 'UPDATE_AVAILABLE', serverVersion });

    // Inform waiting worker to activate
    if (swRegistration?.waiting) {
      swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
    }

    if (options.forceApplyIfSafe) {
      applyPendingUpdate();
    }
    return true;
  }

  notifySubscribers({ state: 'UP_TO_DATE', currentVersion: CURRENT_BUILD_INFO });
  return false;
};

/**
 * Initialize the complete PWA update engine
 */
export const initPwaUpdateEngine = () => {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    (window.location.protocol !== 'https:' &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1')
  ) {
    return;
  }

  // 1. Listen for Service Worker controllerchange
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    console.log('[PWA Update] New service worker took control.');
    applyPendingUpdate();
  });

  // 2. Register Service Worker & setup hooks immediately if document already loaded, else on window load
  const registerSwAndCheck = () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((reg) => {
        swRegistration = reg;
        console.log('[PWA Update] Service Worker registered with scope:', reg.scope);

        // Immediate check on app startup
        checkForAppUpdate({ forceApplyIfSafe: true });

        // Listen for when a new worker is installed
        reg.addEventListener('updatefound', () => {
          const installingWorker = reg.installing;
          if (!installingWorker) return;

          installingWorker.addEventListener('statechange', () => {
            if (installingWorker.state === 'installed') {
              if (navigator.serviceWorker.controller) {
                console.log('[PWA Update] New worker installed, instructing skipWaiting...');
                installingWorker.postMessage({ type: 'SKIP_WAITING' });
                checkForAppUpdate({ forceApplyIfSafe: true });
              }
            }
          });
        });

        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          checkForAppUpdate({ forceApplyIfSafe: true });
        }
      })
      .catch((err) => {
        console.warn('[PWA Update] Registration error:', err);
      });
  };

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    registerSwAndCheck();
  } else {
    window.addEventListener('load', registerSwAndCheck);
  }

  // 3. Cloud Firestore Real-Time Update Broadcast across ALL devices (Android, iOS, Desktop, PWA)
  try {
    const buildDocRef = doc(db, 'app_meta', 'latest_build');
    onSnapshot(
      buildDocRef,
      (snap) => {
        const remote = snap.exists() ? snap.data() : null;
        if (!remote || !remote.buildId) {
          setDoc(
            buildDocRef,
            {
              version: CURRENT_BUILD_INFO.version,
              buildId: CURRENT_BUILD_INFO.buildId,
              builtAt: CURRENT_BUILD_INFO.builtAt,
            },
            { merge: true }
          ).catch(() => {});
          return;
        }
        if (remote.buildId !== CURRENT_BUILD_INFO.buildId) {
          const remoteTime = new Date(remote.builtAt || 0).getTime();
          const localTime = new Date(CURRENT_BUILD_INFO.builtAt || 0).getTime();
          if (remoteTime > localTime) {
            checkForAppUpdate({ forceApplyIfSafe: true });
          } else if (localTime > remoteTime) {
            setDoc(
              buildDocRef,
              {
                version: CURRENT_BUILD_INFO.version,
                buildId: CURRENT_BUILD_INFO.buildId,
                builtAt: CURRENT_BUILD_INFO.builtAt,
              },
              { merge: true }
            ).catch(() => {});
          }
        }
      },
      () => {}
    );
  } catch {
    // quiet fallback
  }

  // 4. Check for updates on Foreground resume / Window focus (all platforms)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkForAppUpdate({ forceApplyIfSafe: true });
    }
  });

  window.addEventListener('focus', () => {
    checkForAppUpdate({ forceApplyIfSafe: true });
  });

  window.addEventListener('pageshow', () => {
    checkForAppUpdate({ forceApplyIfSafe: true });
  });

  // 5. Check for updates when network connectivity is restored
  window.addEventListener('online', () => {
    console.log('[PWA Update] Device reconnected online. Checking for releases...');
    checkForAppUpdate({ forceApplyIfSafe: true });
  });

  // 6. Periodic background check every 25 seconds
  setInterval(() => {
    checkForAppUpdate({ forceApplyIfSafe: true });
  }, 25 * 1000);
};

/**
 * Diagnostic utility for Administrators & Developers
 */
export const getPwaDiagnostics = async () => {
  let swState = 'none';
  let activeCacheKey = null;

  if (swRegistration) {
    if (swRegistration.active) swState = 'active';
    else if (swRegistration.waiting) swState = 'waiting';
    else if (swRegistration.installing) swState = 'installing';
  }

  try {
    if (typeof caches !== 'undefined') {
      const keys = await caches.keys();
      activeCacheKey = keys.join(', ') || 'No caches found';
    }
  } catch {
    activeCacheKey = 'Error reading CacheStorage';
  }

  const serverData = await fetchServerVersion();

  return {
    runningVersion: CURRENT_BUILD_INFO.version,
    runningBuildId: CURRENT_BUILD_INFO.buildId,
    runningBuiltAt: CURRENT_BUILD_INFO.builtAt,
    latestServerBuildId: serverData?.buildId || 'Unknown / Offline',
    latestServerVersion: serverData?.version || 'Unknown',
    swStatus: swState,
    activeCacheKeys: activeCacheKey,
    lastCheckTime: lastCheckTimestamp || 'Not yet checked',
    isSafeToUpdate: isSafeToUpdate(),
    hasPendingUpdate: Boolean(pendingUpdateInfo),
  };
};

if (typeof window !== 'undefined') {
  window.getPwaDiagnostics = getPwaDiagnostics;
  window.checkForAppUpdate = checkForAppUpdate;
}
