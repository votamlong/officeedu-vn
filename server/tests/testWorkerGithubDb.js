import assert from 'node:assert/strict';
import worker from '../../worker/index.js';

// Mock GitHub Contents API in memory to verify full GitHub DB lifecycle
const files = new Map();
let shaCounter = 1;

const origFetch = globalThis.fetch;
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.startsWith('https://api.github.com/repos/votamlong/officeedu-db/contents/')) {
    const method = (opts.method || 'GET').toUpperCase();
    const key = u.split('?')[0];
    if (method === 'GET') {
      const entry = files.get(key);
      if (!entry) return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
      return new Response(JSON.stringify({ content: entry.content, sha: entry.sha }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (method === 'PUT') {
      const body = JSON.parse(opts.body);
      const existing = files.get(key);
      if (existing && body.sha !== existing.sha) {
        return new Response(JSON.stringify({ message: 'SHA mismatch' }), { status: 409 });
      }
      const nextSha = `sha-${shaCounter++}`;
      files.set(key, { content: body.content, sha: nextSha });
      return new Response(JSON.stringify({ content: { sha: nextSha } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  }
  return origFetch(url, opts);
};

async function run() {
  // Omit JWT_SECRET intentionally to match production Cloudflare Worker defaults
  const env = {
    GITHUB_TOKEN: 'ghp_test_token',
    GITHUB_DB_REPO: 'votamlong/officeedu-db',
  };

  // 1. Health reports github-db liveDb=true
  const h = await (await worker.fetch(new Request('https://officeedu-vn.votamlong.workers.dev/api/health'), env)).json();
  assert.equal(h.liveDb, true);
  assert.equal(h.mode, 'github-db');

  // 2. Student registers from another PC -> auto-initializes data/officeedu-db.json and saves student
  const regRes = await worker.fetch(
    new Request('https://officeedu-vn.votamlong.workers.dev/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Lê Bảo Châu',
        grade: 6,
        className: '6A4',
        username: 'chau6a4',
        password: 'password123',
      }),
    }),
    env
  );
  assert.equal(regRes.status, 201);
  const reg = await regRes.json();
  assert.equal(reg.user.fullName, 'Lê Bảo Châu');

  // 3. Student completes ex-word-1 at 10/10
  const exList = await (await worker.fetch(new Request('https://officeedu-vn.votamlong.workers.dev/api/exercises'), env)).json();
  const exWord1 = exList.exercises.find((e) => e.id === 'ex-word-1');
  const gradeRes = await worker.fetch(
    new Request('https://officeedu-vn.votamlong.workers.dev/api/grade/ex-word-1', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${reg.token}` },
      body: JSON.stringify({ state: exWord1.solutionState }),
    }),
    env
  );
  assert.equal((await gradeRes.json()).report.totalScore, 10);

  // 4. Teacher logs in from anywhere -> sees Lê Bảo Châu with Word = 10
  const tea = await (
    await worker.fetch(
      new Request('https://officeedu-vn.votamlong.workers.dev/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'giaovien', password: '123456' }),
      }),
      env
    )
  ).json();

  const roster = await (
    await worker.fetch(
      new Request('https://officeedu-vn.votamlong.workers.dev/api/teacher/students', {
        headers: { Authorization: `Bearer ${tea.token}` },
      }),
      env
    )
  ).json();

  const found = roster.students.find((s) => s.username === 'chau6a4');
  assert.ok(found, 'Giáo viên phải nhận được tài khoản học sinh lưu trên GitHub DB');
  assert.equal(found.wordScore, 10, 'Giáo viên phải thấy điểm Word 10/10');

  // 5. Student & Teacher change-password + Teacher reset-password on GitHub DB
  const stuChg = await worker.fetch(
    new Request('https://officeedu-vn.votamlong.workers.dev/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${reg.token}` },
      body: JSON.stringify({ currentPassword: 'password123', newPassword: 'chauNew456' }),
    }),
    env
  );
  assert.equal(stuChg.status, 200);
  const oldStuLogin = await worker.fetch(
    new Request('https://officeedu-vn.votamlong.workers.dev/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'chau6a4', password: 'password123' }),
    }),
    env
  );
  assert.equal(oldStuLogin.status, 401);
  const newStuLogin = await worker.fetch(
    new Request('https://officeedu-vn.votamlong.workers.dev/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'chau6a4', password: 'chauNew456' }),
    }),
    env
  );
  assert.equal(newStuLogin.status, 200);

  const teaChg = await worker.fetch(
    new Request('https://officeedu-vn.votamlong.workers.dev/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tea.token}` },
      body: JSON.stringify({ currentPassword: '123456', newPassword: 'gvNew789' }),
    }),
    env
  );
  assert.equal(teaChg.status, 200);
  const teaNewLogin = await worker.fetch(
    new Request('https://officeedu-vn.votamlong.workers.dev/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'giaovien', password: 'gvNew789' }),
    }),
    env
  );
  assert.equal(teaNewLogin.status, 200);

  const resetRes = await worker.fetch(
    new Request(`https://officeedu-vn.votamlong.workers.dev/api/teacher/students/${found.id}/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tea.token}` },
      body: JSON.stringify({ newPassword: 'resetByTeacher1' }),
    }),
    env
  );
  assert.equal(resetRes.status, 200);
  const stuResetLogin = await worker.fetch(
    new Request('https://officeedu-vn.votamlong.workers.dev/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'chau6a4', password: 'resetByTeacher1' }),
    }),
    env
  );
  assert.equal(stuResetLogin.status, 200);

  // 6. Multi-teacher account creation, login, reset-password, and deletion
  const createTeaRes = await worker.fetch(
    new Request('https://officeedu-vn.votamlong.workers.dev/api/teacher/teachers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tea.token}` },
      body: JSON.stringify({
        username: 'gv_minhtran',
        password: 'gvPass2026',
        fullName: 'Thầy Trần Văn Minh',
        department: 'Tổ Tin học THCS',
      }),
    }),
    env
  );
  assert.equal(createTeaRes.status, 201);
  const createdTea = await createTeaRes.json();

  const newTeaLogin = await (
    await worker.fetch(
      new Request('https://officeedu-vn.votamlong.workers.dev/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'gv_minhtran', password: 'gvPass2026' }),
      }),
      env
    )
  ).json();
  assert.equal(newTeaLogin.user.role, 'teacher');

  const teaList = await (
    await worker.fetch(
      new Request('https://officeedu-vn.votamlong.workers.dev/api/teacher/teachers', {
        headers: { Authorization: `Bearer ${newTeaLogin.token}` },
      }),
      env
    )
  ).json();
  assert.ok(teaList.teachers.some((t) => t.username === 'gv_minhtran'));

  const delTeaRes = await worker.fetch(
    new Request(`https://officeedu-vn.votamlong.workers.dev/api/teacher/teachers/${createdTea.teacher.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tea.token}` },
    }),
    env
  );
  assert.equal(delTeaRes.status, 200);

  console.log('GitHub Repo JSON Live DB test PASSED:', found);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
