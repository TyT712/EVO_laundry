import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './index.css';

if (import.meta.env.VITE_APP_TARGET === 'shipper' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/shipper-sw.js').catch((error) => {
      console.warn('Không thể đăng ký service worker EVO Shipper', error);
    });
  }, { once: true });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
