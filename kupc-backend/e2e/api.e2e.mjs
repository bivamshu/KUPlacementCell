/**
 * Full product journey over HTTP against `npm run stack:local`.
 * Run: npm run test:e2e   (needs the stack running)
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { before, test } from 'node:test';
import pg from 'pg';

const API = process.env.API_URL ?? 'http://127.0.0.1:5055/api/v1';
const GATEWAY = 'http://127.0.0.1:54321';
const run = randomUUID().slice(0, 8);
const password = 'Correct-horse-9';
const db = new pg.Pool({ connectionString: 'postgres://postgres:postgres@127.0.0.1:54329/postgres', allowExitOnIdle: true });
db.on('error', () => {});

const PDF = new Blob(['%PDF-1.4 test document'], { type: 'application/pdf' });

async function call(method, path, { token, body, status = [200, 201] } = {}) {
  const isForm = body instanceof FormData;
  const response = await fetch(API + path, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}) },
    body: isForm ? body : body && JSON.stringify(body)
  });
  const json = await response.json();
  assert.ok([status].flat().includes(response.status), `${method} ${path} -> ${response.status}, wanted ${status}: ${JSON.stringify(json)}`);
  return json.data;
}

async function lastMail(to, matching = /./) {
  for (let i = 0; i < 20; i += 1) {
    const mails = await (await fetch(`${GATEWAY}/_test/mails?to=${encodeURIComponent(to)}`)).json();
    const mail = mails.filter((m) => matching.test(m.subject + m.text)).at(-1);
    if (mail) return mail;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`No mail to ${to}`);
}

const login = async (email, pass = password) => (await call('POST', '/auth/login', { body: { email, password: pass } })).access_token;

async function signUpStudent(name) {
  const email = `${name}.${run}@student.ku.edu.np`;
  await call('POST', '/auth/register/student', { body: { email, full_name: name, password } });
  const otp = (await lastMail(email)).text.match(/\b\d{6}\b/)[0];
  await call('POST', '/auth/verify-otp', { body: { email, otp } });
  const token = await login(email);
  return { email, token, id: (await call('GET', '/auth/me', { token })).id };
}

async function signUpCompany(name) {
  const email = `${name}.${run}@example.com`;
  await call('POST', '/auth/register/company', { body: { email, company_name: `${name} ${run}`, password } });
  const token = await login(email);
  return { email, token, id: (await call('GET', '/auth/me', { token })).id };
}

let admin, student, other, company, rival, jobId, conversationId;

before(async () => {
  const data = await call('POST', '/auth/admin/login', { body: { email: 'admin@kupc.local', password: 'local-admin-password' } });
  admin = data.access_token;
  [student, other, company, rival] = await Promise.all([
    signUpStudent('asha'),
    signUpStudent('bikash'),
    signUpCompany('acme'),
    signUpCompany('rival')
  ]);
});

const job = { title: 'Backend Intern', description: 'Build the placement platform APIs with us.', location: 'Dhulikhel', job_type: 'internship', min_cgpa: 3 };

test('company verification: upload, reject with a note, resubmit, approve', async () => {
  const upload = (blob, status) => {
    const body = new FormData();
    body.set('document_type', 'registration_certificate');
    body.set('file', blob, 'certificate.pdf');
    return call('POST', '/companies/me/verification-documents', { token: company.token, body, status });
  };

  await upload(new Blob(['<html>not a pdf']), 400);
  const document = await upload(PDF);
  await call('POST', '/jobs', { token: company.token, body: job, status: 403 });

  const queue = await call('GET', '/admin/companies?status=pending&limit=100', { token: admin });
  const pending = queue.items.find((item) => item.id === company.id);
  assert.equal(pending.documents[0].id, document.id);

  const { url } = await call('GET', `/admin/verification-documents/${document.id}/url`, { token: admin });
  assert.match(await (await fetch(url)).text(), /^%PDF/);
  await call('GET', `/admin/verification-documents/${document.id}/url`, { token: company.token, status: 403 });

  await call('POST', `/admin/companies/${company.id}/review`, { token: admin, body: { status: 'rejected' }, status: 400 });
  await call('POST', `/admin/companies/${company.id}/review`, { token: admin, body: { status: 'rejected', note: 'Certificate is unreadable' } });
  const rejected = await call('GET', '/companies/me', { token: company.token });
  assert.deepEqual([rejected.verification_status, rejected.verification_note], ['rejected', 'Certificate is unreadable']);
  await lastMail(company.email, /unreadable/);

  await upload(PDF);
  assert.equal((await call('GET', '/companies/me', { token: company.token })).verification_status, 'pending');
  for (const id of [company.id, rival.id]) {
    await call('POST', `/admin/companies/${id}/review`, { token: admin, body: { status: 'approved' } });
  }
  assert.equal((await call('GET', '/companies/me', { token: company.token })).verification_note, null);
});

test('job feed: filters, swipe, history and exclusion', async () => {
  jobId = (await call('POST', '/jobs', { token: company.token, body: job })).id;
  const feed = (query = '') => call('GET', `/jobs?limit=50${query}`, { token: student.token });
  assert.ok(!(await feed()).some((item) => item.id === jobId), 'drafts are hidden');
  await call('POST', `/jobs/me/${jobId}/publish`, { token: company.token });

  assert.ok((await feed('&q=backend&job_type=internship&location=dhulikhel')).some((item) => item.id === jobId));
  assert.ok(!(await feed('&q=100%25')).some((item) => item.id === jobId), '% is not a wildcard');

  await call('POST', '/swipes', { token: student.token, body: { job_id: jobId, direction: 'right' } });
  await call('POST', '/swipes', { token: student.token, body: { job_id: jobId, direction: 'right' }, status: 409 });
  await call('POST', '/swipes', { token: company.token, body: { job_id: jobId, direction: 'right' }, status: 403 });
  assert.ok(!(await feed()).some((item) => item.id === jobId));
  assert.equal((await call('GET', '/swipes/me', { token: student.token }))[0].job_id, jobId);
});

test('resume is visible only to a company the student liked', async () => {
  const resumeId = randomUUID();
  await db.query(`INSERT INTO resumes (id, student_id, file_url, file_name) VALUES ($1, $2, $3, 'cv.pdf')`, [resumeId, student.id, `${student.id}/cv.pdf`]);
  await db.query('UPDATE students SET resume_id = $1 WHERE id = $2', [resumeId, student.id]);
  await fetch(`${GATEWAY}/storage/v1/object/resumes/${student.id}/cv.pdf`, { method: 'POST', body: PDF });
  const link = await call('GET', `/students/${student.id}/resume`, { token: company.token });
  assert.match(await (await fetch(link.url)).text(), /^%PDF/);
  await call('GET', `/students/${student.id}/resume`, { token: rival.token, status: 404 });
  await call('GET', `/students/${student.id}/resume`, { token: other.token, status: 403 });
});

test('match opens a chat and notifies the student', async () => {
  await call('POST', '/matches', { token: company.token, body: { job_id: jobId, student_id: other.id }, status: [400, 403, 404, 409] });
  const match = await call('POST', '/matches', { token: company.token, body: { job_id: jobId, student_id: student.id } });

  const [mine] = await call('GET', '/conversations/me', { token: student.token });
  conversationId = mine.id;
  assert.equal(mine.match_id, match.id);
  const ensured = await Promise.all(
    [student, company].map(({ token }) => call('POST', '/conversations/ensure', { token, body: { match_id: match.id } }))
  );
  assert.deepEqual(ensured.map(({ id }) => id), [conversationId, conversationId]);
  await call('POST', '/conversations/ensure', { token: other.token, body: { match_id: match.id }, status: 404 });

  const notifications = await call('GET', '/notifications', { token: student.token });
  assert.equal(notifications.filter(({ type }) => type === 'match').length, 1);
});

test('chat: send, page, unread counts, read receipts, privacy', async () => {
  const path = `/conversations/${conversationId}`;
  for (let i = 1; i <= 5; i += 1) {
    await call('POST', `${path}/messages`, { token: student.token, body: { content: `message ${i}` } });
  }
  const text = (messages) => messages.map(({ content }) => content.at(-1)).join('');
  const newest = await call('GET', `${path}/messages?limit=2`, { token: company.token });
  assert.equal(text(newest), '45');
  const older = await call('GET', `${path}/messages?limit=10&before=${newest[0].id}`, { token: company.token });
  assert.equal(text(older), '123');

  const summary = async (token) => (await call('GET', '/conversations/me', { token }))[0];
  assert.equal((await summary(company.token)).unread_count, 5);
  assert.equal((await summary(student.token)).unread_count, 0);
  assert.equal((await summary(student.token)).last_message.content, 'message 5');
  assert.equal((await call('GET', '/notifications', { token: company.token })).filter(({ type }) => type === 'message').length, 1);

  assert.deepEqual(await call('POST', `${path}/read`, { token: company.token }), { updated: 5 });
  assert.equal((await summary(company.token)).unread_count, 0);
  assert.ok((await call('GET', `${path}/messages`, { token: student.token })).every(({ read_at }) => read_at));

  for (const { token } of [other, rival]) {
    await call('GET', `${path}/messages`, { token, status: 404 });
    await call('POST', `${path}/messages`, { token, body: { content: 'let me in' }, status: 404 });
  }
});

test('dashboards and admin analytics count real activity', async () => {
  const studentBoard = await call('GET', '/dashboard/student', { token: student.token });
  assert.deepEqual([studentBoard.match_count, studentBoard.liked_count], [1, 1]);
  const companyBoard = await call('GET', '/dashboard/company', { token: company.token });
  assert.deepEqual([companyBoard.open_jobs, companyBoard.match_count, companyBoard.jobs[0].title], [1, 1, job.title]);
  const overview = await call('GET', '/admin/overview', { token: admin });
  assert.ok(overview.matches >= 1 && overview.messages >= 5);
  const days = await call('GET', '/admin/activity?days=7', { token: admin });
  assert.equal(days.length, 7);
  assert.ok(days.at(-1).signups >= 4 && days.at(-1).active_users >= 4);
  await call('GET', '/admin/overview', { token: student.token, status: 403 });
});

test('reports and suspension', async () => {
  const report = { target_user_id: rival.id, reason: 'Asked me for money to interview' };
  await call('POST', '/reports', { token: student.token, body: report });
  await call('POST', '/reports', { token: student.token, body: report, status: 409 });
  await call('POST', '/reports', { token: student.token, body: { ...report, target_user_id: other.id }, status: 404 });

  const reports = await call('GET', '/admin/reports?status=open&limit=100', { token: admin });
  const mine = reports.items.find(({ target_user_id }) => target_user_id === rival.id);
  assert.equal(mine.reporter.email, student.email);
  await call('PATCH', `/admin/reports/${mine.id}`, { token: admin, body: { status: 'reviewed' } });

  await call('PATCH', `/admin/users/${rival.id}/status`, { token: admin, body: { status: 'suspended', reason: 'Charging candidates' } });
  await call('GET', '/auth/me', { token: rival.token, status: [401, 403] });
  await call('POST', '/auth/login', { body: { email: rival.email, password }, status: 403 });
  await call('GET', `/companies/${rival.id}`, { token: student.token, status: 404 });

  await call('PATCH', `/admin/users/${rival.id}/status`, { token: admin, body: { status: 'active' } });
  await login(rival.email);

  const found = await call('GET', `/admin/users?q=${encodeURIComponent(rival.email)}`, { token: admin });
  assert.equal(found.total, 1);
  const audit = await call('GET', '/admin/audit-logs?limit=100', { token: admin });
  assert.ok(audit.items.filter(({ target_id }) => target_id === rival.id).length >= 3);
});

test('account: resend code, reset, change password, delete', async () => {
  const email = `late.${run}@student.ku.edu.np`;
  await call('POST', '/auth/register/student', { body: { email, full_name: 'Late', password } });
  await call('POST', '/auth/resend-otp', { body: { email }, status: 429 });
  await call('POST', '/auth/resend-otp', { body: { email: `nobody.${run}@student.ku.edu.np` } });

  await call('POST', '/auth/forgot-password', { body: { email: `nobody.${run}@example.com` } });
  await call('POST', '/auth/forgot-password', { body: { email: other.email } });
  const token = (await lastMail(other.email, /reset-password/)).text.match(/token=([\w%.-]+)/)[1];
  const next = 'Another-horse-10';
  await call('POST', '/auth/reset-password', { body: { token, password: next } });
  await call('POST', '/auth/reset-password', { body: { token, password: next }, status: 400 });
  await call('GET', '/auth/me', { token: other.token, status: 401 });

  other.token = await login(other.email, next);
  await call('POST', '/auth/change-password', { token: other.token, body: { current_password: 'wrong', new_password: password }, status: 400 });
  await call('POST', '/auth/change-password', { token: other.token, body: { current_password: next, new_password: password } });

  other.token = await login(other.email);
  await call('DELETE', '/auth/me', { token: other.token, body: { password: 'wrong' }, status: 400 });
  await call('DELETE', '/auth/me', { token: other.token, body: { password } });
  await call('POST', '/auth/login', { body: { email: other.email, password }, status: 401 });

  await call('DELETE', '/auth/me', { token: company.token, body: { password } });
  const files = await (await fetch(`${GATEWAY}/_test/files`)).json();
  assert.ok(!files.some((file) => file.includes(company.id)), 'documents are removed with the account');
  assert.deepEqual(await call('GET', '/conversations/me', { token: student.token }), []);
});

test('the public database API gives nothing to anonymous or signed-in clients', async () => {
  const session = await (
    await fetch(`${GATEWAY}/auth/v1/token?grant_type=password`, { method: 'POST', body: JSON.stringify({ email: rival.email, password }) })
  ).json();
  const headers = { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' };

  const update = await fetch(`${GATEWAY}/rest/v1/companies?id=eq.${rival.id}`, { method: 'PATCH', headers, body: JSON.stringify({ verification_note: 'hacked' }) });
  assert.ok(!update.ok || (await update.json()).length === 0, 'a company cannot edit its own row directly');

  for (const name of ['admin_overview', 'list_conversations']) {
    const response = await fetch(`${GATEWAY}/rest/v1/rpc/${name}`, { method: 'POST', headers, body: name === 'list_conversations' ? JSON.stringify({ p_user_id: student.id }) : '{}' });
    assert.ok([401, 403, 404].includes(response.status), `${name} -> ${response.status}`);
  }
  for (const table of ['password_reset_tokens', 'admin_audit_logs', 'student_otps', 'messages']) {
    const response = await fetch(`${GATEWAY}/rest/v1/${table}?select=*`, { headers });
    assert.ok(!response.ok || (await response.json()).length === 0, `${table} is exposed`);
  }
});
