import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker from '../../worker/index.js';

// Lightweight Cloudflare D1 adapter backed by in-memory node:sqlite
function createMockD1() {
  const sqlite = new DatabaseSync(':memory:');
  const wrapStmt = (sql, bound = []) => ({
    bind(...params) {
      return wrapStmt(sql, params);
    },
    async first() {
      const stmt = sqlite.prepare(sql);
      return stmt.get(...bound) ?? null;
    },
    async all() {
      const stmt = sqlite.prepare(sql);
      return { results: stmt.all(...bound) };
    },
    async run() {
      const stmt = sqlite.prepare(sql);
      const info = stmt.run(...bound);
      return { meta: { last_row_id: Number(info.lastInsertRowid) } };
    },
  });

  return {
    prepare(sql) {
      return wrapStmt(sql);
    },
    async batch(stmts) {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      return out;
    },
  };
}

async function run() {
  const db = createMockD1();
  const env = { DB: db, JWT_SECRET: 'test-secret' };

  // 1. Health check with D1 bound
  const healthRes = await worker.fetch(new Request('https://officeedu-vn.votamlong.workers.dev/api/health'), env);
  const health = await healthRes.json();
  assert.equal(health.liveDb, true);
  assert.equal(health.mode, 'cloudflare-d1');

  // 2. Student registers from another device
  const regRes = await worker.fetch(
    new Request('https://officeedu-vn.votamlong.workers.dev/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Trần Thanh Tú',
        grade: 8,
        className: '8A5',
        username: 'tu8a5',
        password: 'password123',
      }),
    }),
    env
  );
  assert.equal(regRes.status, 201);
  const regData = await regRes.json();
  assert.ok(regData.token);
  assert.equal(regData.user.fullName, 'Trần Thanh Tú');

  // 3. Student submits an exercise & earns score/XP
  const exList = await (await worker.fetch(new Request('https://officeedu-vn.votamlong.workers.dev/api/exercises'), env)).json();
  const ex1 = exList.exercises.find((e) => e.id === 'ex-excel-1');
  const gradeRes = await worker.fetch(
    new Request('https://officeedu-vn.votamlong.workers.dev/api/grade/ex-excel-1', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regData.token}`,
      },
      body: JSON.stringify({ state: ex1.solutionState }),
    }),
    env
  );
  const gradeData = await gradeRes.json();
  assert.equal(gradeData.report.totalScore, 10);

  // 4. Teacher logs in from anywhere and immediately sees Trần Thanh Tú + 10/10 Excel score!
  const teaLoginRes = await worker.fetch(
    new Request('https://officeedu-vn.votamlong.workers.dev/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'giaovien', password: '123456' }),
    }),
    env
  );
  const teaLogin = await teaLoginRes.json();
  assert.ok(teaLogin.token);

  const rosterRes = await worker.fetch(
    new Request('https://officeedu-vn.votamlong.workers.dev/api/teacher/students', {
      headers: { Authorization: `Bearer ${teaLogin.token}` },
    }),
    env
  );
  const roster = await rosterRes.json();
  const foundStu = roster.students.find((s) => s.username === 'tu8a5');
  assert.ok(foundStu, 'Giáo viên phải thấy học sinh vừa đăng ký từ nơi khác');
  assert.equal(foundStu.excelScore, 10, 'Giáo viên phải thấy điểm 10 Excel của học sinh');

  // 5. Password change (student & teacher) + teacher reset student password on D1
  const stuChg = await worker.fetch(
    new Request('https://officeedu-vn.votamlong.workers.dev/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${regData.token}` },
      body: JSON.stringify({ currentPassword: 'password123', newPassword: 'tuNew456' }),
    }),
    env
  );
  assert.equal(stuChg.status, 200);
  const stuNewLogin = await worker.fetch(
    new Request('https://officeedu-vn.votamlong.workers.dev/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'tu8a5', password: 'tuNew456' }),
    }),
    env
  );
  assert.equal(stuNewLogin.status, 200);

  const teaChg = await worker.fetch(
    new Request('https://officeedu-vn.votamlong.workers.dev/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${teaLogin.token}` },
      body: JSON.stringify({ currentPassword: '123456', newPassword: 'gvD1New' }),
    }),
    env
  );
  assert.equal(teaChg.status, 200);

  const teaReset = await worker.fetch(
    new Request(`https://officeedu-vn.votamlong.workers.dev/api/teacher/students/${foundStu.id}/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${teaLogin.token}` },
      body: JSON.stringify({ newPassword: 'tuReset999' }),
    }),
    env
  );
  assert.equal(teaReset.status, 200);
  const stuAfterReset = await worker.fetch(
    new Request('https://officeedu-vn.votamlong.workers.dev/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'tu8a5', password: 'tuReset999' }),
    }),
    env
  );
  assert.equal(stuAfterReset.status, 200);

  // 6. Multi-teacher management on D1
  const createTeaRes = await worker.fetch(
    new Request('https://officeedu-vn.votamlong.workers.dev/api/teacher/teachers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${teaLogin.token}` },
      body: JSON.stringify({
        username: 'gv_thao',
        password: 'gvThao2026',
        fullName: 'Cô Phạm Thu Thảo',
        department: 'Tổ Tin học THCS',
      }),
    }),
    env
  );
  assert.equal(createTeaRes.status, 201);
  const createdTea = await createTeaRes.json();

  const newTeaLogin = await worker.fetch(
    new Request('https://officeedu-vn.votamlong.workers.dev/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'gv_thao', password: 'gvThao2026' }),
    }),
    env
  );
  assert.equal(newTeaLogin.status, 200);

  const resetTeaRes = await worker.fetch(
    new Request(`https://officeedu-vn.votamlong.workers.dev/api/teacher/teachers/${createdTea.teacher.id}/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${teaLogin.token}` },
      body: JSON.stringify({ newPassword: 'gvThaoReset' }),
    }),
    env
  );
  assert.equal(resetTeaRes.status, 200);

  const delTeaRes = await worker.fetch(
    new Request(`https://officeedu-vn.votamlong.workers.dev/api/teacher/teachers/${createdTea.teacher.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${teaLogin.token}` },
    }),
    env
  );
  assert.equal(delTeaRes.status, 200);

  console.log('Cloudflare Worker + D1 multi-user live sync test PASSED:', foundStu);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
