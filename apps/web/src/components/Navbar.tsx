import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  LogOut,
  Activity,
  School,
  Sun,
  Moon,
  Languages,
  Bell,
  Search,
  Globe,
  Menu,
  X,
  Crown,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiClient } from '../api/client';

export const Navbar: React.FC = () => {
  const navigate = useNavigate();
  const { theme, toggleTheme, locale, setLocale, t, user, setUser, globalSearch, setGlobalSearch, brandColor } = useApp();
  const [showNotifs, setShowNotifs] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);

  const handleLogout = async () => {
    try {
      const refreshToken = localStorage.getItem('swordnex_refresh_token');
      await apiClient.post('/auth/logout', { refreshToken }).catch(() => {});
    } finally {
      localStorage.removeItem('swordnex_token');
      localStorage.removeItem('swordnex_refresh_token');
      setUser(null);
      navigate('/login');
    }
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-3 shrink-0 group">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-lg group-hover:scale-105 transition-transform"
            style={{ background: `linear-gradient(135deg, ${brandColor}, #14b8a6)` }}
          >
            <School className="h-5 w-5" />
          </div>
          <div>
            <span className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-1.5">
              {user?.institution?.whiteLabelName || 'SwordNex'}{' '}
              <span className="text-emerald-600 dark:text-emerald-400">EduOS</span>
              <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                v2.0
              </span>
            </span>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 -mt-1 hidden sm:block">
              {t('brandSubtitle')}
            </p>
          </div>
        </Link>

        {user && (
          <div className="relative hidden lg:block flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder={t('searchPlaceholder')}
              aria-label="Global Search"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 py-1.5 pl-9 pr-3 text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        )}

        <nav className="hidden md:flex items-center gap-2">
          <button
            onClick={() => setLocale(locale === 'en' ? 'ta' : 'en')}
            title="Switch Language (English / தமிழ்)"
            className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/60 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-emerald-500/40 transition"
          >
            <Languages className="h-3.5 w-3.5 text-emerald-500" />
            <span>{locale === 'en' ? 'EN / தமிழ்' : 'தமிழ் / EN'}</span>
          </button>

          <button
            onClick={toggleTheme}
            aria-label="Toggle Theme"
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/60 p-1.5 text-slate-700 dark:text-slate-300 hover:border-emerald-500/40 transition"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-700" />}
          </button>

          <Link
            to="/portal"
            className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/60 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-emerald-500/40 transition"
          >
            <Globe className="h-3.5 w-3.5 text-teal-500" />
            <span>{t('publicPortals')}</span>
          </Link>

          <Link
            to="/health"
            className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/60 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-emerald-500/40 transition"
          >
            <Activity className="h-3.5 w-3.5 text-emerald-500" />
            <span>{t('systemHealth')}</span>
          </Link>

          {user ? (
            <div className="flex items-center gap-2 relative">
              <button
                onClick={() => setShowNotifs(!showNotifs)}
                aria-label="Notifications"
                className="relative rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/60 p-1.5 text-slate-700 dark:text-slate-300"
              >
                <Bell className="h-4 w-4" />
                <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-emerald-500" />
              </button>

              {showNotifs && (
                <div className="absolute right-0 top-11 w-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-2xl text-xs z-50">
                  <div className="font-semibold text-slate-900 dark:text-white mb-2 flex justify-between">
                    <span>{t('notifications')}</span>
                    <button onClick={() => setShowNotifs(false)} className="text-slate-400 hover:text-slate-600">×</button>
                  </div>
                  <div className="space-y-2 text-slate-600 dark:text-slate-300">
                    <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <p className="font-medium text-emerald-600 dark:text-emerald-400">Account Security</p>
                      <p className="text-[11px] mt-0.5">
                        MFA status: {user.mfaEnabled ? 'Active (TOTP Enabled)' : 'Setup Recommended for Privileged Roles'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {user.role === 'SUPER_ADMIN' && (
                <Link
                  to="/swordnex-hq"
                  className="flex items-center gap-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 px-2.5 py-1.5 text-xs font-semibold text-amber-600 dark:text-amber-300"
                >
                  <Crown className="h-3.5 w-3.5" />
                  <span>HQ</span>
                </Link>
              )}

              <Link
                to="/dashboard"
                className="flex items-center gap-1.5 rounded-lg bg-emerald-600/10 border border-emerald-500/30 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>{t('dashboard')}</span>
              </Link>

              <button
                onClick={handleLogout}
                className="flex items-center gap-1 rounded-lg border border-red-500/20 bg-red-500/10 px-2.5 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/20 transition"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{t('logout')}</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 transition"
              >
                {t('signIn')}
              </Link>
              <Link
                to="/register"
                className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-500 transition"
              >
                {t('onboardCampus')}
              </Link>
            </div>
          )}
        </nav>

        <button
          onClick={() => setMobileMenu(!mobileMenu)}
          className="md:hidden rounded-lg border border-slate-200 dark:border-slate-800 p-2 text-slate-700 dark:text-slate-200"
        >
          {mobileMenu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileMenu && (
        <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 space-y-2 text-xs">
          <div className="flex gap-2">
            <button onClick={toggleTheme} className="flex-1 py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-800 text-center">
              {theme === 'dark' ? t('themeLight') : t('themeDark')}
            </button>
            <button onClick={() => setLocale(locale === 'en' ? 'ta' : 'en')} className="flex-1 py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-800 text-center">
              {locale === 'en' ? 'தமிழ்' : 'English'}
            </button>
          </div>
          <Link to="/portal" onClick={() => setMobileMenu(false)} className="block py-2 px-3 rounded-lg bg-slate-100 dark:bg-slate-900">{t('publicPortals')}</Link>
          <Link to="/health" onClick={() => setMobileMenu(false)} className="block py-2 px-3 rounded-lg bg-slate-100 dark:bg-slate-900">{t('systemHealth')}</Link>
          {user ? (
            <>
              <Link to="/dashboard" onClick={() => setMobileMenu(false)} className="block py-2 px-3 rounded-lg bg-emerald-600 text-white">{t('dashboard')}</Link>
              <button onClick={handleLogout} className="w-full text-left py-2 px-3 rounded-lg bg-red-500/10 text-red-500">{t('logout')}</button>
            </>
          ) : (
            <>
              <Link to="/login" onClick={() => setMobileMenu(false)} className="block py-2 px-3 rounded-lg bg-slate-100 dark:bg-slate-900">{t('signIn')}</Link>
              <Link to="/register" onClick={() => setMobileMenu(false)} className="block py-2 px-3 rounded-lg bg-emerald-600 text-white">{t('onboardCampus')}</Link>
            </>
          )}
        </div>
      )}
    </header>
  );
};
