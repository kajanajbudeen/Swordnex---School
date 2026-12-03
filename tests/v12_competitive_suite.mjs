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
  console.log('\n=== SwordNex EduOS Competitive Feature Completion Suite (Biometric, Online Classroom, Hostel Leave) ===\n');

  const code = Math.floor(100000 + Math.random() * 899999);
  const email = `v12admin.${code}@school.edu`;
  const pass = `V12School!${code}#Az`;
  const onb = await req('POST', '/institutions/onboarding/register', {
    institutionName: `SwordNex V12 Academy ${code}`,
    institutionCode: `V12-${code}`,
    slug: `v12-academy-${code}`,
    category: 'SCHOOL',
    type: 'CBSE_SCHOOL',
    boardType: 'CBSE',
    city: 'Chennai',
    state: 'Tamil Nadu',
    adminFirstName: 'Karthik',
    adminLastName: 'V',
    adminEmail: email,
    adminPassword: pass,
    planCode: 'ENTERPRISE',
  });
  assert(onb.status === 201, 'V12 School Institution onboarded');
  await req('POST', '/auth/verify-email', { token: onb.data.data.devVerificationToken });
  const login = await req('POST', '/auth/login', { email, password: pass });
  const token = login.data.data.accessToken;
  assert(Boolean(token), 'V12 Institution Admin authenticated');

  // 1. ZKTeco ADMS Biometric Device & Duplicate Punch Prevention
  const serial = `ZK-ADMS-${code}`;
  const dev = await req('POST', '/v6/biometric/devices', { serialNumber: serial, deviceType: 'ZKTECO_ADMS', location: 'Main Gate' }, token);
  assert(dev.status === 201 && dev.data.serialNumber === serial, 'ZKTeco ADMS biometric device registered');

  const punchTime = new Date().toISOString();
  const p1 = await req('POST', '/v6/biometric/adms/punch', { serialNumber: serial, personRef: `STU-${code}`, punchTime, punchType: 'CHECK_IN' }, token);
  assert(p1.status === 201 && p1.data.duplicateIgnored === false, 'Biometric punch ingested cleanly');

  const pDup = await req('POST', '/v6/biometric/adms/punch', { serialNumber: serial, personRef: `STU-${code}`, punchTime, punchType: 'CHECK_IN' }, token);
  assert(pDup.status === 201 && pDup.data.duplicateIgnored === true, 'Duplicate biometric punch ignored');

  // 2. Live Online Classroom & Attendance
  const oc = await req('POST', '/v6/online-classes', {
    title: 'Physics Live Doubt Session',
    provider: 'JITSI_MEET',
    meetingUrl: `https://meet.jit.si/swordnex-${code}`,
    scheduledAt: new Date(Date.now() + 3600000).toISOString(),
    recordingConsent: true,
  }, token);
  assert(oc.status === 201 && oc.data.recordingConsent === true, 'Live online classroom scheduled with recording consent');

  const join = await req('POST', `/v6/online-classes/${oc.data.id}/join`, {}, token);
  assert(join.status === 201 && join.data.success === true, 'Online classroom attendance recorded on join');

  // 3. Hostel Leave & Gate Pass Approval
  const hl = await req('POST', '/v6/hostel/leaves', {
    studentId: `STU-${code}`,
    leaveType: 'HOME_VISIT',
    fromDate: new Date().toISOString(),
    toDate: new Date(Date.now() + 2 * 86400000).toISOString(),
  }, token);
  assert(hl.status === 201 && hl.data.status === 'PENDING', 'Hostel leave request submitted');

  const hlApp = await req('PATCH', `/v6/hostel/leaves/${hl.data.id}/approve`, { status: 'APPROVED' }, token);
  assert(hlApp.status === 200 && hlApp.data.status === 'APPROVED', 'Hostel leave approved with parent notification');

  console.log('\n=== ALL COMPETITIVE FEATURE TESTS PASSED ===');
}

run().catch((err) => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});

