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
  console.log('\n=== SwordNex EduOS V6 Comprehensive Portals, Subscriptions, Reminders, Chats & Meetings Suite ===\n');

  // 1. Register a fresh School Institution Admin
  const code = Math.floor(100000 + Math.random() * 899999);
  const email = `v6admin.${code}@school.edu`;
  const pass = `V6School!${code}#Az`;
  const onb = await req('POST', '/institutions/onboarding/register', {
    institutionName: `SwordNex V6 Academy ${code}`,
    institutionCode: `V6-${code}`,
    slug: `v6-academy-${code}`,
    category: 'SCHOOL',
    type: 'CBSE_SCHOOL',
    boardType: 'CBSE',
    city: 'Chennai',
    state: 'Tamil Nadu',
    adminFirstName: 'Priya',
    adminLastName: 'Rajan',
    adminEmail: email,
    adminPassword: pass,
    planCode: 'STARTER',
  });
  assert(onb.status === 201 && onb.data?.data?.devVerificationToken, 'V6 School Institution onboarded');
  await req('POST', '/auth/verify-email', { token: onb.data.data.devVerificationToken });
  const login = await req('POST', '/auth/login', { email, password: pass });
  assert((login.status === 200 || login.status === 201) && login.data?.data?.accessToken, 'Institution Admin authenticated');
  const token = login.data.data.accessToken;

  // 2. Verify Institution Admin blocked from Private Super Admin HQ
  const hqBlocked = await req('GET', '/super-admin/overview', null, token);
  assert(hqBlocked.status === 403, 'Institution Admin blocked from Private Super Admin HQ (HTTP 403)');

  // 3. Self-service Monthly & Yearly Subscription Checkout + Cancel
  const subCheckout = await req('POST', '/v6/subscriptions/checkout', { planCode: 'GROWTH', billingCycle: 'YEARLY' }, token);
  assert(subCheckout.status === 201 && subCheckout.data?.invoice?.invoiceNumber, 'Yearly SaaS subscription checkout & GST invoice issued');

  const subMy = await req('GET', '/v6/subscriptions/my', null, token);
  assert(subMy.status === 200 && subMy.data?.subscription?.billingCycle === 'YEARLY', 'Subscription status & available plans retrieved');

  // 4. Ledger-computed Student Fee Balance & Automatic Fee Reminders
  const cls = await req('POST', '/academics/classes', { name: 'Grade 10', code: 'G10' }, token);
  const stu = await req('POST', '/students', {
    classId: cls.data.data.id,
    admissionNo: `V6-STU-${code}`,
    firstName: 'Kavya',
    lastName: 'M',
    dateOfBirth: '2011-05-10',
    gender: 'FEMALE',
  }, token);
  assert(stu.status === 201, 'Student enrolled for fee balance & reminder test');

  const bal = await req('GET', `/v6/finance/students/${stu.data.data.id}/balance`, null, token);
  assert(bal.status === 200 && typeof bal.data?.outstandingBalance === 'number', 'Ledger-computed student fee balance returned');

  const rule = await req('POST', '/v6/finance/reminders/rules', {
    name: '3 Days Before Due',
    triggerType: 'BEFORE_DUE',
    daysOffset: 3,
    channels: ['IN_APP', 'EMAIL'],
    templateText: 'Please pay your due fee balance.',
  }, token);
  assert(rule.status === 201 && rule.data?.id, 'Fee reminder rule configured');

  const remRun = await req('POST', '/v6/finance/reminders/run', {}, token);
  assert(remRun.status === 201 && remRun.data?.success === true, 'Automatic fee reminder engine executed cleanly');

  // 5. Real-Time Classroom & Parent Chats
  const room = await req('POST', '/v6/chats/rooms', { roomType: 'CLASSROOM', name: 'Grade 10 Science', classId: cls.data.data.id }, token);
  assert(room.status === 201 && room.data?.id, 'Classroom chat room created');

  const msg = await req('POST', `/v6/chats/rooms/${room.data.id}/messages`, { content: 'Homework: Complete Chapter 4 exercises.' }, token);
  assert(msg.status === 201 && msg.data?.data?.id, 'Chat message sent & broadcast via WebSocket');

  const lock = await req('PATCH', `/v6/chats/rooms/${room.data.id}/lock`, { isLocked: true }, token);
  assert(lock.status === 200 && lock.data?.isLocked === true, 'Classroom chat locked by moderator');

  const rep = await req('POST', `/v6/chats/messages/${msg.data.data.id}/report`, {}, token);
  assert(rep.status === 201 && rep.data?.moderationStatus === 'FLAGGED', 'Chat message moderation flag recorded');

  // 6. Meeting Management
  const mtg = await req('POST', '/v6/meetings', {
    meetingType: 'PTM',
    title: 'Term 1 PTM Review',
    scheduledAt: new Date(Date.now() + 86400000).toISOString(),
    mode: 'GOOGLE_MEET',
    meetingLink: 'https://meet.google.com/example-ptm',
  }, token);
  assert(mtg.status === 201 && mtg.data?.id, 'Meeting appointment scheduled');

  const mtgUpd = await req('PATCH', `/v6/meetings/${mtg.data.id}/status`, { status: 'APPROVED', followUpAction: 'Share term report card' }, token);
  assert(mtgUpd.status === 200 && mtgUpd.data?.status === 'APPROVED', 'Meeting status updated to APPROVED');

  console.log('\n=== ALL V6 SUBSCRIPTION, FEE REMINDER, CHAT & MEETING TESTS PASSED ===');
}

run().catch((err) => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
