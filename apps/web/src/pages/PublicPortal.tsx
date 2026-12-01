import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Globe, Send, CheckCircle2, ShieldCheck, Building2, BookOpen } from 'lucide-react';
import { apiClient } from '../api/client';

export const PublicPortal: React.FC = () => {
  const { slug } = useParams();
  const [directory, setDirectory] = useState<any[]>([]);
  const [portal, setPortal] = useState<any>(null);
  const [inquiry, setInquiry] = useState({ candidateName: '', email: '', phone: '', applyingFor: 'Grade 10', notes: '' });
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);
  const [certHash, setCertHash] = useState('');
  const [certResult, setCertResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) {
      apiClient.get('/public-portal/directory').then((r) => setDirectory(r.data || [])).catch(() => {});
    } else {
      apiClient.get(`/public-portal/${slug}`).then((r) => setPortal(r.data)).catch(() => setError('Portal not found'));
    }
  }, [slug]);

  const submitInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slug) return;
    try {
      const res = await apiClient.post(`/public-portal/${slug}/inquiry`, inquiry);
      setSubmittedRef(res.data?.data?.applicationNumber);
      setInquiry({ candidateName: '', email: '', phone: '', applyingFor: 'Grade 10', notes: '' });
    } catch (err: any) {
      setError(err.response?.data?.message || 'Submission failed');
    }
  };

  const verifyCert = async (e: React.FormEvent) => {
    e.preventDefault();
    setCertResult(null);
    try {
      const res = await apiClient.get(`/public-portal/verify-certificate/${certHash.trim()}`);
      setCertResult(res.data);
    } catch {
      setCertResult({ valid: false });
    }
  };

  if (!slug) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Globe className="h-6 w-6 text-emerald-500" />
              <span>Public Institution Portals & Certificate Verifier</span>
            </h1>
            <p className="text-xs text-slate-500 mt-1">Browse active campuses, submit public admission inquiries, or verify digital certificates.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {directory.map((inst) => (
            <Link
              key={inst.id}
              to={`/portal/${inst.slug || inst.code}`}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-5 hover:border-emerald-500/50 transition"
            >
              <div className="flex items-center justify-between mb-2">
                <Building2 className="h-5 w-5 text-emerald-500" />
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  {inst.code}
                </span>
              </div>
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">{inst.name}</h3>
              <p className="text-xs text-slate-500 mt-1">{inst.type} • {inst.city || 'India'}</p>
            </Link>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-6">
          <h3 className="text-sm font-bold flex items-center gap-2 mb-3">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
            <span>Public Digital Certificate Verification</span>
          </h3>
          <form onSubmit={verifyCert} className="flex gap-2 max-w-lg">
            <input
              type="text"
              required
              placeholder="Enter certificate verification hash..."
              value={certHash}
              onChange={(e) => setCertHash(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono"
            />
            <button type="submit" className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white">
              Verify
            </button>
          </form>
          {certResult && (
            <div className="mt-3 text-xs">
              {certResult.valid ? (
                <p className="text-emerald-500">
                  VALID: {certResult.certificate.certificateType} ({certResult.certificate.certificateNo}) issued to{' '}
                  {certResult.certificate.student?.firstName} {certResult.certificate.student?.lastName} by{' '}
                  {certResult.certificate.institution?.name}.
                </p>
              ) : (
                <p className="text-red-500">Invalid or unknown verification hash.</p>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 space-y-6">
      {error && <div className="p-4 rounded-xl bg-red-500/10 text-red-500 text-xs">{error}</div>}
      {portal && (
        <>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="text-[11px] font-mono text-emerald-500">{portal.code} • {portal.boardType}</span>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{portal.whiteLabelName || portal.name}</h1>
                <p className="text-xs text-slate-500 mt-1">{portal.address || `${portal.city || ''} ${portal.state || ''}`}</p>
              </div>
              <span className="rounded-full px-3 py-1 text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                Verification: {portal.verificationStatus}
              </span>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-6">
              <h2 className="text-sm font-bold mb-3 flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-teal-500" />
                <span>Public Notice Board & Programs</span>
              </h2>
              {portal.announcements?.length ? (
                <div className="space-y-3">
                  {portal.announcements.map((a: any) => (
                    <div key={a.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
                      <p className="font-semibold">{a.title}</p>
                      <p className="text-slate-500 mt-1">{a.body}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">No public announcements published yet.</p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-6">
              <h2 className="text-sm font-bold mb-3 flex items-center gap-2">
                <Send className="h-4 w-4 text-emerald-500" />
                <span>Public Admission Inquiry</span>
              </h2>
              {submittedRef && (
                <div className="mb-3 p-3 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Submitted! Application Ref: <strong className="font-mono">{submittedRef}</strong></span>
                </div>
              )}
              <form onSubmit={submitInquiry} className="space-y-3 text-xs">
                <input
                  type="text"
                  required
                  placeholder="Candidate Full Name"
                  value={inquiry.candidateName}
                  onChange={(e) => setInquiry({ ...inquiry, candidateName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="email"
                    required
                    placeholder="Email"
                    value={inquiry.email}
                    onChange={(e) => setInquiry({ ...inquiry, email: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Phone"
                    value={inquiry.phone}
                    onChange={(e) => setInquiry({ ...inquiry, phone: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                </div>
                <input
                  type="text"
                  required
                  placeholder="Applying For (e.g. Grade 10 / B.Tech CSE)"
                  value={inquiry.applyingFor}
                  onChange={(e) => setInquiry({ ...inquiry, applyingFor: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                />
                <button type="submit" className="w-full rounded-lg bg-emerald-600 py-2.5 text-white font-semibold">
                  Submit Admission Inquiry
                </button>
              </form>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
