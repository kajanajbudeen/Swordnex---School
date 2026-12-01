import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ShieldCheck, Mail, Lock, ArrowRight, AlertCircle, Loader2, KeyRound } from 'lucide-react';
import { apiClient } from '../api/client';
import { useApp } from '../context/AppContext';

export const Login: React.FC = () => {
  const navigate = useNavigate();
  const { t, setUser } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const response = await apiClient.post('/auth/login', {
        email,
        password,
        ...(mfaCode ? { mfaCode } : {}),
      });

      if (response.data?.mfaRequired || response.data?.data?.mfaRequired) {
        setMfaRequired(true);
        setLoading(false);
        return;
      }

      if (response.data?.data?.accessToken) {
        localStorage.setItem('swordnex_token', response.data.data.accessToken);
        if (response.data.data.refreshToken) {
          localStorage.setItem('swordnex_refresh_token', response.data.data.refreshToken);
        }
        setUser(response.data.data.user);
        if (response.data.data.user?.role === 'SUPER_ADMIN') {
          navigate('/swordnex-hq');
        } else {
          navigate('/dashboard');
        }
      } else {
        setError('Authentication response did not return an access token.');
      }
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          'Authentication failed. Verify your credentials and ensure the backend API is running.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-8 shadow-2xl">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-400 text-white shadow-lg shadow-emerald-500/20">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t('loginTitle')}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t('loginSubtitle')}
          </p>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form className="space-y-4" onSubmit={handleSubmit}>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('emailLabel')}</label>
            <div className="relative mt-1">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-2.5 pl-10 pr-3 text-sm text-slate-900 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
                placeholder="name@institution.edu"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('passwordLabel')}</label>
              <Link to="/forgot-password" className="text-[11px] text-emerald-600 dark:text-emerald-400 hover:underline">
                {t('forgotPassword')}
              </Link>
            </div>
            <div className="relative mt-1">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-2.5 pl-10 pr-3 text-sm text-slate-900 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
                placeholder="Enter your password"
              />
            </div>
          </div>

          {mfaRequired && (
            <div>
              <label className="block text-xs font-medium text-amber-600 dark:text-amber-400">{t('mfaLabel')}</label>
              <div className="relative mt-1">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-500" />
                <input
                  type="text"
                  required
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  className="w-full rounded-lg border border-amber-500/40 bg-slate-50 dark:bg-slate-950 py-2.5 pl-10 pr-3 text-sm text-slate-900 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
                  placeholder="6-digit authenticator code"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-600/30 hover:bg-emerald-500 disabled:opacity-50 transition"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Authenticating...</span>
              </>
            ) : (
              <>
                <span>{t('signIn')}</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800">
          <Link to="/register" className="text-emerald-600 dark:text-emerald-400 hover:underline">
            Register new institution
          </Link>
          <Link to="/accept-invite" className="text-teal-600 dark:text-teal-400 hover:underline">
            Accept invitation
          </Link>
        </div>
      </div>
    </div>
  );
};
