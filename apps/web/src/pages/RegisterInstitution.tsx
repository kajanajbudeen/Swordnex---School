import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Building, CheckCircle2, AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
import { apiClient } from '../api/client';

export const RegisterInstitution: React.FC = () => {
  const [form, setForm] = useState({
    institutionName: '',
    institutionCode: '',
    slug: '',
    category: 'SCHOOL',
    type: 'CBSE_SCHOOL',
    boardType: 'CBSE',
    adminFirstName: '',
    adminLastName: '',
    adminEmail: '',
    adminPassword: '',
    phone: '',
    city: '',
    state: 'Tamil Nadu',
    address: '',
    planCode: 'GROWTH',
    billingCycle: 'MONTHLY',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<'form' | 'verify' | 'complete'>('form');
  const [verifyToken, setVerifyToken] = useState('');
  const [onboardingResult, setOnboardingResult] = useState<any>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await apiClient.post('/institutions/onboarding/register', form);
      setOnboardingResult(res.data?.data);
      if (res.data?.data?.devVerificationToken) {
        setVerifyToken(res.data.data.devVerificationToken);
      }
      setStep('verify');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Registration failed. Check all fields.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await apiClient.post('/auth/verify-email', { token: verifyToken });
      setStep('complete');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Email verification failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-6 sm:p-8 shadow-2xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-400 text-white shadow-lg">
            <Building className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Institution Onboarding Journey</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Registration → Email Verification → Plan Selection → Verification → Academic Setup
            </p>
          </div>
        </div>

        {/* Step Indicator */}
        <div className="grid grid-cols-3 gap-2 mb-6 text-[11px] font-medium">
          <div className={`p-2 rounded-lg text-center border ${step === 'form' ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'border-slate-200 dark:border-slate-800 text-slate-400'}`}>
            1. Institution & Plan
          </div>
          <div className={`p-2 rounded-lg text-center border ${step === 'verify' ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'border-slate-200 dark:border-slate-800 text-slate-400'}`}>
            2. Email Verification
          </div>
          <div className={`p-2 rounded-lg text-center border ${step === 'complete' ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'border-slate-200 dark:border-slate-800 text-slate-400'}`}>
            3. Ready for Setup
          </div>
        </div>

        {error && (
          <div className="mb-5 flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-500">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{Array.isArray(error) ? error.join(', ') : error}</span>
          </div>
        )}

        {step === 'form' && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium">Institution Name</label>
                <input
                  type="text"
                  required
                  value={form.institutionName}
                  onChange={(e) => setForm({ ...form, institutionName: e.target.value })}
                  placeholder="e.g. Bharathi Vidyalaya Matric School"
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium">Institution Code</label>
                <input
                  type="text"
                  required
                  value={form.institutionCode}
                  onChange={(e) => setForm({ ...form, institutionCode: e.target.value.toUpperCase() })}
                  placeholder="BVM-TN-01"
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm uppercase"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium">Public Portal Slug</label>
                <input
                  type="text"
                  required
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })}
                  placeholder="bharathi-vidyalaya"
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium">Category</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="SCHOOL">K-12 School</option>
                  <option value="COLLEGE">College / University</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium">Type & Board</label>
                <select
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="CBSE_SCHOOL">CBSE School</option>
                  <option value="MATRICULATION_SCHOOL">TN Matriculation School</option>
                  <option value="STATE_BOARD_SCHOOL">State Board School</option>
                  <option value="ICSE_SCHOOL">ICSE School</option>
                  <option value="ARTS_SCIENCE_COLLEGE">Arts & Science College</option>
                  <option value="ENGINEERING_COLLEGE">Engineering College</option>
                  <option value="UNIVERSITY">University</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium">Admin First Name</label>
                <input
                  type="text"
                  required
                  value={form.adminFirstName}
                  onChange={(e) => setForm({ ...form, adminFirstName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium">Admin Last Name</label>
                <input
                  type="text"
                  required
                  value={form.adminLastName}
                  onChange={(e) => setForm({ ...form, adminLastName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium">Official Admin Email</label>
                <input
                  type="email"
                  required
                  value={form.adminEmail}
                  onChange={(e) => setForm({ ...form, adminEmail: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium">Admin Password (min 10 chars)</label>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={form.adminPassword}
                  onChange={(e) => setForm({ ...form, adminPassword: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium">Phone</label>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium">City</label>
                <input
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium">SaaS Plan (14-Day Free Trial)</label>
                <select
                  value={form.planCode}
                  onChange={(e) => setForm({ ...form, planCode: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="STARTER">Starter Campus (₹4,999/mo)</option>
                  <option value="GROWTH">Growth Institution (₹12,999/mo)</option>
                  <option value="ENTERPRISE">Enterprise University (₹29,999/mo)</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>Create Institution & Start 14-Day Trial</span>}
            </button>
          </form>
        )}

        {step === 'verify' && (
          <form onSubmit={handleVerifyEmail} className="space-y-4">
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-xs space-y-1">
              <p className="font-semibold text-emerald-600 dark:text-emerald-400">Institution Tenant Created</p>
              <p>Portal URL: <span className="font-mono">/portal/{onboardingResult?.portalSlug}</span></p>
              <p>Verification Status: <span className="font-semibold">Pending Email & SwordNex Review</span></p>
            </div>

            <div>
              <label className="block text-xs font-medium">Email Verification Token</label>
              <input
                type="text"
                required
                value={verifyToken}
                onChange={(e) => setVerifyToken(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white"
            >
              Verify Admin Email Address
            </button>
          </form>
        )}

        {step === 'complete' && (
          <div className="text-center space-y-4 py-4">
            <CheckCircle2 className="h-12 w-12 text-emerald-500 mx-auto" />
            <h2 className="text-lg font-bold">Email Verified & Trial Activated!</h2>
            <p className="text-xs text-slate-500">
              Your campus administrator account is active. Sign in to configure your academic structure, grading scales, staff, and students.
            </p>
            <Link
              to="/login"
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Proceed to Sign In</span>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};
