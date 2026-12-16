// Integration tests: the six system reports (one per module), their access rules and CSV export.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, Client, loggedIn } from '../helpers/harness.mjs';
import { ADMIN, STAFF } from '../fixtures/synthetic.mjs';

const pw = Object.fromEntries(STAFF.map((s) => [s.username, s.password]));
const put = (c, key, value) => c.call('PUT', `/api/state/${key}`, { value: JSON.stringify(value) });
const IDS = ['enrollment-by-course', 'student-standing', 'grade-distribution', 'instructor-workload', 'room-utilisation', 'portal-approvals'];

async function seedPortals(admin) {
  await put(admin, 'cck_rooms_shared', [
    { id: 'R1', name: 'Classroom R1', type: 'classroom', capacity: 35 },
    { id: 'L1', name: 'Lab L1', type: 'lab', capacity: 24 },
    { id: 'R9', name: 'Empty room', type: 'classroom', capacity: 30 }]);
  const slot = (days, mins) => ({ days, start: '08:00', end: '09:15', mins });
  await put(admin, 'cck_alloc_timetable_v1', { entries: {
    CSIT1100: [{ iid: 'INS1', lecSlot: slot(['Su', 'T'], 75), lecRoom: 'R1', labSlot: slot(['W'], 120), labRoom: 'L1' }],
    CSIT2300: [{ iid: 'INS2', lecSlot: slot(['M', 'W'], 75), lecRoom: 'R1', labSlot: null, labRoom: '' }] }, conflicts: 0, conflictList: [] });
  await put(admin, 'cck_assignments_v3', { spring2026: { INS1: ['CSIT1100', 'CSIT2300'], INS2: ['CSIT2300'] } });
  await put(admin, 'cck_reg2_inst', { INS1: { name: 'Instructor One', employment: 'Full-Time', maxCredits: 12 }, INS2: { name: 'Instructor Two', employment: 'Part-Time', maxCredits: 6 } });
}

test('IT-43 the admin can list and run all six reports; every row matches its columns', async () => {
  const { env } = await makeEnv();
  const admin = await loggedIn(env, ADMIN.username, ADMIN.password);
  await seedPortals(admin);
  const list = await admin.call('GET', '/api/reports');
  assert.equal(list.status, 200);
  assert.deepEqual(list.data.reports.map((r) => r.id), IDS);
  for (const id of IDS) {
    const r = await admin.call('GET', `/api/reports/${id}`);
    assert.equal(r.status, 200, id);
    assert.ok(r.data.rows.length > 0, `${id} has rows`);
    for (const row of r.data.rows) assert.equal(row.length, r.data.columns.length, `${id} row width`);
  }
});

test('IT-44 reports are admin-only: staff and students get 403, visitors 401, unknown reports 404', async () => {
  const { env, people } = await makeEnv();
  for (const u of ['hod', 'reg1', 'reg2', 'facility', 'nehad']) {
    const c = await loggedIn(env, u, pw[u], `10.20.0.${u.length}`);
    assert.equal((await c.call('GET', '/api/reports/student-standing')).status, 403, u);
    assert.equal((await c.call('GET', '/api/reports')).status, 403, u);
  }
  const s = await loggedIn(env, people[0].student_id, people[0].civil_id, '10.20.1.1');
  assert.equal((await s.call('GET', '/api/reports/enrollment-by-course')).status, 403);
  assert.equal((await new Client(env, '10.20.1.2').call('GET', '/api/reports/enrollment-by-course')).status, 401);
  const admin = await loggedIn(env, ADMIN.username, ADMIN.password, '10.20.1.3');
  assert.equal((await admin.call('GET', '/api/reports/constructor')).status, 404);
  assert.equal((await admin.call('GET', '/api/reports/no-such-report')).status, 404);
});

test('IT-45 the enrollment and student reports add up to the database totals', async () => {
  const { env } = await makeEnv({ students: 30 });
  const admin = await loggedIn(env, ADMIN.username, ADMIN.password);
  const n = env.DB.db.prepare('SELECT COUNT(*) AS n FROM enrollments').get().n;
  const e = (await admin.call('GET', '/api/reports/enrollment-by-course')).data;
  assert.equal(e.rows.reduce((a, r) => a + r[3], 0), n);
  const s = (await admin.call('GET', '/api/reports/student-standing')).data;
  assert.equal(s.rows.reduce((a, r) => a + r[2], 0), 30);
  const g = (await admin.call('GET', '/api/reports/grade-distribution')).data;
  assert.equal(g.rows.reduce((a, r) => a + r[1], 0), env.DB.db.prepare('SELECT COUNT(*) AS n FROM historical_grades').get().n);
});

test('IT-46 workload and room reports read the portals\' saved data correctly', async () => {
  const { env } = await makeEnv();
  const admin = await loggedIn(env, ADMIN.username, ADMIN.password);
  await seedPortals(admin);
  const w = Object.fromEntries((await admin.call('GET', '/api/reports/instructor-workload')).data.rows.map((r) => [r[0], r]));
  assert.equal(w.INS1[1], 'Instructor One');
  assert.equal(w.INS1[3], 2);
  assert.equal(w.INS1[4], 6);      // two 3-credit courses
  assert.equal(w.INS1[6], 50);     // 6 of 12 credits
  const rooms = Object.fromEntries((await admin.call('GET', '/api/reports/room-utilisation')).data.rows.map((r) => [r[0], r]));
  assert.equal(rooms.R1[4], 2);
  assert.equal(rooms.R1[5], 5);    // 2 × 75 + 2 × 75 minutes
  assert.equal(rooms.L1[5], 2);    // one 120-minute lab
  assert.equal(rooms.R9[4], 0);    // unused rooms are still listed
});

test('IT-47 the approval report shows each portal\'s status for the semester', async () => {
  const { env } = await makeEnv();
  const reg1 = await loggedIn(env, 'reg1', pw.reg1, '10.21.0.1');
  await put(reg1, 'cck_reg1_status', { spring2026: 'submitted' });
  const admin = await loggedIn(env, ADMIN.username, ADMIN.password, '10.21.0.2');
  await put(admin, 'cck_hod_status_v3', { spring2026: 'approved' });
  const rows = Object.fromEntries((await admin.call('GET', '/api/reports/portal-approvals')).data.rows.map((r) => [r[0], r]));
  assert.equal(rows['Registration 1'][1], 'submitted');
  assert.equal(rows.HOD[1], 'approved');
  assert.equal(rows.Facility[1], 'not submitted');
});

test('IT-48 CSV download has the right headers and cannot carry spreadsheet formulas', async () => {
  const { env } = await makeEnv();
  const admin = await loggedIn(env, ADMIN.username, ADMIN.password);
  await put(admin, 'cck_reg2_inst', { INS1: { name: '=HYPERLINK("http://x")', maxCredits: 9 } });
  await put(admin, 'cck_assignments_v3', { spring2026: { INS1: ['CSIT1100'] } });
  const r = await admin.call('GET', '/api/reports/instructor-workload?format=csv');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/csv/);
  assert.match(r.headers.get('content-disposition'), /attachment; filename="cck-instructor-workload-\d{4}-\d{2}-\d{2}\.csv"/);
  const lines = r.data.trim().split('\r\n');
  assert.equal(lines[0], 'Instructor ID,Instructor,Employment,Courses,Credit hours,Max credits,Load %');
  assert.ok(lines[1].includes(`"'=HYPERLINK(""http://x"")"`), lines[1]);
});
