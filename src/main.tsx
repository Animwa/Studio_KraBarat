import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Registrasi Service Worker PWA tanpa memunculkan UI/prompt install apa pun
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Abaikan kegagalan registrasi SW agar aplikasi tetap berjalan normal
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
