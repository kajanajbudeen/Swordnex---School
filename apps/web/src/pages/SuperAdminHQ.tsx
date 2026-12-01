import React, { useEffect, useState } from 'react';
import {
  Crown,
  CheckCircle2,
  Ban,
  DatabaseBackup,
  Flag,
  Globe,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  IndianRupee,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { useApp } from '../context/AppContext';

export const SuperAdminHQ: React.FC = () => {
  const { user } = useApp();
  const [data, setData] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [flagForm, setFlagForm] = useState({ key: '', enabled: true, notes: '' });
  const [domainInput, setDomainInput] = useState<Record<string, string>>({});

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, lg] = await Promise.all([
        apiClient.get('/super-admin/overview'),
        apiClient.get('/super-admin/security-logs'),
      ]);
      setData(ov.data);
      setLogs(lg.data || []);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Access denied: Private SwordNex Super Admin role required.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (user?.role !== 'SUPER_ADMIN') {
    return (
      <div className="mx-auto max-w-xl p-10 text-center">
        <ShieldAlert className="h-12 w-12 text-red-500 mx-auto mb-3" />
        <h1 className="text-xl font-bold">Private SwordNex Control Center</h1>
        <p className="text-xs text-slate-500 mt-1">Authorized SwordNex SUPER_ADMIN credentials required.</p>
      </div>
    );
  }

  const verifyInst = async (id: string, status: 'VERIFIED' | 'REJECTED') => {
    await apiClient.patch(`/super-admin/institutions/${id}/verify`, { status });
    load();
  };

  const toggleSuspend = async (tenantId: string, suspend: boolean) => {
    await apiClient.patch(`/super-admin/tenants/${tenantId}/suspend`, { suspend });
    load();
  };

  const saveDomain = async (instId: string) => {
    await apiClient.patch(`/super-admin/institutions/${instId}/modules`, {
      customDomain: domainInput[instId],
    });
    load();
  };

  const triggerBackup = async () => {
    await apiClient.post('/super-admin/backups/trigger');
    load();
  };

  const addFlag = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.post('/super-admin/feature-flags', flagForm);
    setFlagForm({ key: '', enabled: true, notes: '' });
    load();
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2 text-slate-900 dark:text-white">
            <Crown className="h-6 w-6 text-amber-500" />
            <span>Private SwordNex Super Admin Control Center</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Platform Governance, Revenue (MRR/ARR), Institution Verification, White-Label Domains, Feature Flags & Backups
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={triggerBackup} className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white">
            <DatabaseBackup className="h-3.5 w-3.5" />
            <span>Trigger DB Backup</span>
          </button>
          <button onClick={load} className="flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-500">{error}</div>}

      {data && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4">
              <span className="text-xs text-slate-500 flex items-center justify-between">MRR <IndianRupee className="h-3.5 w-3.5 text-emerald-500" /></span>
              <p className="text-xl font-bold mt-1">₹{data.metrics.mrr.toLocaleString()}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4">
              <span className="text-xs text-slate-500">ARR</span>
              <p className="text-xl font-bold mt-1">₹{data.metrics.arr.toLocaleString()}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4">
              <span className="text-xs text-slate-500">Churn Rate</span>
              <p className="text-xl font-bold mt-1">{data.metrics.churnRatePct || 0}%</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4">
              <span className="text-xs text-slate-500">Tenants / Inst.</span>
              <p className="text-xl font-bold mt-1">{data.metrics.totalTenants} / {data.metrics.totalInstitutions}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4">
              <span className="text-xs text-slate-500 flex items-center justify-between">AI Tokens <Sparkles className="h-3.5 w-3.5 text-amber-500" /></span>
              <p className="text-xl font-bold mt-1">{data.metrics.totalAiTokens}</p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4">
              <span className="text-xs text-slate-500">Storage Used</span>
              <p className="text-xl font-bold mt-1">{data.metrics.totalStorageMb} MB</p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-5 text-xs">
            <h2 className="text-sm font-bold mb-2">Configurable SaaS Plans ({data.plans?.length || 0}) • Coupons ({data.coupons?.length || 0}) • Invoices ({data.invoices?.length || 0}) • Incidents ({data.incidents?.length || 0})</h2>
            <div className="grid md:grid-cols-3 gap-3">
              {data.plans?.map((p: any) => (
                <div key={p.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="font-bold">{p.name} ({p.code})</p>
                  <p className="text-slate-500 mt-0.5">₹{p.monthlyPrice}/mo • +₹{p.perStudentPrice}/student • +₹{p.perBranchPrice}/branch</p>
                </div>
              ))}
            </div>
          </div>

          {/* Institutions & Verification */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-5">
            <h2 className="text-sm font-bold mb-3">Registered Institutions, Verification & White-Label Domains</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">Institution</th>
                    <th className="py-2 px-3">Code</th>
                    <th className="py-2 px-3">Verification</th>
                    <th className="py-2 px-3">Custom Domain</th>
                    <th className="py-2 pl-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {data.institutions.map((inst: any) => (
                    <tr key={inst.id}>
                      <td className="py-2.5 pr-3 font-medium">{inst.name}</td>
                      <td className="py-2.5 px-3 font-mono">{inst.code}</td>
                      <td className="py-2.5 px-3">{inst.verificationStatus}</td>
                      <td className="py-2.5 px-3">
                        <div className="flex gap-1">
                          <input
                            type="text"
                            placeholder={inst.customDomain || 'erp.school.edu'}
                            value={domainInput[inst.id] ?? ''}
                            onChange={(e) => setDomainInput({ ...domainInput, [inst.id]: e.target.value })}
                            className="w-36 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-[11px]"
                          />
                          <button onClick={() => saveDomain(inst.id)} className="px-2 py-1 rounded bg-slate-200 dark:bg-slate-800 text-[11px]">
                            <Globe className="h-3 w-3" />
                          </button>
                        </div>
                      </td>
                      <td className="py-2.5 pl-3 flex items-center gap-2">
                        <button onClick={() => verifyInst(inst.id, 'VERIFIED')} className="px-2 py-1 rounded bg-emerald-500/10 text-emerald-500 flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" /> Verify
                        </button>
                        <button onClick={() => toggleSuspend(inst.tenantId, !inst.isSuspended)} className="px-2 py-1 rounded bg-red-500/10 text-red-500 flex items-center gap-1">
                          <Ban className="h-3 w-3" /> Suspend Tenant
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {/* Feature Flags */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-5 space-y-3">
              <h3 className="text-sm font-bold flex items-center gap-2"><Flag className="h-4 w-4 text-emerald-500" /> Feature Flags</h3>
              <form onSubmit={addFlag} className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="Flag key (e.g. ENABLE_AI_STUDIO)"
                  value={flagForm.key}
                  onChange={(e) => setFlagForm({ ...flagForm, key: e.target.value })}
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs"
                />
                <button type="submit" className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white">Save</button>
              </form>
              <div className="space-y-1.5 text-xs">
                {data.featureFlags.map((f: any) => (
                  <div key={f.id} className="flex justify-between p-2 rounded bg-slate-50 dark:bg-slate-950">
                    <span className="font-mono">{f.key}</span>
                    <span className={f.enabled ? 'text-emerald-500' : 'text-slate-400'}>{f.enabled ? 'ENABLED' : 'OFF'}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Verified Backups & Security Logs */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-5 space-y-3">
              <h3 className="text-sm font-bold">Database Backups & Security Audit Trail</h3>
              <div className="space-y-1.5 text-xs max-h-48 overflow-y-auto">
                {data.backups.map((b: any) => (
                  <div key={b.id} className="flex justify-between p-2 rounded bg-emerald-500/5 border border-emerald-500/20">
                    <span className="font-mono truncate">{b.fileName}</span>
                    <span>{(b.sizeBytes / 1024).toFixed(1)} KB • {b.status}</span>
                  </div>
                ))}
                {logs.slice(0, 8).map((l: any) => (
                  <div key={l.id} className="flex justify-between p-2 rounded bg-slate-50 dark:bg-slate-950">
                    <span className="font-semibold">{l.action}</span>
                    <span className="text-slate-400">{new Date(l.timestamp).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
