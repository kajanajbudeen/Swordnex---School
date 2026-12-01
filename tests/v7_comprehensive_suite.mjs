import fs from 'fs';
import path from 'path';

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
  console.log('\n=== SwordNex EduOS V7 Chat Search/Receipts/Typing & Meeting Double-Booking Suite ===\n');

  const code = Math.floor(100000 + Math.random() * 899999);
  const email = `v7admin.${code}@school.edu`;
  const pass = `V7School!${code}#Az`;
  const onb = await req('POST', '/institutions/onboarding/register', {
    institutionName: `SwordNex V7 Academy ${code}`,
    institutionCode: `V7-${code}`,
    slug: `v7-academy-${code}`,
    category: 'SCHOOL',
    type: 'CBSE_SCHOOL',
    boardType: 'CBSE',
    city: 'Chennai',
    state: 'Tamil Nadu',
    adminFirstName: 'Kavitha',
    adminLastName: 'S',
    adminEmail: email,
    adminPassword: pass,
    planCode: 'GROWTH',
  });
  assert(onb.status === 201, 'V7 School Institution onboarded');
  await req('POST', '/auth/verify-email', { token: onb.data.data.devVerificationToken });
  const login = await req('POST', '/auth/login', { email, password: pass });
  const token = login.data.data.accessToken;
  assert(Boolean(token), 'V7 Institution Admin authenticated');

  // 1. Chat room + message + reply + search + read receipts + typing
  const room = await req('POST', '/v6/chats/rooms', { roomType: 'PARENT_GROUP', name: 'Grade 8 Parents' }, token);
  assert(room.status === 201, 'Parent group chat room created');

  const m1 = await req('POST', `/v6/chats/rooms/${room.data.id}/messages`, { content: 'Annual Day rehearsal schedule attached.' }, token);
  const m2 = await req('POST', `/v6/chats/rooms/${room.data.id}/messages`, { content: 'Thank you for the update!', replyToId: m1.data.data.id }, token);
  assert(m2.status === 201 && m2.data.data.replyToId === m1.data.data.id, 'Chat reply bound to parent message');

  const search = await req('GET', `/v6/chats/rooms/${room.data.id}/messages?q=rehearsal`, null, token);
  assert(search.status === 200 && search.data.length === 1, 'Chat message search filtered accurately');

  const read = await req('POST', `/v6/chats/rooms/${room.data.id}/read`, {}, token);
  assert(read.status === 201 && read.data.success === true, 'Chat read receipts updated');

  const typing = await req('POST', `/v6/chats/rooms/${room.data.id}/typing`, {}, token);
  assert(typing.status === 201 && typing.data.success === true, 'Chat typing indicator emitted');

  // 2. Meeting slots + double-booking prevention (409 Conflict)
  const slotTime = new Date(Date.now() + 2 * 86400000);
  slotTime.setHours(10, 0, 0, 0);
  const mtg1 = await req('POST', '/v6/meetings', {
    meetingType: 'PRINCIPAL_PARENT',
    title: 'Principal Review',
    scheduledAt: slotTime.toISOString(),
    mode: 'ZOOM',
    meetingLink: 'https://zoom.us/j/123456',
  }, token);
  assert(mtg1.status === 201, 'First meeting slot booked');

  const mtgConflict = await req('POST', '/v6/meetings', {
    meetingType: 'STAFF',
    title: 'Overlapping Staff Sync',
    scheduledAt: new Date(slotTime.getTime() + 10 * 60 * 1000).toISOString(),
    mode: 'IN_PERSON',
  }, token);
  assert(mtgConflict.status === 409, 'Double-booking prevented with HTTP 409 Conflict');

  const slots = await req('GET', `/v6/meetings/slots?date=${slotTime.toISOString().slice(0, 10)}`, null, token);
  assert(slots.status === 200 && slots.data.slots.find((s) => s.hour === 10)?.available === false, 'Booked slot marked unavailable in /v6/meetings/slots');

  console.log('\n=== ALL V7 CHAT & MEETING TESTS PASSED ===');
}

run().catch((err) => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
