import React, { createContext, useContext, useEffect, useState } from 'react';
import { Locale, TRANSLATIONS } from '../i18n/translations';

interface AppContextType {
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  locale: Locale;
  setLocale: (loc: Locale) => void;
  t: (key: string) => string;
  user: any;
  setUser: (u: any) => void;
  globalSearch: string;
  setGlobalSearch: (s: string) => void;
  brandColor: string;
}

const AppContext = createContext<AppContextType>({} as any);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return (localStorage.getItem('swordnex_theme') as 'dark' | 'light') || 'dark';
  });

  const [locale, setLocaleState] = useState<Locale>(() => {
    return (localStorage.getItem('swordnex_locale') as Locale) || 'en';
  });

  const [user, setUserState] = useState<any>(() => {
    try {
      const raw = localStorage.getItem('swordnex_user');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const [globalSearch, setGlobalSearch] = useState('');

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('swordnex_theme', theme);
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  const setLocale = (loc: Locale) => {
    setLocaleState(loc);
    localStorage.setItem('swordnex_locale', loc);
    if (typeof document !== 'undefined') {
      document.documentElement.dir = loc === 'ar' || loc === 'ur' ? 'rtl' : 'ltr';
      document.documentElement.lang = loc;
    }
  };

  const setUser = (u: any) => {
    const prevId = user?.id;
    setUserState(u);
    if (u) {
      localStorage.setItem('swordnex_user', JSON.stringify(u));
      if (prevId && prevId !== u.id) {
        setGlobalSearch('');
        if (typeof navigator !== 'undefined' && navigator.serviceWorker?.controller) {
          navigator.serviceWorker.controller.postMessage({ type: 'PURGE_USER_CACHE' });
        }
      }
    } else {
      localStorage.removeItem('swordnex_user');
      localStorage.removeItem('swordnex_token');
      localStorage.removeItem('swordnex_access_token');
      localStorage.removeItem('swordnex_refresh_token');
      setGlobalSearch('');
      if (typeof navigator !== 'undefined' && navigator.serviceWorker?.controller) {
        navigator.serviceWorker.controller.postMessage({ type: 'PURGE_USER_CACHE' });
      }
      if (typeof window !== 'undefined' && 'caches' in window) {
        window.caches.keys().then((keys) => keys.forEach((k) => window.caches.delete(k))).catch(() => undefined);
      }
    }
  };

  const t = (key: string) => TRANSLATIONS[locale]?.[key] || TRANSLATIONS.en[key] || key;

  const brandColor = user?.institution?.primaryColor || '#10b981';

  return (
    <AppContext.Provider
      value={{ theme, toggleTheme, locale, setLocale, t, user, setUser, globalSearch, setGlobalSearch, brandColor }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => useContext(AppContext);
