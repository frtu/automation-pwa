import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './styles/app.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // Registration fails without HTTPS. The app works the same, except for starting offline.
  navigator.serviceWorker.register('/sw.js').catch(() => undefined);
}
