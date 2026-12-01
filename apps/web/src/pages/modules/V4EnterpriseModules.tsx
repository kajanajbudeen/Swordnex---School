import React, { useEffect, useState } from 'react';
import { apiClient } from '../../api/client';
import { UploadCloud, RotateCcw, Eye, Shield, Layers, Radio, Calendar } from 'lucide-react';

export const MigrationWizardPanel: React.FC = () => {
  const [entityType, setEntityType] = useState('STUDENTS');
  const [csvText, setCsvText] = useState('admissionNo,firstName,lastName,gender\nMIG-2026-01,Karthik,Subramanian,MALE');
  const [preview, setPreview] = useState<any>(null);
  const [jobs, setJobs] = useState<any[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadJobs = async () => {
    const res = await apiClient.get('/enterprise/migration/jobs').catch(() => ({ data: [] }));
    return res.data || [];
  };

  useEffect(() => {
    let active = true;
    loadJobs().then((data) => {
      if (active) setJobs(data);
    });
    return () => {
      active = false;
    };
  }, []);

  const runPreview = async () => {
    setStatusMsg(null);
    const res = await apiClient.post('/enterprise/migration/preview', { entityType, csvText });
    setPreview(res.data);
  };

  const executeImport = async () => {
    const res = await apiClient.post('/enterprise/migration/execute', { entityType, csvText });
    setStatusMsg(`Imported ${res.data?.data?.importedRows} row(s) cleanly.`);
    setPreview(null);
    loadJobs();
  };

  const rollbackJob = async (id: string) => {
    const res = await apiClient.post(`/enterprise/migration/${id}/rollback`);
    setStatusMsg(`Rolled back job: removed ${res.data?.deletedCount} newly inserted row(s).`);
    loadJobs();
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-5 space-y-4 text-xs">
      <h3 className="text-sm font-bold flex items-center gap-2">
        <UploadCloud className="h-4 w-4 text-emerald-500" />
        <span>Data Migration Center (Preview, Duplicate Detection & Safe Rollback)</span>
      </h3>

      <div className="grid md:grid-cols-3 gap-3">
        <select value={entityType} onChange={(e) => setEntityType(e.target.value)} className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2">
          <option value="STUDENTS">Students</option>
          <option value="PARENTS">Parents</option>
          <option value="STAFF">Staff</option>
          <option value="LIBRARY">Library Books</option>
          <option value="ACADEMICS">Subjects / Academics</option>
        </select>
        <button onClick={runPreview} className="flex items-center justify-center gap-1.5 rounded bg-slate-800 dark:bg-slate-700 text-white px-4 py-2 font-semibold">
          <Eye className="h-3.5 w-3.5" /> Dry-Run Preview
        </button>
        <button onClick={executeImport} className="rounded bg-emerald-600 text-white px-4 py-2 font-semibold">
          Execute Import
        </button>
      </div>

      <textarea rows={4} value={csvText} onChange={(e) => setCsvText(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-[11px]" />

      {statusMsg && <p className="text-emerald-500 font-semibold">{statusMsg}</p>}
      {preview && (
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          <p className="font-semibold">Preview: {preview.totalRows} rows • Duplicates: {preview.duplicates?.length || 0} • Errors: {preview.errors?.length || 0}</p>
        </div>
      )}

      <div className="space-y-1.5">
        {jobs.map((j) => (
          <div key={j.id} className="flex items-center justify-between p-2.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <span><strong>{j.entityType}</strong> ({j.fileFormat}) — Imported: {j.importedRows}/{j.totalRows} • Status: {j.status}</span>
            {j.status !== 'ROLLED_BACK' && j.importedRows > 0 && (
              <button onClick={() => rollbackJob(j.id)} className="flex items-center gap-1 px-2.5 py-1 rounded bg-red-500/10 text-red-500">
                <RotateCcw className="h-3 w-3" /> Safe Rollback
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export const PrivacyEcosystemPanel: React.FC = () => {
  const [consents, setConsents] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [ecosystem, setEcosystem] = useState<any[]>([]);
  const [dsrForm, setDsrForm] = useState({ requestType: 'ACCESS', details: '' });

  const load = async () => {
    const [c, r, e] = await Promise.all([
      apiClient.get('/enterprise/privacy/consents').catch(() => ({ data: [] })),
      apiClient.get('/enterprise/privacy/requests').catch(() => ({ data: [] })),
      apiClient.get('/integrations/ecosystem').catch(() => ({ data: [] })),
    ]);
    setConsents(c.data || []);
    setRequests(r.data || []);
    setEcosystem(e.data || []);
  };

  useEffect(() => {
    load();
  }, []);

  const submitDsr = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.post('/enterprise/privacy/requests', dsrForm);
    setDsrForm({ requestType: 'ACCESS', details: '' });
    load();
  };

  return (
    <div className="space-y-6 text-xs">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 space-y-2">
          <h3 className="font-bold text-sm flex items-center gap-2"><Shield className="h-4 w-4 text-emerald-500" /> DPDP Privacy, Consent & Data Requests</h3>
          <p className="text-slate-500">Active Consent Records: {consents.length} • Subject Requests: {requests.length}</p>
          <form onSubmit={submitDsr} className="space-y-2 pt-2">
            <select value={dsrForm.requestType} onChange={(e) => setDsrForm({ ...dsrForm, requestType: e.target.value })} className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5">
              <option value="ACCESS">Data Access Request</option>
              <option value="CORRECTION">Data Correction Request</option>
              <option value="ERASURE">Account / Data Erasure Request</option>
            </select>
            <input required placeholder="Request details..." value={dsrForm.details} onChange={(e) => setDsrForm({ ...dsrForm, details: e.target.value })} className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5" />
            <button type="submit" className="rounded bg-emerald-600 px-4 py-1.5 font-semibold text-white">Submit DPDP Request</button>
          </form>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 space-y-2">
          <h3 className="font-bold text-sm flex items-center gap-2"><Layers className="h-4 w-4 text-teal-500" /> SwordNex Product Ecosystem Adapters</h3>
          {ecosystem.map((p) => (
            <div key={p.product} className="flex justify-between p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <span><strong>{p.displayName}</strong> ({p.apiVersion})</span>
              <span className="font-mono text-amber-500">{p.status}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const LiveCommGpsPanel: React.FC = () => {
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [notifForm, setNotifForm] = useState({ recipientAddress: '', channel: 'IN_APP', subject: '', body: '' });
  const [dispatchInfo, setDispatchInfo] = useState<string | null>(null);

  const load = async () => {
    const [d, v] = await Promise.all([
      apiClient.get('/ops/notifications/deliveries').catch(() => ({ data: [] })),
      apiClient.get('/ops/transport/vehicles').catch(() => ({ data: [] })),
    ]);
    setDeliveries(d.data || []);
    setVehicles(v.data || []);
  };

  useEffect(() => {
    load();
    const token = localStorage.getItem('swordnex_token');
    if (!token) return;
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(`ws://localhost:4000/ws?token=${encodeURIComponent(token)}`);
      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => setWsConnected(false);
      ws.onmessage = () => load();
    } catch {}
    return () => { try { ws?.close(); } catch {} };
  }, []);

  const sendNotif = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiClient.post('/ops/notifications/dispatch', notifForm);
    setDispatchInfo(`Channel ${res.data?.data?.channel}: ${res.data?.data?.status} (${res.data?.data?.lastError || 'OK'})`);
    load();
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-5 space-y-4 text-xs">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold flex items-center gap-2">
          <Radio className={`h-4 w-4 ${wsConnected ? 'text-emerald-500' : 'text-slate-400'}`} />
          <span>Real-Time WebSocket Notifications & Fleet GPS ({wsConnected ? 'WS Connected' : 'WS Reconnecting'})</span>
        </h3>
        <span className="text-slate-500">Tracked Vehicles: {vehicles.length} • Deliveries: {deliveries.length}</span>
      </div>

      <form onSubmit={sendNotif} className="grid md:grid-cols-4 gap-2">
        <select value={notifForm.channel} onChange={(e) => setNotifForm({ ...notifForm, channel: e.target.value })} className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5">
          <option value="IN_APP">IN_APP (WebSocket)</option>
          <option value="EMAIL">EMAIL (SMTP)</option>
          <option value="SMS">SMS Gateway</option>
          <option value="WHATSAPP">WhatsApp Business</option>
          <option value="PUSH">FCM Push</option>
        </select>
        <input required placeholder="Recipient (email / phone)" value={notifForm.recipientAddress} onChange={(e) => setNotifForm({ ...notifForm, recipientAddress: e.target.value })} className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5" />
        <input required placeholder="Message" value={notifForm.body} onChange={(e) => setNotifForm({ ...notifForm, body: e.target.value })} className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5" />
        <button type="submit" className="rounded bg-emerald-600 text-white font-semibold px-3 py-1.5">Dispatch</button>
      </form>
      {dispatchInfo && <p className="text-amber-500">{dispatchInfo}</p>}
    </div>
  );
};
