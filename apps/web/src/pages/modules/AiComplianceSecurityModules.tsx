import React, { useEffect, useState } from 'react';
import { apiClient } from '../../api/client';
import { Sparkles, ShieldCheck, FileCheck2, Briefcase } from 'lucide-react';
import { MigrationWizardPanel, PrivacyEcosystemPanel } from './V4EnterpriseModules';

export const HigherEdCareerPanel: React.FC = () => {
  const [research, setResearch] = useState<any>({ publications: [], accreditations: [] });
  const [placements, setPlacements] = useState<any[]>([]);
  const [alumni, setAlumni] = useState<any>({ profiles: [], events: [] });
  const [driveForm, setDriveForm] = useState({ companyName: '', jobRole: '', ctcLpa: 8.5, location: 'Chennai' });

  const load = async () => {
    const [r, p, a] = await Promise.all([
      apiClient.get('/career/research'),
      apiClient.get('/career/placements'),
      apiClient.get('/career/alumni'),
    ]);
    setResearch(r.data || { publications: [], accreditations: [] });
    setPlacements(p.data || []);
    setAlumni(a.data || { profiles: [], events: [] });
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const addDrive = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.post('/career/placements', driveForm);
    setDriveForm({ companyName: '', jobRole: '', ctcLpa: 8.5, location: 'Chennai' });
    load();
  };

  return (
    <div className="space-y-6 text-xs">
      <div className="grid md:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50">
          <h4 className="font-bold text-sm">Research & NAAC/NBA</h4>
          <p className="mt-1 text-slate-500">Publications: {research.publications.length} • Accreditation Metrics: {research.accreditations.length}</p>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50">
          <h4 className="font-bold text-sm">Campus Placement Drives</h4>
          <p className="mt-1 text-slate-500">Active Drives: {placements.length}</p>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50">
          <h4 className="font-bold text-sm">Alumni Network</h4>
          <p className="mt-1 text-slate-500">Verified Profiles: {alumni.profiles.length}</p>
        </div>
      </div>

      <form onSubmit={addDrive} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 space-y-2 max-w-xl">
        <h3 className="font-bold text-sm flex items-center gap-2"><Briefcase className="h-4 w-4 text-emerald-500" /> Schedule Placement Drive</h3>
        <div className="grid grid-cols-2 gap-2">
          <input required placeholder="Company Name" value={driveForm.companyName} onChange={(e) => setDriveForm({ ...driveForm, companyName: e.target.value })} className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5" />
          <input required placeholder="Job Role" value={driveForm.jobRole} onChange={(e) => setDriveForm({ ...driveForm, jobRole: e.target.value })} className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5" />
        </div>
        <button type="submit" className="rounded bg-emerald-600 px-4 py-1.5 font-semibold text-white">Create Drive</button>
      </form>
    </div>
  );
};

export const AiStudioPanel: React.FC = () => {
  const [status, setStatus] = useState<any>(null);
  const [prompt, setPrompt] = useState('');
  const [taskType, setTaskType] = useState('TUTOR');
  const [language, setLanguage] = useState<'EN' | 'TA'>('EN');
  const [response, setResponse] = useState<any>(null);

  useEffect(() => {
    apiClient.get('/ai/status').then((r) => setStatus(r.data)).catch(() => {});
  }, []);

  const runAi = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiClient.post('/ai/generate', { taskType, language, prompt, requireHumanReview: true });
    setResponse(res.data);
  };

  return (
    <div className="space-y-5 text-xs">
      {status && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 flex flex-wrap justify-between gap-3">
          <div>
            <p className="font-bold text-sm flex items-center gap-2"><Sparkles className="h-4 w-4 text-emerald-500" /> SwordNex AI Studio (Child-Safe & PII Redacted)</p>
            <p className="text-slate-500 mt-1">
              OpenAI: {status.providers.openai.configured ? 'Configured' : status.providers.openai.blocker} | Gemini: {status.providers.gemini.configured ? 'Configured' : status.providers.gemini.blocker}
            </p>
          </div>
          <div className="text-right">
            <p className="font-semibold">Tokens Used: {status.tokensUsed} / {status.monthlyQuota}</p>
            <p className="text-slate-500">Estimated Cost: ${status.estimatedCostUsd}</p>
          </div>
        </div>
      )}

      <form onSubmit={runAi} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <select value={taskType} onChange={(e) => setTaskType(e.target.value)} className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5">
            <option value="TUTOR">Student AI Tutor</option>
            <option value="TEACHER_ASSISTANT">Teacher Assistant</option>
            <option value="LESSON_PLAN">Lesson Planner</option>
            <option value="QUESTION_PAPER">Question Paper Generator</option>
            <option value="PARENT_SUMMARY">Parent Progress Summary</option>
            <option value="CAREER">Career Assistant</option>
          </select>
          <select value={language} onChange={(e) => setLanguage(e.target.value as 'EN' | 'TA')} className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5">
            <option value="EN">English (EN)</option>
            <option value="TA">Tamil (தமிழ் - TA)</option>
          </select>
        </div>
        <textarea required rows={3} placeholder="Enter educational prompt (PII is automatically redacted before provider calls)..." value={prompt} onChange={(e) => setPrompt(e.target.value)} className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3" />
        <button type="submit" className="rounded bg-emerald-600 px-4 py-2 font-semibold text-white">Execute AI Studio Task</button>
      </form>

      {response && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4">
          {response.blocker ? (
            <p className="text-amber-500 font-medium">Blocker: {response.blocker} (PII Redacted: {String(response.piiRedacted)}, Safety Passed: {String(response.safetyPassed)})</p>
          ) : (
            <pre className="whitespace-pre-wrap">{response.output}</pre>
          )}
        </div>
      )}
    </div>
  );
};

export const ComplianceDocsMigrationPanel: React.FC = () => {
  const [frameworks, setFrameworks] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [certs, setCerts] = useState<any[]>([]);
  const [ticketForm, setTicketForm] = useState({ title: '', description: '' });

  const load = async () => {
    const [fw, rp, tk, ct] = await Promise.all([
      apiClient.get('/enterprise/compliance/frameworks'),
      apiClient.get('/enterprise/compliance/reports'),
      apiClient.get('/enterprise/helpdesk'),
      apiClient.get('/enterprise/certificates'),
    ]);
    setFrameworks(fw.data || []);
    setReports(rp.data || []);
    setTickets(tk.data || []);
    setCerts(ct.data || []);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const generateCompliance = async (framework: string) => {
    await apiClient.post('/enterprise/compliance/generate', { framework, academicYear: '2026-2027' });
    load();
  };

  const createTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.post('/enterprise/helpdesk', ticketForm);
    setTicketForm({ title: '', description: '' });
    load();
  };

  return (
    <div className="space-y-6 text-xs">
      <MigrationWizardPanel />
      <PrivacyEcosystemPanel />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 space-y-3">
        <h3 className="font-bold text-sm flex items-center gap-2"><FileCheck2 className="h-4 w-4 text-emerald-500" /> Government Compliance Center (UDISE+, TN EMIS/UMIS, AISHE, NAAC, NBA, APAAR, ABC, DigiLocker, DPDP)</h3>
        <div className="flex flex-wrap gap-2">
          {frameworks.map((f) => (
            <button key={f.code} onClick={() => generateCompliance(f.code)} className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-1.5 font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/15">
              Generate {f.code}
            </button>
          ))}
        </div>
        <div className="space-y-1.5">
          {reports.map((r) => (
            <div key={r.id} className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex justify-between">
              <span><strong>{r.framework}</strong> ({r.academicYear}) — {r.payload?.officialIntegrationRequirement}</span>
              <span className="font-mono text-emerald-500">{r.status}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <form onSubmit={createTicket} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 space-y-2">
          <h3 className="font-bold text-sm">Support Helpdesk ({tickets.length})</h3>
          <input required placeholder="Ticket Subject" value={ticketForm.title} onChange={(e) => setTicketForm({ ...ticketForm, title: e.target.value })} className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5" />
          <textarea required rows={2} placeholder="Describe issue..." value={ticketForm.description} onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })} className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5" />
          <button type="submit" className="rounded bg-teal-600 px-4 py-1.5 font-semibold text-white">Submit Ticket</button>
        </form>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4">
          <h3 className="font-bold text-sm mb-2">Issued Digital Certificates ({certs.length})</h3>
          {certs.map((c) => (
            <div key={c.id} className="p-2 rounded bg-slate-50 dark:bg-slate-950 mb-1 flex justify-between">
              <span>{c.certificateNo} ({c.certificateType})</span>
              <span className="font-mono">{c.verificationHash}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const RbacMfaSecurityPanel: React.FC = () => {
  const [roles, setRoles] = useState<any[]>([]);
  const [perms, setPerms] = useState<any[]>([]);
  const [mfaSetup, setMfaSetup] = useState<any>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaMsg, setMfaMsg] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([apiClient.get('/rbac/roles'), apiClient.get('/rbac/permissions')]).then(([r, p]) => {
      setRoles(r.data || []);
      setPerms(p.data || []);
    }).catch(() => {});
  }, []);

  const initMfa = async () => {
    const res = await apiClient.post('/auth/mfa/setup');
    setMfaSetup(res.data?.data);
  };

  const confirmMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiClient.post('/auth/mfa/verify', { code: mfaCode });
    setMfaMsg(res.data?.message || 'MFA Enabled');
  };

  return (
    <div className="space-y-6 text-xs">
      <MigrationWizardPanel />
      <PrivacyEcosystemPanel />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 space-y-3">
        <h3 className="font-bold text-sm flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-emerald-500" /> TOTP MFA Enrollment & Security Controls</h3>
        <button onClick={initMfa} className="rounded bg-emerald-600 px-4 py-1.5 font-semibold text-white">Setup Authenticator MFA</button>
        {mfaSetup && (
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
            <p className="font-mono break-all">Secret: {mfaSetup.secret}</p>
            <p className="font-mono break-all text-[11px] text-slate-400">URI: {mfaSetup.otpauthUri}</p>
            <form onSubmit={confirmMfa} className="flex gap-2">
              <input required placeholder="Enter 6-digit TOTP code" value={mfaCode} onChange={(e) => setMfaCode(e.target.value)} className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5" />
              <button type="submit" className="rounded bg-teal-600 px-4 py-1.5 text-white font-semibold">Verify & Enable MFA</button>
            </form>
          </div>
        )}
        {mfaMsg && <p className="text-emerald-500 font-semibold">{mfaMsg}</p>}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4">
        <h4 className="font-bold text-sm mb-2">RBAC Roles ({roles.length}) • Master Permissions ({perms.length}) — Unrestricted Role Switching Disabled</h4>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {roles.map((r) => (
            <div key={r.id} className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <p className="font-semibold">{r.name}</p>
              <p className="text-[10px] text-slate-400">{r.code} • Scope: {r.dataScope}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
