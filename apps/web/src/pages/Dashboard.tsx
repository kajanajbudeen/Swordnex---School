import React, { useEffect, useState } from 'react';
import { Route, Routes, Navigate, Link } from 'react-router-dom';
import {
  Users,
  Building2,
  GraduationCap,
  CalendarCheck,
  RefreshCw,
  IndianRupee,
  AlertCircle,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { Sidebar } from '../components/Sidebar';
import { useApp } from '../context/AppContext';
import { StudentsAdmissionsPanel, AcademicsLmsPanel } from './modules/SisAcademicsModules';
import { FinanceAccountingPanel, HrPayrollPanel, CampusOperationsPanel } from './modules/FinanceHrOpsModules';
import { HigherEdCareerPanel, AiStudioPanel, ComplianceDocsMigrationPanel, RbacMfaSecurityPanel } from './modules/AiComplianceSecurityModules';
import { DedicatedRolePortals } from './modules/DedicatedRolePortals';

const OverviewContent: React.FC = () => {
  const { t, user } = useApp();
  const [kpis, setKpis] = useState<any>(null);
  const [institutions, setInstitutions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [kpiRes, instRes] = await Promise.all([
        apiClient.get('/institutions/dashboard/kpis'),
        apiClient.get('/institutions'),
      ]);
      setKpis(kpiRes.data);
      setInstitutions(instRes.data || []);
    } catch (e: any) {
      setError(e.response?.data?.message || 'Sign in to load live multi-tenant dashboard telemetry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            {user?.institution?.category === 'COLLEGE' ? 'College ERP Panel' : 'School ERP Panel'} • {user?.role || 'WORKSPACE'}
          </span>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {user?.role === 'TEACHER' || user?.role === 'CLASS_TEACHER'
              ? 'Teacher & Faculty Workspace'
              : user?.role === 'STUDENT'
              ? 'Student Learning & Fee Portal'
              : user?.role === 'PARENT'
              ? 'Parent & Guardian Portal'
              : user?.role === 'PRINCIPAL' || user?.role === 'CAMPUS_PRINCIPAL'
              ? 'Principal Oversight Portal'
              : user?.role === 'SUPER_ADMIN'
              ? 'SwordNex Platform Overview'
              : 'Institution Administration Portal'}
          </h2>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <Link to="/dashboard/academics" className="rounded-lg bg-emerald-600 px-3 py-1.5 font-medium text-white hover:bg-emerald-500">
            {user?.role === 'STUDENT' ? 'Homework & Exams' : user?.role === 'PARENT' ? 'Child Academics' : 'Attendance & Homework'}
          </Link>
          <Link to="/dashboard/finance" className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-medium hover:border-emerald-500/50">
            {user?.role === 'STUDENT' || user?.role === 'PARENT' ? 'Fee Balance & Pay' : 'Fees & Reminders'}
          </Link>
          <Link to="/dashboard/ops" className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-medium hover:border-emerald-500/50">
            Chats & Meetings
          </Link>
        </div>
      </div>

      <DedicatedRolePortals user={user} />

      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Real PostgreSQL aggregated statistics (zero hardcoded metrics).
        </p>
        <button
          onClick={fetchData}
          disabled={loading}
          className="flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-600 dark:text-amber-400">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {kpis && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4">
            <div className="flex justify-between text-slate-500 text-xs"><span>{t('totalStudents')}</span><GraduationCap className="h-4 w-4 text-emerald-500" /></div>
            <div className="mt-2 text-2xl font-bold">{kpis.students}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4">
            <div className="flex justify-between text-slate-500 text-xs"><span>{t('campusesInst')}</span><Building2 className="h-4 w-4 text-teal-500" /></div>
            <div className="mt-2 text-2xl font-bold">{kpis.institutions}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4">
            <div className="flex justify-between text-slate-500 text-xs"><span>{t('facultyStaff')}</span><Users className="h-4 w-4 text-cyan-500" /></div>
            <div className="mt-2 text-2xl font-bold">{kpis.staff}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4">
            <div className="flex justify-between text-slate-500 text-xs"><span>{t('attendanceRate')}</span><CalendarCheck className="h-4 w-4 text-emerald-500" /></div>
            <div className="mt-2 text-2xl font-bold">{kpis.attendanceRate}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4">
            <div className="flex justify-between text-slate-500 text-xs"><span>{t('feesCollected')}</span><IndianRupee className="h-4 w-4 text-emerald-500" /></div>
            <div className="mt-2 text-2xl font-bold">₹{Number(kpis.totalFeeCollected || 0).toLocaleString()}</div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-5">
        <h3 className="text-sm font-bold mb-3">Tenant Institutions</h3>
        {institutions.length === 0 ? (
          <p className="text-xs text-slate-500">{t('noRecords')}</p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            {institutions.map((inst) => (
              <div key={inst.id} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex justify-between">
                <div>
                  <p className="font-bold">{inst.name}</p>
                  <p className="text-slate-500 font-mono">{inst.code} • {inst.type}</p>
                </div>
                <span className="self-start rounded px-2 py-0.5 text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  {inst.verificationStatus}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const Dashboard: React.FC = () => {
  const { user } = useApp();
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)]">
      <Sidebar />
      <main className="flex-1 p-5 lg:p-8 max-w-7xl mx-auto overflow-y-auto">
        <Routes>
          <Route path="/" element={<OverviewContent />} />
          <Route path="/students" element={<StudentsAdmissionsPanel />} />
          <Route path="/academics" element={<AcademicsLmsPanel />} />
          <Route path="/finance" element={<FinanceAccountingPanel />} />
          <Route path="/hr" element={<HrPayrollPanel />} />
          <Route path="/ops" element={<CampusOperationsPanel />} />
          <Route path="/career" element={<HigherEdCareerPanel />} />
          <Route path="/ai" element={<AiStudioPanel />} />
          <Route path="/compliance" element={<ComplianceDocsMigrationPanel />} />
          <Route path="/security" element={<RbacMfaSecurityPanel />} />
          <Route path="*" element={<OverviewContent />} />
        </Routes>
      </main>
    </div>
  );
};
