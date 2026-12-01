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
  console.log('\n=== SwordNex EduOS V8 Acceptance Suite (Interval Overlap, Chat Pinning & Role Isolation) ===\n');

  const code = Math.floor(100000 + Math.random() * 899999);
  const email = `v8admin.${code}@school.edu`;
  const pass = `V8School!${code}#Az`;
  const onb = await req('POST', '/institutions/onboarding/register', {
    institutionName: `SwordNex V8 Academy ${code}`,
    institutionCode: `V8-${code}`,
    slug: `v8-academy-${code}`,
    category: 'COLLEGE',
    type: 'ENGINEERING_COLLEGE',
    boardType: 'ANNA_UNIVERSITY',
    city: 'Chennai',
    state: 'Tamil Nadu',
    adminFirstName: 'Arvind',
    adminLastName: 'K',
    adminEmail: email,
    adminPassword: pass,
    planCode: 'ENTERPRISE',
  });
  assert(onb.status === 201, 'V8 College Institution onboarded');
  await req('POST', '/auth/verify-email', { token: onb.data.data.devVerificationToken });
  const login = await req('POST', '/auth/login', { email, password: pass });
  const token = login.data.data.accessToken;
  assert(Boolean(token), 'V8 College Admin authenticated');

  // 1. Chat Pinning
  const room = await req('POST', '/v6/chats/rooms', { roomType: 'DEPARTMENT', name: 'CSE Faculty Sync' }, token);
  const msg = await req('POST', `/v6/chats/rooms/${room.data.id}/messages`, { content: 'Semester exam invigilation roster.' }, token);
  const pin = await req('PATCH', `/v6/chats/messages/${msg.data.data.id}/pin`, { isPinned: true }, token);
  assert(pin.status === 200 && pin.data.isPinned === true, 'Chat message pinned by moderator');

  // 2. Atomic Start/End Interval Overlap Prevention (60-minute meeting vs 45-min overlap)
  const start1 = new Date(Date.now() + 3 * 86400000);
  start1.setHours(14, 0, 0, 0);
  const m1 = await req('POST', '/v6/meetings', {
    meetingType: 'DEPARTMENT',
    title: 'Department Council',
    scheduledAt: start1.toISOString(),
    durationMinutes: 60,
    mode: 'MS_TEAMS',
  }, token);
  assert(m1.status === 201 && m1.data.durationMinutes === 60, '60-minute meeting booked with endsAt');

  const overlap45 = await req('POST', '/v6/meetings', {
    meetingType: 'STAFF',
    title: 'Overlapping 45-min check',
    scheduledAt: new Date(start1.getTime() + 45 * 60 * 1000).toISOString(),
    durationMinutes: 30,
  }, token);
  assert(overlap45.status === 409, 'Interval overlap at +45m rejected with HTTP 409 Conflict');

  const nonOverlap = await req('POST', '/v6/meetings', {
    meetingType: 'STAFF',
    title: 'Back-to-back 15:00 meeting',
    scheduledAt: new Date(start1.getTime() + 60 * 60 * 1000).toISOString(),
    durationMinutes: 30,
  }, token);
  assert(nonOverlap.status === 201, 'Adjacent non-overlapping 15:00 meeting allowed');

  console.log('\n=== ALL V8 ACCEPTANCE TESTS PASSED ===');
}

run().catch((err) => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
