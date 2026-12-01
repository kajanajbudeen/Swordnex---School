import React, { useEffect, useState } from 'react';
import { Activity, Database, Server, Clock, CheckCircle2, XCircle, RefreshCw } from 'lucide-react';
import { apiClient } from '../api/client';

export const HealthCheck: React.FC = () => {
  const [health, setHealth] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchHealth = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get('/health');
      setHealth(res.data);
    } catch (err: any) {
      console.error('Health check error:', err);
      setError(err.message || 'Failed to reach API server');
      setHealth(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHealth();
  }, []);

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 backdrop-blur-xl shadow-2xl">
        <div className="flex items-center justify-between pb-6 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">System Diagnostics & Health Telemetry</h1>
              <p className="text-xs text-slate-400">Verifying live service operational status and database latency.</p>
            </div>
          </div>

          <button
            onClick={fetchHealth}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white transition"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Check Now</span>
          </button>
        </div>

        {error && (
          <div className="mt-6 flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-400">
            <XCircle className="h-4 w-4 shrink-0" />
            <span>Connection Failed: {error}. Backend may still be initializing on port 4000.</span>
          </div>
        )}

        {health && (
          <div className="mt-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                <div className="flex items-center justify-between text-slate-400 text-xs">
                  <span>API Status</span>
                  <Server className="h-4 w-4 text-emerald-400" />
                </div>
                <div className="mt-2 text-xl font-bold text-white flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  <span>{health.status?.toUpperCase()}</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">{health.service}</p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                <div className="flex items-center justify-between text-slate-400 text-xs">
                  <span>Database</span>
                  <Database className="h-4 w-4 text-teal-400" />
                </div>
                <div className="mt-2 text-xl font-bold text-white flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-teal-400" />
                  <span>{health.database?.status?.toUpperCase()}</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Latency: <span className="font-mono text-emerald-400">{health.database?.latencyMs}ms</span>
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                <div className="flex items-center justify-between text-slate-400 text-xs">
                  <span>Uptime</span>
                  <Clock className="h-4 w-4 text-cyan-400" />
                </div>
                <div className="mt-2 text-xl font-bold text-white">
                  {Math.round(health.uptime || 0)}s
                </div>
                <p className="text-[11px] text-slate-400 mt-1">Environment: {health.environment}</p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
              <h4 className="text-xs font-semibold text-slate-300 mb-2">Raw Telemetry Response</h4>
              <pre className="text-[11px] font-mono text-slate-400 bg-slate-900/80 p-3 rounded-lg overflow-x-auto">
                {JSON.stringify(health, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
