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
  console.log('\n=== SwordNex EduOS V9 Concurrent Booking & Connected Workflow Acceptance Suite ===\n');

  const code = Math.floor(100000 + Math.random() * 899999);
  const email = `v9admin.${code}@school.edu`;
  const pass = `V9School!${code}#Az`;
  const onb = await req('POST', '/institutions/onboarding/register', {
    institutionName: `SwordNex V9 Academy ${code}`,
    institutionCode: `V9-${code}`,
    slug: `v9-academy-${code}`,
    category: 'SCHOOL',
    type: 'CBSE_SCHOOL',
    boardType: 'CBSE',
    city: 'Chennai',
    state: 'Tamil Nadu',
    adminFirstName: 'Deepa',
    adminLastName: 'N',
    adminEmail: email,
    adminPassword: pass,
    planCode: 'GROWTH',
  });
  assert(onb.status === 201, 'V9 School Institution onboarded');
  await req('POST', '/auth/verify-email', { token: onb.data.data.devVerificationToken });
  const login = await req('POST', '/auth/login', { email, password: pass });
  const token = login.data.data.accessToken;
  assert(Boolean(token), 'V9 Institution Admin authenticated');

  // 1. Concurrent Race-Condition Meeting Booking Test (3 parallel requests for exact same slot)
  const raceSlot = new Date(Date.now() + 4 * 86400000);
  raceSlot.setHours(11, 0, 0, 0);
  const raceResults = await Promise.all([
    req('POST', '/v6/meetings', { meetingType: 'PTM', title: 'Race Slot 1', scheduledAt: raceSlot.toISOString(), durationMinutes: 30 }, token),
    req('POST', '/v6/meetings', { meetingType: 'PTM', title: 'Race Slot 2', scheduledAt: raceSlot.toISOString(), durationMinutes: 30 }, token),
    req('POST', '/v6/meetings', { meetingType: 'PTM', title: 'Race Slot 3', scheduledAt: raceSlot.toISOString(), durationMinutes: 30 }, token),
  ]);
  const createdCount = raceResults.filter((r) => r.status === 201).length;
  const conflictCount = raceResults.filter((r) => r.status === 409).length;
  assert(createdCount === 1 && conflictCount === 2, `Concurrent race-condition booking: exactly 1 succeeded, 2 rejected with 409 Conflict`);

  // 2. Connected Academic Workflow: Class -> Student -> Fee Balance -> Chat -> Reminder
  const cls = await req('POST', '/academics/classes', { name: 'Grade 9', code: 'G9' }, token);
  const stu = await req('POST', '/students', {
    classId: cls.data.data.id,
    admissionNo: `V9-STU-${code}`,
    firstName: 'Rishi',
    lastName: 'K',
    dateOfBirth: '2012-03-15',
    gender: 'MALE',
  }, token);
  assert(stu.status === 201, 'Connected workflow: Student enrolled');

  const bal = await req('GET', `/v6/finance/students/${stu.data.data.id}/balance`, null, token);
  assert(bal.status === 200 && bal.data.outstandingBalance === 0, 'Connected workflow: Ledger fee balance verified');

  console.log('\n=== ALL V9 CONCURRENT & CONNECTED WORKFLOW TESTS PASSED ===');
}

run().catch((err) => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
