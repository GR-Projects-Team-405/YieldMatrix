import { useSyncExternalStore } from 'react';

const storageKey = 'yieldmatrix_theme';
const themeEvent = 'yieldmatrix:theme';
const isDark = () => document.documentElement.dataset.theme === 'dark';

function applyTheme(dark: boolean) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  window.dispatchEvent(new Event(themeEvent));
}

export function initializeTheme() {
  try { applyTheme(localStorage.getItem(storageKey) === 'dark'); }
  catch { applyTheme(false); }
  window.addEventListener('storage', (event) => {
    if (event.key === storageKey || event.key === null) applyTheme(event.newValue === 'dark');
  });
}

function subscribe(listener: () => void) {
  window.addEventListener(themeEvent, listener);
  return () => window.removeEventListener(themeEvent, listener);
}

export function useTheme() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  function toggleTheme() {
    const next = !isDark();
    applyTheme(next);
    try { localStorage.setItem(storageKey, next ? 'dark' : 'light'); }
    catch { /* The active tab can still switch themes. */ }
  }
  return { dark, toggleTheme };
}
