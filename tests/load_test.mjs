async function runWave(concurrency, url) {
  const latencies = [];
  let ok = 0;
  let rateLimited = 0;
  let failed = 0;

  const startAll = performance.now();
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      const t0 = performance.now();
      try {
        const res = await fetch(url);
        const dt = performance.now() - t0;
        latencies.push(dt);
        if (res.status === 200) ok++;
        else if (res.status === 429) rateLimited++;
        else failed++;
      } catch {
        failed++;
      }
    }),
  );
  const totalMs = performance.now() - startAll;
  latencies.sort((a, b) => a - b);
  const p50 = latencies[Math.floor(latencies.length * 0.5)] || 0;
  const p95 = latencies[Math.floor(latencies.length * 0.95)] || 0;
  const p99 = latencies[Math.floor(latencies.length * 0.99)] || 0;

  return {
    concurrency,
    totalDurationMs: Number(totalMs.toFixed(1)),
    throughputReqPerSec: Number(((concurrency / totalMs) * 1000).toFixed(1)),
    http200: ok,
    http429RateLimited: rateLimited,
    errors: failed,
    p50Ms: Number(p50.toFixed(1)),
    p95Ms: Number(p95.toFixed(1)),
    p99Ms: Number(p99.toFixed(1)),
  };
}

async function main() {
  console.log('=== SwordNex EduOS V4 Measured Staged Load Test (100 / 500 / 1000 Concurrent) ===\n');
  const results = [];
  for (const level of [100, 500, 1000]) {
    const r = await runWave(level, 'http://localhost:4000/api/v1/health');
    results.push(r);
    console.log(JSON.stringify(r));
    await new Promise((res) => setTimeout(res, 1000));
  }
  const mem = process.memoryUsage();
  console.log('Load Runner Memory MB:', Number((mem.rss / 1024 / 1024).toFixed(1)));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
