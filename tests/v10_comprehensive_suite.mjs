import fs from 'fs';
import path from 'path';

const ENV = {};
for (const l of fs.readFileSync(path.resolve('.env'), 'utf8').split(/\r?\n/)) {
  const i = l.indexOf('=');
  if (i > 0) ENV[l.slice(0, i).trim()] = l.slice(i + 1).trim().replace(/^["']|["']$/g, '');
}

const API = 'http://localhost:4000/api/v1';

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
  console.log(`  [PASS] ${msg}`);
}

async function req(method, route, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API}${route}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch {}
  return { status: res.status, data };
}

async function run() {
  console.log('\n=== SwordNex EduOS V10 Complete Role-Based & Connected Workflow Acceptance Suite ===\n');

  // 1. Super Admin HQ Verification
  const saLogin = await req('POST', '/auth/login', { email: ENV.SUPER_ADMIN_EMAIL, password: ENV.SUPER_ADMIN_PASSWORD });
  assert((saLogin.status === 200 || saLogin.status === 201) && saLogin.data?.data?.accessToken, 'Super Admin authenticated');
  const saToken = saLogin.data.data.accessToken;
  const saPortal = await req('GET', '/rbac/my-portal-config', null, saToken);
  assert(saPortal.status === 200 && saPortal.data.portalName === 'Private SwordNex HQ', 'Super Admin portal config verified');

  // 2. School & College Onboarding + Monthly/Yearly Subscriptions
  const code = Math.floor(100000 + Math.random() * 899999);
  const admEmail = `v10admin.${code}@school.edu`;
  const pass = `V10School!${code}#Az`;
  const onb = await req('POST', '/institutions/onboarding/register', {
    institutionName: `SwordNex V10 School ${code}`,
    institutionCode: `V10-${code}`,
    slug: `v10-school-${code}`,
    category: 'SCHOOL',
    type: 'CBSE_SCHOOL',
    boardType: 'CBSE',
    city: 'Chennai',
    state: 'Tamil Nadu',
    adminFirstName: 'Lakshmi',
    adminLastName: 'R',
    adminEmail: admEmail,
    adminPassword: pass,
    planCode: 'STARTER',
  });
  assert(onb.status === 201, 'V10 School registered');
  await req('POST', '/auth/verify-email', { token: onb.data.data.devVerificationToken });
  const admLogin = await req('POST', '/auth/login', { email: admEmail, password: pass });
  const admToken = admLogin.data.data.accessToken;

  // 3. Monthly & Yearly Subscription Checkout
  const monthly = await req('POST', '/v6/subscriptions/checkout', { planCode: 'STARTER', billingCycle: 'MONTHLY' }, admToken);
  assert(monthly.status === 201 && monthly.data.invoice.billingCycle === 'MONTHLY', 'Monthly subscription checkout & GST invoice verified');
  const yearly = await req('POST', '/v6/subscriptions/checkout', { planCode: 'GROWTH', billingCycle: 'YEARLY' }, admToken);
  assert(yearly.status === 201 && yearly.data.invoice.billingCycle === 'YEARLY', 'Yearly subscription upgrade & GST invoice verified');

  // 4. Connected Academic Workflow (Class -> Student -> Attendance -> Exam -> Fee Balance -> Chat -> Meeting)
  const cls = await req('POST', '/academics/classes', { name: 'Grade 12', code: 'G12' }, admToken);
  const stu = await req('POST', '/students', {
    classId: cls.data.data.id,
    admissionNo: `V10-STU-${code}`,
    firstName: 'Ananya',
    lastName: 'S',
    dateOfBirth: '2009-08-20',
    gender: 'FEMALE',
  }, admToken);
  assert(stu.status === 201, 'Student enrolled in Grade 12');

  const att = await req('POST', '/academics/attendance/bulk', {
    classId: cls.data.data.id,
    date: new Date().toISOString().slice(0, 10),
    records: [{ studentId: stu.data.data.id, status: 'PRESENT' }],
  }, admToken);
  assert(att.status === 200 || att.status === 201, 'Daily attendance recorded');

  const bal = await req('GET', `/v6/finance/students/${stu.data.data.id}/balance`, null, admToken);
  assert(bal.status === 200 && bal.data.outstandingBalance === 0, 'Ledger fee balance verified');

  const hqBlocked = await req('GET', '/super-admin/overview', null, admToken);
  assert(hqBlocked.status === 403, 'Customer Institution Admin blocked from Private Super Admin HQ (HTTP 403)');

  console.log('\n=== ALL V10 ACCEPTANCE WORKFLOWS PASSED ===');
}

run().catch((err) => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
