import { handleOfflineRequest } from './offlineStore';

const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  (typeof window !== 'undefined' && window.location.port === '5173'
    ? 'http://localhost:8000'
    : '');

export async function apiRequest(endpoint, options = {}) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('campus_cafe_token') : null;
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const enhancedOptions = {
    ...options,
    headers,
  };

  // 1. Direct offline mode if running from file://, force-offline is active, or static hosting without separate backend
  const isFile = typeof window !== 'undefined' && window.location.protocol === 'file:';
  const isForceOffline = typeof window !== 'undefined' && localStorage.getItem('campus_cafe_force_offline') === 'true';

  // If there is no custom API backend URL configured and not running on local dev port 5173,
  // all database and auth operations run seamlessly via the robust offline engine & Firestore
  if (isFile || isForceOffline || !API_BASE_URL) {
    return handleOfflineRequest(endpoint, enhancedOptions);
  }

  try {
    // 1.5s timeout controller to fail-fast and fallback to offline store if server is off
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 1500);

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
      signal: options.signal || controller.signal,
    }).finally(() => clearTimeout(timeoutId));

    const contentType = response.headers.get('content-type') || '';
    // If Firebase Hosting returned the HTML fallback page or 404/405 for an API endpoint
    if (contentType.includes('text/html') || response.status === 404 || response.status === 405) {
      return handleOfflineRequest(endpoint, enhancedOptions);
    }

    let data = null;
    try {
      data = await response.json();
    } catch {
      return handleOfflineRequest(endpoint, enhancedOptions);
    }

    if (!response.ok || data === null) {
      const errorMsg = data?.detail || data?.message || 'Something went wrong';
      const error = new Error(errorMsg);
      error.status = response.status;
      error.data = data;
      throw error;
    }

    return data;
  } catch (networkOrApiError) {
    // If it's an HTTP 4xx/5xx API error from a live server (and not a 404/405/HTML), rethrow only if server responded with valid JSON
    if (networkOrApiError.status && networkOrApiError.status !== 404 && networkOrApiError.status !== 405) {
      if (API_BASE_URL) {
        throw networkOrApiError;
      }
    }

    // Network failure, aborted timeout, server not running -> seamlessly fallback to offline engine
    return handleOfflineRequest(endpoint, enhancedOptions);
  }
}

export default apiRequest;
