import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './index.css';

// Register Service Worker for offline PWA support (iPhone Safari + Web)
if (!Capacitor.isNativePlatform()) {
  registerSW({ immediate: true });
} else {
  void StatusBar.setBackgroundColor({ color: '#8B1E24' }).catch(() => {});
  void StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
