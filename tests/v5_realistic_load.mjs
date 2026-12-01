import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import net from 'net';

const ENV = {};
for (const l of fs.readFileSync(path.resolve('.env'), 'utf8').split(/\r?\n/)) {
  const i = l.indexOf('=');
  if (i > 0) ENV[l.slice(0, i).trim()] = l.slice(i + 1).trim().replace(/^["']|["']$/g, '');
}

const BASE = 'http://localhost:4000/api/v1';

function openAuthenticatedWs(token) {
  return new Promise((resolve, reject) => {
    const sock = net.createConnection(4000, '127.0.0.1');
    const key = crypto.randomBytes(16).toString('base64');
    let buf = Buffer.alloc(0);
    sock.on('connect', () => {
      sock.write(
        `GET /ws?token=${encodeURIComponent(token)} HTTP/1.1\r\n` +
          `Host: 127.0.0.1:4000\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n` +
          `Sec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`,
      );
    });
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      if (buf.toString('utf8').includes('ws.connected')) resolve(sock);
    });
    sock.on('error', reject);
    setTimeout(() => reject(new Error('WS handshake timeout')), 4000);
  });
}

async function hit(url, headers = {}) {
  const start = performance.now();
  try {
    const res = await fetch(url, { headers });
    const ms = performance.now() - start;
    await res.arrayBuffer();
    return { status: res.status, ms };
  } catch (err) {
    return { status: 0, error: err.message, ms: performance.now() - start };
  }
}

async function runWave(name, concurrency, urlFactory, headers = {}) {
  const started = performance.now();
  const tasks = Array.from({ length: concurrency }, (_, i) => hit(urlFactory(i), headers));
  const results = await Promise.all(tasks);
  const totalMs = performance.now() - started;

  const ok = results.filter((r) => r.status >= 200 && r.status < 400);
  const rateLimited = results.filter((r) => r.status === 429);
  const serverErr = results.filter((r) => r.status >= 500);
  const socketErr = results.filter((r) => r.status === 0);

  const sorted = results.map((r) => r.ms).sort((a, b) => a - b);
  const pct = (p) => Number((sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] || 0).toFixed(1));

  const out = {
    wave: name,
    concurrency,
    totalDurationMs: Number(totalMs.toFixed(1)),
    throughputReqPerSec: Number(((concurrency / totalMs) * 1000).toFixed(1)),
    http2xx3xx: ok.length,
    http429RateLimited: rateLimited.length,
    http5xxServerErrors: serverErr.length,
    socketErrors: socketErr.length,
    p50Ms: pct(50),
    p95Ms: pct(95),
    p99Ms: pct(99),
  };
  console.log(JSON.stringify(out));
  return out;
}

async function main() {
  console.log('=== SwordNex EduOS V5 Realistic Staged Workflow Performance Test ===\n');
  const loginRes = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ENV.SUPER_ADMIN_EMAIL, password: ENV.SUPER_ADMIN_PASSWORD }),
  });
  const loginJson = await loginRes.json();
  const token = loginJson?.data?.accessToken;
  if (!token) throw new Error('Failed to authenticate load test runner');

  const authHeaders = { Authorization: `Bearer ${token}` };
  const wsSock = await openAuthenticatedWs(token);
  console.log('[OK] Authenticated WebSocket subscriber connected alongside HTTP load');

  const routes = [
    `${BASE}/students?page=1&limit=20`,
    `${BASE}/institutions/dashboard/kpis`,
    `${BASE}/enterprise/analytics`,
    `${BASE}/finance/trial-balance`,
    `${BASE}/health/ready`,
  ];

  await runWave('RampUp-25', 25, (i) => routes[i % routes.length], authHeaders);
  await new Promise((r) => setTimeout(r, 300));
  await runWave('Sustained-100', 100, (i) => routes[i % routes.length], authHeaders);
  await new Promise((r) => setTimeout(r, 500));
  await runWave('Spike-250', 250, (i) => routes[i % routes.length], authHeaders);
  await new Promise((r) => setTimeout(r, 800));
  await runWave('Recovery-50', 50, (i) => routes[i % routes.length], authHeaders);

  wsSock.destroy();
  console.log(`Load Runner Memory RSS MB: ${(process.memoryUsage().rss / (1024 * 1024)).toFixed(1)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
