import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/themes.css'
import './styles/animations.css'
import App from './App.jsx'
import { initPwaUpdateEngine } from './services/pwaUpdateService'

// Handle Vite dynamic import & chunk loading errors seamlessly across deployments
window.addEventListener('vite:preloadError', (event) => {
  console.warn('[Vite Preload Error] Deployment update detected. Seamlessly refreshing application...');
  event.preventDefault();
  const lastReload = parseInt(sessionStorage.getItem('pwa_preload_reload') || '0', 10);
  const now = Date.now();
  if (now - lastReload > 8000) {
    sessionStorage.setItem('pwa_preload_reload', now.toString());
    window.location.reload();
  }
});

// Also catch uncaught chunk errors globally
window.addEventListener('error', (event) => {
  const msg = String(event?.message || '').toLowerCase();
  if (
    msg.includes('loading chunk') ||
    msg.includes('dynamically imported module') ||
    msg.includes("unexpected token '<'") ||
    msg.includes('failed to fetch dynamically imported')
  ) {
    console.warn('[Global Chunk Error] Stale asset detected:', event.message);
    const lastReload = parseInt(sessionStorage.getItem('pwa_chunk_error_reload') || '0', 10);
    const now = Date.now();
    if (now - lastReload > 8000) {
      sessionStorage.setItem('pwa_chunk_error_reload', now.toString());
      window.location.reload();
    }
  }
});

// Initialize Automatic PWA Self-Updating Engine across all installed devices
initPwaUpdateEngine();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
