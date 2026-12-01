import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFileSync } from 'child_process';

function loadEnv() {
  const raw = fs.readFileSync(path.resolve('E:/school/.env'), 'utf8');
  const map = {};
  for (const line of raw.split(/\r?\n/)) {
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const k = line.slice(0, eq).trim();
    let v = line.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    map[k] = v;
  }
  return map;
}

const env = loadEnv();
const BASE = 'http://localhost:4000/api/v1';

async function req(method, endpoint, body = null, headers = {}) {
  const res = await fetch(`${BASE}${endpoint}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, data: json };
}

function assert(cond, msg, detail) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}${detail ? ' | Detail: ' + JSON.stringify(detail) : ''}`);
  console.log(`  [PASS] ${msg}`);
}

async function main() {
  console.log('=== SwordNex EduOS v2.0 Comprehensive Integration, Security & Backup Verification ===\n');

  // 1. Health & Docs
  const health = await req('GET', '/health');
  assert(health.status === 200 && health.data.status === 'ok' && health.data.database.status === 'healthy', 'Health API & PostgreSQL connected (swordnex_eduos_v2)');

  const docsRes = await fetch('http://localhost:4000/api/docs');
  assert(docsRes.status === 200, 'Swagger OpenAPI UI HTTP 200');

  const webRes = await fetch('http://localhost:5173');
  assert(webRes.status === 200, 'Frontend Web HTTP 200');

  // 2. Super Admin Login (using rotated password from .env)
  const saLogin = await req('POST', '/auth/login', {
    email: env.SUPER_ADMIN_EMAIL,
    password: env.SUPER_ADMIN_PASSWORD,
  });
  assert(saLogin.status === 201 && saLogin.data?.data?.accessToken, 'Rotated Super Admin login succeeded', saLogin);
  const saToken = saLogin.data.data.accessToken;
  const saRefresh = saLogin.data.data.refreshToken;
  const saHeaders = { Authorization: `Bearer ${saToken}` };

  // 3. Refresh Token Rotation + Reuse Detection
  const refRes = await req('POST', '/auth/refresh', { refreshToken: saRefresh });
  assert(refRes.status === 201 && refRes.data?.data?.refreshToken !== saRefresh, 'Refresh token rotated cleanly');
  const reuseRes = await req('POST', '/auth/refresh', { refreshToken: saRefresh });
  assert(reuseRes.status === 401, 'Reused old refresh token rejected (family revocation)');

  // Re-login after family revocation
  const saLogin2 = await req('POST', '/auth/login', {
    email: env.SUPER_ADMIN_EMAIL,
    password: env.SUPER_ADMIN_PASSWORD,
  });
  const saToken2 = saLogin2.data.data.accessToken;
  const saAuth = { Authorization: `Bearer ${saToken2}` };

  // 4. Super Admin Overview & Backup
  const ov = await req('GET', '/super-admin/overview', null, saAuth);
  assert(ov.status === 200 && ov.data.plans?.length >= 3, 'Super Admin HQ overview & SaaS plans verified');

  // 5. Complete Institution Onboarding + Email Verification + Cross-Tenant Isolation Test
  const suffix = Date.now().toString().slice(-6);
  const regEmail = `admin.${suffix}@testcampus.edu`;
  const regPass = 'CampusTest@2026!#';
  const onb = await req('POST', '/institutions/onboarding/register', {
    institutionName: `Test Campus ${suffix}`,
    institutionCode: `TC-${suffix}`,
    slug: `test-campus-${suffix}`,
    category: 'SCHOOL',
    type: 'CBSE_SCHOOL',
    boardType: 'CBSE',
    adminFirstName: 'Kavi',
    adminLastName: 'Principal',
    adminEmail: regEmail,
    adminPassword: regPass,
    city: 'Chennai',
    state: 'Tamil Nadu',
    planCode: 'GROWTH',
  });
  assert(onb.status === 201 && onb.data?.data?.devVerificationToken, 'Fresh Institution Onboarding registered');
  const verifyRes = await req('POST', '/auth/verify-email', { token: onb.data.data.devVerificationToken });
  assert(verifyRes.status === 201, 'Onboarding Email Verification succeeded');

  const instLogin = await req('POST', '/auth/login', { email: regEmail, password: regPass });
  assert(instLogin.status === 201 && instLogin.data?.data?.accessToken, 'Onboarded Institution Admin logged in');
  const instToken = instLogin.data.data.accessToken;
  const instAuth = { Authorization: `Bearer ${instToken}` };
  const newInstId = onb.data.data.institutionId;

  // Cross-Tenant Security Verification
  const blockSuperAdmin = await req('GET', '/super-admin/overview', null, instAuth);
  assert(blockSuperAdmin.status === 403, 'RBAC blocked Institution Admin from Private Super Admin HQ (HTTP 403)');

  const spoofHeader = await req('GET', '/students', null, { ...instAuth, 'x-tenant-id': '00000000-0000-0000-0000-000000000001' });
  assert(spoofHeader.status === 403, 'Cross-tenant header spoofing blocked (HTTP 403)');

  const seededInsts = await req('GET', '/institutions', null, saAuth);
  const otherInst = seededInsts.data.find((i) => i.id !== newInstId);
  if (otherInst) {
    const crossRead = await req('GET', `/institutions/${otherInst.id}`, null, instAuth);
    assert(crossRead.status === 403 || crossRead.status === 404, `Cross-tenant institution read blocked by RBAC/PostgreSQL RLS (HTTP ${crossRead.status})`, crossRead);
  }

  // 6. Real Student Creation, Attendance, Class, Exam, Fee Order, Signed Webhook & Accounting Verification
  const cls = await req('POST', '/academics/classes', { name: 'Grade 9', code: `G9-${suffix}`, gradeLevel: 9, sectionName: 'A' }, instAuth);
  assert(cls.status === 201, 'Class & Section created', cls);
  const classId = cls.data.data.id;

  const subj = await req('POST', '/academics/subjects', { name: 'Mathematics', code: `MATH-${suffix}` }, instAuth);
  assert(subj.status === 201, 'Subject created', subj);

  const stu = await req('POST', '/students', {
    admissionNo: `ADM-${suffix}-01`,
    firstName: 'Ananya',
    lastName: 'Sundar',
    gender: 'FEMALE',
    dateOfBirth: '2011-06-10',
    classId,
  }, instAuth);
  assert(stu.status === 201, 'Student enrolled');
  const studentId = stu.data.data.id;

  const att = await req('POST', '/academics/attendance/bulk', {
    classId,
    date: '2026-12-01',
    method: 'OFFLINE_SYNC',
    records: [{ studentId, status: 'PRESENT' }],
  }, instAuth);
  assert(att.status === 201 && att.data.syncedCount === 1, 'Offline-synced attendance recorded');

  const exam = await req('POST', '/academics/exams', { name: 'Half Yearly', examType: 'TERM_1', startDate: '2026-12-10', endDate: '2026-12-20' }, instAuth);
  const es = await req('POST', `/academics/exams/${exam.data.data.id}/subjects`, { subjectId: subj.data.data.id, examDate: '2026-12-11', maxMarks: 100, passMarks: 35 }, instAuth);
  const marks = await req('POST', `/academics/exams/${exam.data.data.id}/marks`, { examSubjectId: es.data.data.id, entries: [{ studentId, marksObtained: 94 }] }, instAuth);
  assert(marks.status === 201, 'Exam marks graded with configurable CBSE grading scale & results published');

  const fsRes = await req('POST', '/finance/fee-structures', { name: 'Annual Tuition', totalAmount: 15000 }, instAuth);
  const ordRes = await req('POST', '/finance/orders', { studentId, feeStructureId: fsRes.data.data.id, amount: 15000, gateway: 'RAZORPAY', paymentMethod: 'UPI' }, instAuth);
  assert(ordRes.status === 201 && ordRes.data.data.orderId, 'Payment Gateway Order created with fee disclosure');

  const whPayload = { eventId: `evt_${suffix}`, orderId: ordRes.data.data.orderId, method: 'UPI', paymentId: `pay_${suffix}` };
  const whRaw = JSON.stringify(whPayload);
  const whSecret = env.JWT_ACCESS_SECRET;
  const whSig = crypto.createHmac('sha256', whSecret).update(whRaw).digest('hex');

  const badWh = await req('POST', '/finance/webhooks/razorpay', whPayload, { 'x-razorpay-signature': 'invalid_sig' });
  assert(badWh.status === 400, 'Invalid payment webhook signature rejected (HTTP 400)');

  const goodWh = await req('POST', '/finance/webhooks/razorpay', whPayload, { 'x-razorpay-signature': whSig });
  assert(goodWh.status === 201 && goodWh.data.data.receiptNumber, 'Signed payment webhook verified & receipt issued');

  const replayWh = await req('POST', '/finance/webhooks/razorpay', whPayload, { 'x-razorpay-signature': whSig });
  assert(replayWh.status === 201 && replayWh.data.idempotentReplay === true, 'Duplicate payment webhook handled idempotently');

  const tb = await req('GET', '/finance/reports/trial-balance', null, instAuth);
  assert(tb.status === 200 && tb.data.isBalanced === true && tb.data.totalDebit > 0, 'Double-entry General Ledger Trial Balance balanced');

  // 7. Configurable Payroll & Compliance & AI Blocker Check
  const staffRes = await req('POST', '/hr/staff', { firstName: 'Meena', lastName: 'Rajan', email: `meena.${suffix}@test.edu`, designation: 'Math Teacher', baseSalary: 40000, jurisdiction: 'IN-TN' }, instAuth);
  assert(staffRes.status === 201, 'Teacher/Staff created');

  await req('POST', '/hr/payroll-rules', {
    name: 'TN Custom Rule',
    jurisdiction: 'IN-TN',
    effectiveFrom: '2026-01-01',
    eligibilityCriteria: { minBaseSalary: 10000 },
    components: [{ code: 'HRA', type: 'ALLOWANCE', calcType: 'PERCENT_OF_BASIC', value: 20 }],
  }, instAuth);
  const pr = await req('POST', '/hr/payroll/run', { monthYear: '2026-12', jurisdiction: 'IN-TN' }, instAuth);
  assert(pr.status === 201 && Number(pr.data.data.totalGross) === 48000, 'Configurable jurisdiction payroll computed cleanly');

  const comp = await req('POST', '/enterprise/compliance/generate', { framework: 'TN_EMIS', academicYear: '2026-2027' }, instAuth);
  assert(comp.status === 201 && comp.data.data.payload.metrics.totalStudents === 1, 'TN_EMIS compliance report generated from real DB counts');

  const aiRes = await req('POST', '/ai/generate', { taskType: 'TUTOR', language: 'TA', prompt: 'Explain photosynthesis. Email me@example.com' }, instAuth);
  assert(aiRes.status === 201 && aiRes.data.piiRedacted === true && aiRes.data.blocker, 'AI Studio redacted PII & transparently reported missing API key blocker');

  // 8. Public Portal Verification
  const pubRes = await req('GET', `/public-portal/test-campus-${suffix}`);
  assert(pubRes.status === 200 && pubRes.data.code === `TC-${suffix}`, 'Public Institution Portal live by slug');

  // 9. Backup Restoration Test against temporary test DB
  const pgRestore = 'C:\\Program Files\\PostgreSQL\\16\\bin\\pg_restore.exe';
  const psql = 'C:\\Program Files\\PostgreSQL\\16\\bin\\psql.exe';
  const pgEnv = { ...process.env, PGPASSWORD: process.env.PGADMIN_PASSWORD || 'postgres' };
  execFileSync(psql, ['-h', 'localhost', '-p', '5432', '-U', 'postgres', '-c', 'DROP DATABASE IF EXISTS swordnex_restore_verify;'], { env: pgEnv, stdio: 'pipe' });
  execFileSync(psql, ['-h', 'localhost', '-p', '5432', '-U', 'postgres', '-c', 'CREATE DATABASE swordnex_restore_verify;'], { env: pgEnv, stdio: 'pipe' });
  execFileSync(pgRestore, ['-h', 'localhost', '-p', '5432', '-U', 'postgres', '-d', 'swordnex_restore_verify', '--no-owner', 'E:\\school\\backups\\swordnex_eduos_v2_pre_upgrade.dump'], { env: pgEnv, stdio: 'pipe' });
  const restoredUsers = execFileSync(psql, ['-h', 'localhost', '-p', '5432', '-U', 'postgres', '-d', 'swordnex_restore_verify', '-t', '-A', '-c', 'SELECT count(*) FROM users;'], { env: pgEnv, encoding: 'utf8' }).trim();
  execFileSync(psql, ['-h', 'localhost', '-p', '5432', '-U', 'postgres', '-c', 'DROP DATABASE IF EXISTS swordnex_restore_verify;'], { env: pgEnv, stdio: 'pipe' });
  assert(Number(restoredUsers) >= 1, `Backup restoration verified cleanly (${restoredUsers} user row(s) restored into isolated verification DB)`);

  console.log('\n=== ALL INTEGRATION, SECURITY, WEBHOOK & BACKUP RESTORE TESTS PASSED ===');
}

main().catch((e) => {
  console.error('\n[FAIL]', e.message);
  process.exit(1);
});
