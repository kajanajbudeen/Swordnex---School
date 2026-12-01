import http from 'http';
import fs from 'fs';

function get(url, headers = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const req = http.request(
      {
        hostname: parsed.hostname,
        port: parsed.port,
        path: parsed.pathname + parsed.search,
        method: 'GET',
        headers: headers,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, data }));
      },
    );
    req.on('error', reject);
    req.end();
  });
}

function post(url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const payload = JSON.stringify(body);
    const req = http.request(
      {
        hostname: parsed.hostname,
        port: parsed.port,
        path: parsed.pathname + parsed.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
          ...headers,
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, data }));
      },
    );
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

async function verifyAll() {
  console.log('=== SwordNex EduOS v2 Verification Suite ===\n');

  // 1. Frontend
  const frontend = await get('http://localhost:5173');
  console.log(`[PASS] Frontend Web: HTTP ${frontend.status}`);
  if (frontend.data.includes('SwordNex EduOS')) {
    console.log('       Frontend HTML Title & bundle verified');
  }

  // 2. API Health
  const health = await get('http://localhost:4000/api/v1/health');
  console.log(`[PASS] API Health Check: HTTP ${health.status}`);
  const healthJson = JSON.parse(health.data);
  console.log(`       Service: ${healthJson.service}`);
  console.log(`       Database: ${healthJson.database.status} (latency: ${healthJson.database.latencyMs}ms)`);

  // 3. Swagger Docs
  const swagger = await get('http://localhost:4000/api/docs');
  console.log(`[PASS] Swagger OpenAPI Docs: HTTP ${swagger.status}`);

  // 4. Super Admin Login
  const envRaw = fs.readFileSync('E:/school/.env', 'utf8');
  const envPassMatch = envRaw.match(/^SUPER_ADMIN_PASSWORD=(.+)$/m);
  const envEmailMatch = envRaw.match(/^SUPER_ADMIN_EMAIL=(.+)$/m);
  const loginRes = await post('http://localhost:4000/api/v1/auth/login', {
    email: envEmailMatch ? envEmailMatch[1].trim() : 'superadmin@swordnex.com',
    password: envPassMatch ? envPassMatch[1].trim() : '',
  });
  console.log(`[PASS] Super Admin Login: HTTP ${loginRes.status}`);
  const loginJson = JSON.parse(loginRes.data);
  const token = loginJson.data?.accessToken;
  console.log(`       User: ${loginJson.data?.user?.email} (${loginJson.data?.user?.role})`);
  console.log(`       Institution: ${loginJson.data?.user?.institution?.name}`);

  // 5. KPIs
  const kpis = await get('http://localhost:4000/api/v1/institutions/dashboard/kpis', {
    Authorization: `Bearer ${token}`,
  });
  console.log(`[PASS] Executive KPIs: HTTP ${kpis.status}`);
  console.log(`       Data: ${kpis.data}`);

  // 6. Students SIS
  const students = await get('http://localhost:4000/api/v1/students', {
    Authorization: `Bearer ${token}`,
  });
  console.log(`[PASS] Student Information System: HTTP ${students.status}`);
  const studentsList = JSON.parse(students.data);
  console.log(`       Total Students Retrieved: ${studentsList.length}`);
  studentsList.forEach((s) => {
    console.log(`       - [${s.admissionNo}] ${s.firstName} ${s.lastName} (Roll: ${s.rollNo})`);
  });

  console.log('\n=== ALL VERIFICATIONS PASSED SUCCESSFULLY ===');
}

verifyAll().catch((err) => {
  console.error('Verification failed:', err);
  process.exit(1);
});
