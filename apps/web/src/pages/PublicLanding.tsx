import React from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  Zap,
  Server,
  Sparkles,
  ArrowRight,
  School,
  Building,
  CheckCircle2,
  Users2,
  Lock,
  Globe,
} from 'lucide-react';

export const PublicLanding: React.FC = () => {
  return (
    <div className="relative overflow-hidden">
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[420px] bg-emerald-500/10 blur-[140px] pointer-events-none rounded-full" />

      <section className="relative mx-auto max-w-7xl px-4 pt-16 pb-14 sm:px-6 lg:px-8 text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-300 mb-6">
          <Sparkles className="h-3.5 w-3.5" />
          <span>SwordNex EduOS v2.0 – Verified Multi-Tenant Enterprise ERP</span>
        </div>

        <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-slate-900 dark:text-white max-w-4xl mx-auto leading-tight">
          The Intelligent Operating System for{' '}
          <span className="bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-500 bg-clip-text text-transparent">
            Modern Education
          </span>
        </h1>

        <p className="mt-5 text-base sm:text-xl text-slate-600 dark:text-slate-300 max-w-2xl mx-auto leading-relaxed">
          Unifying K-12 Schools, Colleges, and Universities with 28 operational modules, configurable grading & payroll rules, double-entry accounting, and government compliance workflows.
        </p>

        <div className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            to="/login"
            className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-xl shadow-emerald-600/25 hover:bg-emerald-500 transition"
          >
            <span>Sign In to Workspace</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            to="/register"
            className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-6 py-3 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:border-emerald-500/50 transition"
          >
            <Building className="h-4 w-4 text-emerald-500" />
            <span>Register Institution</span>
          </Link>
          <Link
            to="/portal"
            className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-5 py-3 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            <Globe className="h-4 w-4 text-teal-500" />
            <span>Public Portals</span>
          </Link>
          <Link
            to="/health"
            className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-5 py-3 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            <Server className="h-4 w-4" />
            <span>API Health</span>
          </Link>
        </div>

        <div className="mt-14 grid grid-cols-2 md:grid-cols-4 gap-4 max-w-4xl mx-auto text-left">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-900/40">
            <ShieldCheck className="h-5 w-5 text-emerald-500 mb-2" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">PostgreSQL RLS Isolation</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Row-level tenant enforcement with least-privileged DB role.</p>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-900/40">
            <Zap className="h-5 w-5 text-teal-500 mb-2" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Configurable Rules</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Custom grading scales & jurisdiction-based payroll.</p>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-900/40">
            <Lock className="h-5 w-5 text-cyan-500 mb-2" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Argon2id + TOTP MFA</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Rotating refresh tokens & verified HMAC payment webhooks.</p>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-900/40">
            <Users2 className="h-5 w-5 text-emerald-500 mb-2" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">28 Integrated Modules</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">SIS, LMS, GL Accounting, Transport, Library, AI & Compliance.</p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 border-t border-slate-200 dark:border-slate-800/80">
        <div className="grid md:grid-cols-2 gap-8">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="h-10 w-10 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-500">
                <School className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">K-12 School ERP Engine</h3>
                <span className="text-xs text-emerald-600 dark:text-emerald-400">CBSE, ICSE, TN Matriculation & State Boards</span>
              </div>
            </div>
            <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" /> Configurable Grading Scales & Report Evaluation</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" /> Daily / Offline-Synced Attendance & Homework</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" /> UDISE+, TN EMIS, APAAR & DigiLocker Exports</li>
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="h-10 w-10 rounded-lg bg-teal-500/10 flex items-center justify-center text-teal-500">
                <Building className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">College & University Engine</h3>
                <span className="text-xs text-teal-600 dark:text-teal-400">UGC, AICTE, NAAC, NBA & TN UMIS</span>
              </div>
            </div>
            <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-teal-500 shrink-0" /> CBCS Degree Programs, Credits & SGPA/CGPA</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-teal-500 shrink-0" /> Research Publications, NAAC/NBA Metrics & Placements</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-teal-500 shrink-0" /> Alumni Mentorship & Academic Bank of Credits (ABC)</li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
};
