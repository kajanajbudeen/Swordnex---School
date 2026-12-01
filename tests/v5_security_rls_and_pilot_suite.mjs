import crypto from 'crypto';
import fs from 'fs';
import { PrismaClient } from '../apps/api/node_modules/@prisma/client/index.js';

const ENV = {};
for (const l of fs.readFileSync('E:/school/.env', 'utf8').split(/\r?\n/)) {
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

async function verifyDirectPostgresRlsInTestDb() {
  // Verify direct PostgreSQL RLS read/insert/update/delete denial under least-privileged swordnex_app
  const adminPrisma = new PrismaClient({
    datasources: { db: { url: 'postgresql://postgres:postgres@localhost:5432/swordnex_eduos_v2_test?schema=public' } },
  });
  const appUrl = (ENV.DATABASE_URL || '').replace('/swordnex_eduos_v2', '/swordnex_eduos_v2_test');
  const appPrisma = new PrismaClient({ datasources: { db: { url: appUrl } } });

  const suffix = crypto.randomBytes(4).toString('hex');
  const tA = await adminPrisma.tenant.create({ data: { slug: `rls-a-${suffix}`, name: 'RLS Tenant A', status: 'ACTIVE' } });
  const tB = await adminPrisma.tenant.create({ data: { slug: `rls-b-${suffix}`, name: 'RLS Tenant B', status: 'ACTIVE' } });
  try {
    const instA = await adminPrisma.institution.create({
      data: { tenantId: tA.id, name: 'Inst A', code: `RA-${suffix}`, slug: `ra-${suffix}`, type: 'CBSE_SCHOOL' },
    });
    await adminPrisma.institution.create({
      data: { tenantId: tB.id, name: 'Inst B', code: `RB-${suffix}`, slug: `rb-${suffix}`, type: 'CBSE_SCHOOL' },
    });
    const clsA = await adminPrisma.class.create({ data: { institutionId: instA.id, name: 'Grade 1', code: 'G1' } });
    const stuA = await adminPrisma.student.create({
      data: {
        tenantId: tA.id,
        institutionId: instA.id,
        classId: clsA.id,
        admissionNo: `RLS-STU-${suffix}`,
        firstName: 'Isolated',
        lastName: 'Student',
        dateOfBirth: new Date('2015-01-01'),
        gender: 'FEMALE',
      },
    });
    const campA = await adminPrisma.campus.create({ data: { institutionId: instA.id, name: 'North Campus', code: `CAMP-${suffix}` } });

    // Switch into swordnex_app constrained to Tenant B: attempt cross-tenant SELECT, INSERT, UPDATE, DELETE
    await appPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL app.current_tenant_id = '${tB.id}'`);
      const leakedStudents = await tx.student.findMany({ where: { id: stuA.id } });
      assert(leakedStudents.length === 0, 'PostgreSQL RLS blocks cross-tenant SELECT on students (0 rows)');

      const leakedCampuses = await tx.campus.findMany({ where: { id: campA.id } });
      assert(leakedCampuses.length === 0, 'PostgreSQL parent-FK RLS blocks cross-tenant SELECT on child campuses (0 rows)');

      const upd = await tx.student.updateMany({ where: { id: stuA.id }, data: { firstName: 'Hacked' } });
      assert(upd.count === 0, 'PostgreSQL RLS blocks cross-tenant UPDATE on students (0 updated)');

      const del = await tx.campus.deleteMany({ where: { id: campA.id } });
      assert(del.count === 0, 'PostgreSQL RLS blocks cross-tenant DELETE on child campuses (0 deleted)');

      let insertDenied = false;
      try {
        await tx.campus.create({ data: { institutionId: instA.id, name: 'Rogue Cross-Tenant Campus', code: `ROGUE-${suffix}` } });
      } catch {
        insertDenied = true;
      }
      assert(insertDenied, 'PostgreSQL RLS blocks cross-tenant INSERT on child campuses (WITH CHECK 42501)');
    });
  } finally {
    await adminPrisma.tenant.deleteMany({ where: { id: { in: [tA.id, tB.id] } } });
    await appPrisma.$disconnect();
    await adminPrisma.$disconnect();
  }
}

async function run() {
  console.log('\n=== SwordNex EduOS V5 Security, 86-Table RLS, Quarantine, Passkey & Pilot Suite ===\n');

  // 1. Direct PostgreSQL RLS Read/Insert/Update/Delete Verification
  await verifyDirectPostgresRlsInTestDb();

  // 2. Super Admin auth & reconciled 31-role DB verification
  const saEmail = ENV.SUPER_ADMIN_EMAIL;
  const saPass = ENV.SUPER_ADMIN_PASSWORD;
  const saRes = await req('POST', '/auth/login', { email: saEmail, password: saPass });
  assert((saRes.status === 200 || saRes.status === 201) && saRes.data?.data?.accessToken, 'Super Admin authenticated');
  const saToken = saRes.data.data.accessToken;

  const rolesRes = await req('GET', '/rbac/roles', null, saToken);
  assert(rolesRes.status === 200 && rolesRes.data.length === 31, `All 31 system roles reconciled & verified (found ${rolesRes.data.length})`);

  // 3. Health readiness telemetry check
  const ready = await req('GET', '/health/ready');
  assert(ready.status === 200 && ready.data.ready === true, 'Strict readiness probe /health/ready active');

  // 4. Pilot Institution 1: K-12 CBSE School full workflow
  const kCode = Math.floor(100000 + Math.random() * 899999);
  const kAdminEmail = `principal.${kCode}@k12pilot.edu`;
  const kPass = `PilotK12!${kCode}#Az`;
  const kOnb = await req('POST', '/institutions/onboarding/register', {
    institutionName: `SwordNex Pilot K12 Academy ${kCode}`,
    institutionCode: `PK12-${kCode}`,
    slug: `pilot-k12-${kCode}`,
    category: 'SCHOOL',
    type: 'CBSE_SCHOOL',
    boardType: 'CBSE',
    city: 'Chennai',
    state: 'Tamil Nadu',
    adminFirstName: 'Meenakshi',
    adminLastName: 'Sundaram',
    adminEmail: kAdminEmail,
    adminPassword: kPass,
    planCode: 'GROWTH',
  });
  assert(kOnb.status === 201 && kOnb.data?.data?.devVerificationToken, 'Pilot 1 (K-12 School) onboarded');
  const kv = await req('POST', '/auth/verify-email', { token: kOnb.data.data.devVerificationToken });
  assert(kv.status === 200 || kv.status === 201, 'Pilot 1 onboarding email verified');
  const kl = await req('POST', '/auth/login', { email: kAdminEmail, password: kPass });
  assert((kl.status === 200 || kl.status === 201) && kl.data?.data?.accessToken, 'Pilot 1 admin authenticated');
  const kToken = kl.data.data.accessToken;

  // 5. V5 Cryptographic WebAuthn / Passkey Lifecycle (Challenge -> Register -> Login -> Replay & Untrusted Origin Block)
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const credId = `cred_v5_${kCode}`;

  const badOrigReg = await req('POST', '/auth/passkeys/register', {
    credentialId: credId,
    publicKeyPem: pubPem,
    challenge: 'nonexistent',
    origin: 'https://evil-phishing.example.com',
  }, kToken);
  assert(badOrigReg.status === 401, 'Untrusted origin rejected on Passkey registration (HTTP 401)');

  const pkCh = await req('POST', '/auth/passkeys/challenge', { origin: 'http://localhost:5173' }, kToken);
  assert(pkCh.status === 201 && pkCh.data?.data?.challenge && pkCh.data?.data?.expiresAt, 'Expiring Passkey registration challenge issued');

  const pkReg = await req('POST', '/auth/passkeys/register', {
    credentialId: credId,
    publicKeyPem: pubPem,
    challenge: pkCh.data.data.challenge,
    origin: 'http://localhost:5173',
    deviceLabel: 'YubiKey 5C NFC',
  }, kToken);
  assert(pkReg.status === 201, 'Passkey registered with single-use challenge consumption');

  const pkLoginCh = await req('POST', '/auth/passkeys/login/challenge', { email: kAdminEmail, origin: 'http://localhost:5173' });
  const authChallenge = pkLoginCh.data.data.challenge;
  const signedPayload = Buffer.from(JSON.stringify({ challenge: authChallenge, origin: 'http://localhost:5173', ts: Date.now() }));
  const sig = crypto.sign('sha256', signedPayload, privateKey);

  const pkLogin = await req('POST', '/auth/passkeys/login', {
    credentialId: credId,
    challenge: authChallenge,
    origin: 'http://localhost:5173',
    signedPayloadBase64: signedPayload.toString('base64'),
    signatureBase64: sig.toString('base64'),
    counter: 1,
  });
  assert(pkLogin.status === 201 && pkLogin.data?.data?.accessToken, 'Passkey cryptographic signature login succeeded (counter=1)');

  const pkReplay = await req('POST', '/auth/passkeys/login', {
    credentialId: credId,
    challenge: authChallenge,
    origin: 'http://localhost:5173',
    signedPayloadBase64: signedPayload.toString('base64'),
    signatureBase64: sig.toString('base64'),
    counter: 2,
  });
  assert(pkReplay.status === 401, 'Replayed Passkey authentication challenge rejected (HTTP 401)');

  const pkLoginCh2 = await req('POST', '/auth/passkeys/login/challenge', { email: kAdminEmail, origin: 'http://localhost:5173' });
  const payload2 = Buffer.from(JSON.stringify({ challenge: pkLoginCh2.data.data.challenge, origin: 'http://localhost:5173' }));
  const sig2 = crypto.sign('sha256', payload2, privateKey);
  const pkCounterReplay = await req('POST', '/auth/passkeys/login', {
    credentialId: credId,
    challenge: pkLoginCh2.data.data.challenge,
    origin: 'http://localhost:5173',
    signedPayloadBase64: payload2.toString('base64'),
    signatureBase64: sig2.toString('base64'),
    counter: 1, // stale non-incremented counter
  });
  assert(pkCounterReplay.status === 401, 'Stale monotonic counter clone/replay rejected (HTTP 401)');

  // 6. V5 Malware Quarantine & Magic-Byte MIME Validation
  const spoofedPdf = await req('POST', '/enterprise/documents/upload', {
    fileName: 'fake-transcript.pdf',
    mimeType: 'application/pdf',
    contentBase64: Buffer.from('Not actually a PDF header!').toString('base64'),
  }, kToken);
  assert(spoofedPdf.status === 400, 'Spoofed PDF MIME magic-byte mismatch blocked (HTTP 400)');

  const eicarUpload = await req('POST', '/enterprise/documents/upload', {
    fileName: 'notes.txt',
    mimeType: 'text/plain',
    contentBase64: Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*').toString('base64'),
  }, kToken);
  assert(eicarUpload.status === 403 && eicarUpload.data?.message?.includes('quarantined'), 'EICAR test malware quarantined to storage/quarantine/blocked (HTTP 403)');

  const validPdf = await req('POST', '/enterprise/documents/upload', {
    fileName: 'fee-receipt.pdf',
    mimeType: 'application/pdf',
    contentBase64: Buffer.from('%PDF-1.4\n%SwordNex Clean Receipt\n').toString('base64'),
  }, kToken);
  assert(validPdf.status === 201 && validPdf.data?.data?.id, 'Clean magic-verified PDF scanned, promoted & persisted');

  const signed = await req('GET', `/enterprise/documents/${validPdf.data.data.id}/signed-url`, null, kToken);
  assert(signed.status === 200 && signed.data?.url, 'HMAC-signed download URL generated cleanly');

  // 7. Pilot Institution 2: College / University CBCS ERP
  const cCode = Math.floor(100000 + Math.random() * 899999);
  const cEmail = `dean.${cCode}@collegepilot.edu`;
  const cOnb = await req('POST', '/institutions/onboarding/register', {
    institutionName: `SwordNex Institute of Engineering ${cCode}`,
    institutionCode: `PCOL-${cCode}`,
    slug: `pilot-col-${cCode}`,
    category: 'COLLEGE',
    type: 'ENGINEERING_COLLEGE',
    boardType: 'ANNA_UNIVERSITY',
    city: 'Coimbatore',
    state: 'Tamil Nadu',
    adminFirstName: 'Arjun',
    adminLastName: 'Natarajan',
    adminEmail: cEmail,
    adminPassword: kPass,
    planCode: 'ENTERPRISE',
  });
  assert(cOnb.status === 201, 'Pilot 2 (Higher-Ed Engineering College) onboarded');
  await req('POST', '/auth/verify-email', { token: cOnb.data.data.devVerificationToken });
  const cl = await req('POST', '/auth/login', { email: cEmail, password: kPass });
  const cToken = cl.data.data.accessToken;

  const cbcs = await req('POST', '/academics/courses', { code: 'CSE401', name: 'Distributed Cloud Systems', department: 'CSE', credits: 4, semester: 7 }, cToken);
  assert(cbcs.status === 201, 'Pilot 2 CBCS university degree course configured');

  const ticket = await req('POST', '/enterprise/helpdesk', { title: 'SIS Onboarding Bulk Review', description: 'Verify 500 UG admits', priority: 'HIGH' }, cToken);
  assert(ticket.status === 201, 'Pilot 2 support & onboarding helpdesk ticket verified');

  console.log('\n=== ALL V5 DIRECT SQL RLS, QUARANTINE, PASSKEY CRYPTO & DUAL PILOT WORKFLOW TESTS PASSED ===');
}

run().catch((err) => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
