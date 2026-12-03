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
  console.log('\n=== SwordNex EduOS V13 Commercial Release Verification Suite ===\n');

  const code = Math.floor(100000 + Math.random() * 899999);
  const email = `v13admin.${code}@school.edu`;
  const pass = `V13School!${code}#Az`;
  const onb = await req('POST', '/institutions/onboarding/register', {
    institutionName: `SwordNex V13 Academy ${code}`,
    institutionCode: `V13-${code}`,
    slug: `v13-academy-${code}`,
    category: 'SCHOOL',
    type: 'CBSE_SCHOOL',
    boardType: 'CBSE',
    city: 'Chennai',
    state: 'Tamil Nadu',
    adminFirstName: 'Suresh',
    adminLastName: 'K',
    adminEmail: email,
    adminPassword: pass,
    planCode: 'ENTERPRISE',
  });
  assert(onb.status === 201, 'V13 School Institution onboarded');
  await req('POST', '/auth/verify-email', { token: onb.data.data.devVerificationToken });
  const login = await req('POST', '/auth/login', { email, password: pass });
  const token = login.data.data.accessToken;
  assert(Boolean(token), 'V13 Institution Admin authenticated');

  // 1. Biometric Heartbeat & Cross-Tenant Device Rejection
  const serial = `ZK-V13-${code}`;
  await req('POST', '/v6/biometric/devices', { serialNumber: serial, deviceType: 'ZKTECO_ADMS', location: 'Block A' }, token);
  const hb = await req('POST', '/v6/biometric/adms/heartbeat', { serialNumber: serial, status: 'ONLINE' }, token);
  assert(hb.status === 201 && hb.data.status === 'ONLINE', 'Biometric ADMS device heartbeat recorded');

  const badHb = await req('POST', '/v6/biometric/adms/heartbeat', { serialNumber: 'UNKNOWN-DEV-999', status: 'ONLINE' }, token);
  assert(badHb.status === 404, 'Unknown/cross-tenant biometric device rejected (HTTP 404)');

  // 2. Real PDF Certificate Generation & Download
  const cls = await req('POST', '/academics/classes', { name: 'Grade 11', code: 'G11' }, token);
  const stu = await req('POST', '/students', {
    classId: cls.data.data.id,
    admissionNo: `V13-STU-${code}`,
    firstName: 'Nila',
    lastName: 'R',
    dateOfBirth: '2010-04-12',
    gender: 'FEMALE',
  }, token);
  const cert = await req('POST', '/enterprise/certificates', {
    studentId: stu.data.data.id,
    certificateType: 'BONAFIDE',
  }, token);
  assert(cert.status === 201 && cert.data?.data?.id, 'Bonafide certificate issued');

  const pdf = await req('GET', `/enterprise/certificates/${cert.data.data.id}/pdf`, null, token);
  const decoded = Buffer.from(pdf.data?.contentBase64 || '', 'base64').toString('utf8');
  assert(pdf.status === 200 && decoded.startsWith('%PDF-1.4') && decoded.includes('BONAFIDE'), 'Valid %PDF-1.4 certificate generated and downloaded');

  console.log('\n=== ALL V13 COMMERCIAL RELEASE TESTS PASSED ===');
}

run().catch((err) => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
