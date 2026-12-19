import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const userAgent = navigator.userAgent;
const isIOSDevice = /iPad|iPhone|iPod/.test(userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroidDevice = /Android/i.test(userAgent);
document.documentElement.classList.toggle('ios-touch-device', isIOSDevice);
document.documentElement.classList.toggle('mobile-touch-device', isIOSDevice || isAndroidDevice);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    const path = window.location.pathname;
    const scope = path.startsWith('/admin') ? '/admin/' : path.startsWith('/member') || path.startsWith('/evaluator') ? '/member/' : '/';
    void navigator.serviceWorker.register('/sw.js', { scope }).catch((error: unknown) => {
      console.warn('Service Worker registration failed.', error);
    });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
