import { DRIVE_FOLDERS, calculateLevelFromXp } from '../shared/constants.js';
import { LESSONS } from '../shared/lessonsData.js';
import { EXERCISES } from '../shared/exercisesData.js';
import { gradeSubmission } from '../shared/autoGrader.js';
import {
  exportWordDocxBuffer,
  exportExcelXlsxBuffer,
  exportPowerPointPptxBuffer,
  parseWordDocx,
  parseExcelXlsx,
  parsePowerPointPptx,
} from '../shared/officeParsers.js';
import { computeOfficeStudentAnalytics } from '../shared/studentAnalytics.js';
import {
  generateOfficeExerciseWithGemini,
  analyzeOfficeSelectionWithGemini,
} from '../shared/geminiAi.js';
import { handleGithubDbApi } from './githubRouter.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '*';
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Private-Network': 'true',
  };
}

function jsonResponse(data, status = 200, request = null) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    ...(request ? corsHeaders(request) : {}),
  };
  return new Response(JSON.stringify(data), { status, headers });
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function base64UrlEncode(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function arrayBufferToBase64(ab) {
  const bytes = new Uint8Array(ab);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToUint8(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMat = await crypto.subtle.importKey('raw', encoder.encode(String(password)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 10000, hash: 'SHA-256' },
    keyMat,
    256
  );
  return `pbkdf2:${bytesToHex(salt)}:${bytesToHex(new Uint8Array(bits))}`;
}

async function verifyPassword(password, stored) {
  if (!stored || !stored.startsWith('pbkdf2:')) return false;
  const [, saltHex, hashHex] = stored.split(':');
  const salt = hexToBytes(saltHex);
  const keyMat = await crypto.subtle.importKey('raw', encoder.encode(String(password)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 10000, hash: 'SHA-256' },
    keyMat,
    256
  );
  return bytesToHex(new Uint8Array(bits)) === hashHex;
}

async function signJwt(payload, secret) {
  const header = base64UrlEncode(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const body = base64UrlEncode(
    encoder.encode(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + 7 * 86400 }))
  );
  const data = `${header}.${body}`;
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return `${data}.${base64UrlEncode(new Uint8Array(sig))}`;
}

async function verifyJwt(token, secret) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new Error('Invalid token');
  const [header, body, sig] = parts;
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const valid = await crypto.subtle.verify('HMAC', key, base64UrlDecode(sig), encoder.encode(`${header}.${body}`));
  if (!valid) throw new Error('Invalid signature');
  const payload = JSON.parse(decoder.decode(base64UrlDecode(body)));
  if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) throw new Error('Token expired');
  return payload;
}

const DEFAULT_JWT_SECRET = 'officeedu-vn-cloudflare-secret-2026';

function getJwtSecret(env) {
  return env.JWT_SECRET || DEFAULT_JWT_SECRET;
}

async function getAuthUser(request, env) {
  const auth = request.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return null;
  const secret = getJwtSecret(env);
  try {
    return await verifyJwt(auth.slice(7), secret);
  } catch {
    return null;
  }
}

// =========================================================================
// D1 SCHEMA & AUTOMATIC SEEDING
// =========================================================================
let schemaInitPromise = null;

async function ensureD1Ready(db) {
  if (!schemaInitPromise) {
    schemaInitPromise = (async () => {
      await db.batch([
        db.prepare(`
          CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            full_name TEXT NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('student', 'teacher')),
            grade INTEGER,
            class_name TEXT DEFAULT '',
            xp INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
          )
        `),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS lesson_progress (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            lesson_id TEXT NOT NULL,
            quiz_score INTEGER NOT NULL DEFAULT 0,
            quiz_total INTEGER NOT NULL DEFAULT 0,
            completed_at TEXT NOT NULL DEFAULT (datetime('now')),
            UNIQUE(user_id, lesson_id)
          )
        `),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS exercises (
            id TEXT PRIMARY KEY,
            app TEXT NOT NULL CHECK(app IN ('word', 'excel', 'powerpoint')),
            grade INTEGER NOT NULL,
            level TEXT NOT NULL,
            folder_id TEXT NOT NULL,
            ppct_ref TEXT DEFAULT '',
            title TEXT NOT NULL,
            description TEXT NOT NULL,
            xp_reward INTEGER NOT NULL DEFAULT 80,
            duration_minutes INTEGER NOT NULL DEFAULT 20,
            tasks_json TEXT NOT NULL,
            hints_json TEXT NOT NULL,
            starter_json TEXT NOT NULL,
            solution_json TEXT NOT NULL,
            rubric_json TEXT NOT NULL,
            created_by INTEGER,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
          )
        `),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS submissions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            exercise_id TEXT NOT NULL,
            app TEXT NOT NULL,
            mode TEXT NOT NULL DEFAULT 'studio',
            score REAL NOT NULL,
            layer1_score REAL NOT NULL,
            layer2_score REAL NOT NULL,
            passed INTEGER NOT NULL DEFAULT 0,
            xp_earned INTEGER NOT NULL DEFAULT 0,
            report_json TEXT NOT NULL,
            submitted_state_json TEXT,
            file_name TEXT DEFAULT '',
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
          )
        `),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS badges (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            badge_id TEXT NOT NULL,
            earned_at TEXT NOT NULL DEFAULT (datetime('now')),
            UNIQUE(user_id, badge_id)
          )
        `),
        db.prepare(`
          CREATE TABLE IF NOT EXISTS custom_materials (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            folder_id TEXT NOT NULL,
            file_name TEXT NOT NULL,
            ext TEXT NOT NULL,
            size_bytes INTEGER NOT NULL DEFAULT 0,
            content_base64 TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
          )
        `),
      ]);

      // Seed demo users if empty
      const userCountRow = await db.prepare('SELECT COUNT(*) as cnt FROM users').first();
      if (!userCountRow || userCountRow.cnt === 0) {
        const defaultHash = await hashPassword('123456');
        const demoUsers = [
          ['giaovien', defaultHash, 'Cô Nguyễn Thị Lan', 'teacher', null, 'Tổ Tin học', 0],
          ['hocsinh', defaultHash, 'Nguyễn Minh Quân', 'student', 7, '7A1', 185],
          ['hocsinh6', defaultHash, 'Trần Bảo Ngọc', 'student', 6, '6A2', 95],
          ['hocsinh8', defaultHash, 'Lê Hoàng Nam', 'student', 8, '8A1', 290],
          ['hocsinh9', defaultHash, 'Phạm Thu Hà', 'student', 9, '9A3', 450],
        ];
        await db.batch(
          demoUsers.map((u) =>
            db
              .prepare(
                `INSERT OR IGNORE INTO users (username, password_hash, full_name, role, grade, class_name, xp)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`
              )
              .bind(...u)
          )
        );
      }

      // Sync built-in exercises
      await db.batch(
        EXERCISES.map((ex) =>
          db
            .prepare(
              `INSERT OR IGNORE INTO exercises (
                id, app, grade, level, folder_id, ppct_ref, title, description, xp_reward, duration_minutes,
                tasks_json, hints_json, starter_json, solution_json, rubric_json
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .bind(
              ex.id,
              ex.app,
              ex.grade,
              ex.level,
              ex.folderId,
              ex.ppctRef || '',
              ex.title,
              ex.description,
              ex.xpReward,
              ex.durationMinutes,
              JSON.stringify(ex.tasks),
              JSON.stringify(ex.hints),
              JSON.stringify(ex.starterState),
              JSON.stringify(ex.solutionState),
              JSON.stringify(ex.rubric)
            )
        )
      );
    })().catch((err) => {
      schemaInitPromise = null;
      throw err;
    });
  }
  return schemaInitPromise;
}

function formatExerciseRow(row) {
  return {
    id: row.id,
    app: row.app,
    grade: row.grade,
    level: row.level,
    folderId: row.folder_id,
    ppctRef: row.ppct_ref || '',
    title: row.title,
    description: row.description,
    xpReward: row.xp_reward,
    durationMinutes: row.duration_minutes,
    tasks: JSON.parse(row.tasks_json),
    hints: JSON.parse(row.hints_json),
    starterState: JSON.parse(row.starter_json),
    solutionState: JSON.parse(row.solution_json),
    rubric: JSON.parse(row.rubric_json),
    createdBy: row.created_by ?? null,
    createdAt: row.created_at,
  };
}

async function getUserProfile(db, userId) {
  const user = await db
    .prepare('SELECT id, username, full_name, role, grade, class_name, xp, created_at FROM users WHERE id = ?')
    .bind(userId)
    .first();
  if (!user) return null;
  const { results: badges } = await db
    .prepare('SELECT badge_id, earned_at FROM badges WHERE user_id = ?')
    .bind(userId)
    .all();
  const { results: completedLessons } = await db
    .prepare('SELECT lesson_id, quiz_score, quiz_total, completed_at FROM lesson_progress WHERE user_id = ?')
    .bind(userId)
    .all();
  return {
    id: user.id,
    username: user.username,
    fullName: user.full_name,
    role: user.role,
    grade: user.grade,
    className: user.class_name,
    xp: user.xp,
    levelInfo: calculateLevelFromXp(user.xp),
    badges: badges || [],
    completedLessons: completedLessons || [],
  };
}

async function awardBadgesAndXp(db, userId, xpGain, ctx = {}) {
  if (xpGain > 0) {
    await db.prepare('UPDATE users SET xp = xp + ? WHERE id = ?').bind(xpGain, userId).run();
  }
  const user = await db.prepare('SELECT xp FROM users WHERE id = ?').bind(userId).first();
  const toAward = [];
  if (ctx.lessonCompleted) toAward.push('first-step');
  if (ctx.app === 'word' && ctx.score >= 8) toAward.push('word-craft');
  if (ctx.app === 'excel' && ctx.score >= 8) toAward.push('excel-wizard');
  if (ctx.app === 'powerpoint' && ctx.score >= 8) toAward.push('ppt-designer');
  if (ctx.score >= 10) toAward.push('perfect-ten');
  if ((user?.xp || 0) >= 500) toAward.push('icdl-ready');

  if (toAward.length > 0) {
    await db.batch(
      toAward.map((bid) => db.prepare('INSERT OR IGNORE INTO badges (user_id, badge_id) VALUES (?, ?)').bind(userId, bid))
    );
  }
}

async function recordSubmissionAndReward(db, user, ex, state, report, mode, fileName = '') {
  if (!user) return { xpEarned: 0, profile: null };
  const prevBest = await db
    .prepare('SELECT MAX(score) as best, MAX(passed) as passed FROM submissions WHERE user_id = ? AND exercise_id = ?')
    .bind(user.id, ex.id)
    .first();

  let xpEarned = 0;
  if (report.passed && !prevBest?.passed) xpEarned = ex.xpReward;
  else if (!prevBest?.best) xpEarned = Math.round(ex.xpReward * 0.25);

  await db
    .prepare(
      `INSERT INTO submissions (
        user_id, exercise_id, app, mode, score, layer1_score, layer2_score,
        passed, xp_earned, report_json, submitted_state_json, file_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      user.id,
      ex.id,
      ex.app,
      mode,
      report.totalScore,
      report.layer1Score,
      report.layer2Score,
      report.passed ? 1 : 0,
      xpEarned,
      JSON.stringify(report),
      JSON.stringify(state),
      fileName
    )
    .run();

  await awardBadgesAndXp(db, user.id, xpEarned, { app: ex.app, score: report.totalScore });
  return { xpEarned, profile: await getUserProfile(db, user.id) };
}

async function getStudentRosterRows(db, gradeFilter, classFilter) {
  let sql = `SELECT id, username, full_name, grade, class_name, xp, created_at FROM users WHERE role = 'student'`;
  const params = [];
  if (gradeFilter) {
    sql += ` AND grade = ?`;
    params.push(Number(gradeFilter));
  }
  if (classFilter) {
    sql += ` AND LOWER(class_name) LIKE ?`;
    params.push(`%${String(classFilter).trim().toLowerCase()}%`);
  }
  sql += ` ORDER BY grade ASC, class_name ASC, full_name ASC`;

  const stmt = params.length ? db.prepare(sql).bind(...params) : db.prepare(sql);
  const { results: students } = await stmt.all();
  const { results: subs } = await db
    .prepare('SELECT user_id, app, MAX(score) as best_score, COUNT(*) as attempts FROM submissions GROUP BY user_id, app')
    .all();
  const { results: lessonCounts } = await db
    .prepare('SELECT user_id, COUNT(*) as cnt FROM lesson_progress GROUP BY user_id')
    .all();

  const subMap = {};
  for (const s of subs || []) {
    if (!subMap[s.user_id]) subMap[s.user_id] = {};
    subMap[s.user_id][s.app] = { bestScore: s.best_score, attempts: s.attempts };
  }
  const lessonMap = Object.fromEntries((lessonCounts || []).map((l) => [l.user_id, l.cnt]));

  return (students || []).map((st) => {
    const scores = subMap[st.id] || {};
    const w = scores.word?.bestScore ?? null;
    const e = scores.excel?.bestScore ?? null;
    const p = scores.powerpoint?.bestScore ?? null;
    const valid = [w, e, p].filter((x) => x !== null);
    const avg = valid.length ? Number((valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(2)) : null;
    return {
      id: st.id,
      username: st.username,
      fullName: st.full_name,
      grade: st.grade,
      className: st.class_name,
      xp: st.xp,
      levelInfo: calculateLevelFromXp(st.xp),
      lessonsCompleted: lessonMap[st.id] || 0,
      wordScore: w,
      excelScore: e,
      pptScore: p,
      avgScore: avg,
    };
  });
}

// =========================================================================
// CLOUDFLARE WORKER ENTRYPOINT
// =========================================================================
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    // Serve API routes
    if (url.pathname.startsWith('/api/')) {
      const db = env.DB;
      const hasGithubDb = Boolean(env.GITHUB_TOKEN);
      const dbMode = db ? 'cloudflare-d1' : hasGithubDb ? 'github-db' : 'static-fallback';

      if (url.pathname === '/api/health') {
        return jsonResponse(
          {
            ok: true,
            service: 'OfficeEdu VN Cloudflare Worker',
            liveDb: Boolean(db || hasGithubDb),
            mode: dbMode,
            repo: hasGithubDb ? env.GITHUB_DB_REPO || 'votamlong/officeedu-db' : null,
            hasServerGeminiKey: Boolean(env.GEMINI_API_KEY),
            timestamp: new Date().toISOString(),
          },
          200,
          request
        );
      }

      if (!db && hasGithubDb) {
        try {
          const secret = getJwtSecret(env);
          const authUser = await getAuthUser(request, env);
          return await handleGithubDbApi({
            request,
            env,
            url,
            authUser,
            secret,
            hashPassword,
            verifyPassword,
            signJwt,
            jsonResponse,
            corsHeaders,
          });
        } catch (err) {
          return jsonResponse({ error: err.message || 'Lỗi GitHub DB.' }, 500, request);
        }
      }

      if (!db) {
        return jsonResponse(
          {
            error: 'Chưa gắn Database (Cloudflare D1 DB hoặc Secret GITHUB_TOKEN) cho Worker.',
            needsD1Binding: true,
          },
          503,
          request
        );
      }

      try {
        await ensureD1Ready(db);
        const secret = getJwtSecret(env);
        const authUser = await getAuthUser(request, env);

        // AUTH: REGISTER
        if (url.pathname === '/api/auth/register' && request.method === 'POST') {
          const { username, password, fullName, grade, className } = await request.json();
          if (!username || !password || !fullName) {
            return jsonResponse({ error: 'Vui lòng nhập đầy đủ Họ tên, Tên đăng nhập và Mật khẩu.' }, 400, request);
          }
          if (String(password).length < 4) {
            return jsonResponse({ error: 'Mật khẩu phải có ít nhất 4 ký tự.' }, 400, request);
          }
          const cleanUser = String(username).trim().toLowerCase();
          const existing = await db.prepare('SELECT id FROM users WHERE username = ?').bind(cleanUser).first();
          if (existing) {
            return jsonResponse({ error: 'Tên đăng nhập đã tồn tại. Hãy chọn tên khác.' }, 409, request);
          }
          const passHash = await hashPassword(password);
          const parsedGrade = [6, 7, 8, 9].includes(Number(grade)) ? Number(grade) : 6;
          const res = await db
            .prepare(
              `INSERT INTO users (username, password_hash, full_name, role, grade, class_name, xp)
               VALUES (?, ?, ?, 'student', ?, ?, 0)`
            )
            .bind(cleanUser, passHash, String(fullName).trim(), parsedGrade, String(className || `${parsedGrade}A1`).trim())
            .run();

          const userId = res.meta?.last_row_id;
          const user = await db.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first();
          const token = await signJwt(
            {
              id: user.id,
              username: user.username,
              role: user.role,
              fullName: user.full_name,
              grade: user.grade,
              className: user.class_name,
            },
            secret
          );
          return jsonResponse({ token, user: await getUserProfile(db, user.id) }, 201, request);
        }

        // AUTH: LOGIN
        if (url.pathname === '/api/auth/login' && request.method === 'POST') {
          const { username, password } = await request.json();
          if (!username || !password) {
            return jsonResponse({ error: 'Vui lòng nhập Tên đăng nhập và Mật khẩu.' }, 400, request);
          }
          const cleanUser = String(username).trim().toLowerCase();
          const user = await db.prepare('SELECT * FROM users WHERE username = ?').bind(cleanUser).first();
          if (!user || !(await verifyPassword(password, user.password_hash))) {
            return jsonResponse({ error: 'Tên đăng nhập hoặc mật khẩu không đúng.' }, 401, request);
          }
          const token = await signJwt(
            {
              id: user.id,
              username: user.username,
              role: user.role,
              fullName: user.full_name,
              grade: user.grade,
              className: user.class_name,
            },
            secret
          );
          return jsonResponse({ token, user: await getUserProfile(db, user.id) }, 200, request);
        }

        // AUTH: ME
        if (url.pathname === '/api/auth/me' && request.method === 'GET') {
          if (!authUser) return jsonResponse({ error: 'Vui lòng đăng nhập.' }, 401, request);
          const profile = await getUserProfile(db, authUser.id);
          if (!profile) return jsonResponse({ error: 'Không tìm thấy tài khoản.' }, 404, request);
          return jsonResponse({ user: profile }, 200, request);
        }

        // AUTH: CHANGE PASSWORD
        if (url.pathname === '/api/auth/change-password' && request.method === 'POST') {
          if (!authUser) return jsonResponse({ error: 'Vui lòng đăng nhập.' }, 401, request);
          const { currentPassword, newPassword } = await request.json();
          if (!currentPassword || !newPassword) {
            return jsonResponse({ error: 'Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới.' }, 400, request);
          }
          if (String(newPassword).length < 4) {
            return jsonResponse({ error: 'Mật khẩu mới phải có ít nhất 4 ký tự.' }, 400, request);
          }
          const user = await db.prepare('SELECT id, password_hash FROM users WHERE id = ?').bind(authUser.id).first();
          if (!user) return jsonResponse({ error: 'Không tìm thấy tài khoản.' }, 404, request);
          const valid = await verifyPassword(currentPassword, user.password_hash);
          if (!valid) return jsonResponse({ error: 'Mật khẩu hiện tại không đúng.' }, 401, request);
          const nextHash = await hashPassword(newPassword);
          await db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(nextHash, authUser.id).run();
          return jsonResponse({ message: 'Đã đổi mật khẩu thành công!' }, 200, request);
        }

        // LESSONS LIST
        if (url.pathname === '/api/lessons' && request.method === 'GET') {
          const completedMap = {};
          if (authUser) {
            const { results } = await db
              .prepare('SELECT lesson_id, quiz_score, quiz_total, completed_at FROM lesson_progress WHERE user_id = ?')
              .bind(authUser.id)
              .all();
            for (const r of results || []) {
              completedMap[r.lesson_id] = { quizScore: r.quiz_score, quizTotal: r.quiz_total, completedAt: r.completed_at };
            }
          }
          return jsonResponse(
            {
              lessons: LESSONS.map((l) => ({ ...l, completion: completedMap[l.id] || null })),
              folders: DRIVE_FOLDERS,
            },
            200,
            request
          );
        }

        // COMPLETE LESSON
        const lessonCompleteMatch = url.pathname.match(/^\/api\/lessons\/([^/]+)\/complete$/);
        if (lessonCompleteMatch && request.method === 'POST') {
          if (!authUser) return jsonResponse({ error: 'Vui lòng đăng nhập để lưu tiến độ.' }, 401, request);
          const lessonId = decodeURIComponent(lessonCompleteMatch[1]);
          const lesson = LESSONS.find((l) => l.id === lessonId);
          if (!lesson) return jsonResponse({ error: 'Không tìm thấy bài học.' }, 404, request);
          const { quizScore = 0, quizTotal = lesson.quiz.length } = await request.json();

          const existing = await db
            .prepare('SELECT id FROM lesson_progress WHERE user_id = ? AND lesson_id = ?')
            .bind(authUser.id, lesson.id)
            .first();

          let xpAwarded = 0;
          if (!existing) {
            await db
              .prepare('INSERT INTO lesson_progress (user_id, lesson_id, quiz_score, quiz_total) VALUES (?, ?, ?, ?)')
              .bind(authUser.id, lesson.id, Number(quizScore), Number(quizTotal))
              .run();
            xpAwarded = lesson.xpReward;
          } else {
            await db
              .prepare(
                `UPDATE lesson_progress SET quiz_score = MAX(quiz_score, ?), quiz_total = ?, completed_at = datetime('now')
                 WHERE user_id = ? AND lesson_id = ?`
              )
              .bind(Number(quizScore), Number(quizTotal), authUser.id, lesson.id)
              .run();
          }
          await awardBadgesAndXp(db, authUser.id, xpAwarded, { lessonCompleted: true });
          return jsonResponse({ ok: true, xpAwarded, user: await getUserProfile(db, authUser.id) }, 200, request);
        }

        // EXERCISES LIST
        if (url.pathname === '/api/exercises' && request.method === 'GET') {
          const { results } = await db.prepare('SELECT * FROM exercises ORDER BY app, grade, id').all();
          const bestScores = {};
          if (authUser) {
            const { results: subs } = await db
              .prepare('SELECT exercise_id, MAX(score) as best_score, MAX(passed) as passed FROM submissions WHERE user_id = ? GROUP BY exercise_id')
              .bind(authUser.id)
              .all();
            for (const s of subs || []) {
              bestScores[s.exercise_id] = { bestScore: s.best_score, passed: Boolean(s.passed) };
            }
          }
          return jsonResponse(
            {
              exercises: (results || []).map((r) => ({
                ...formatExerciseRow(r),
                userStatus: bestScores[r.id] || null,
              })),
            },
            200,
            request
          );
        }

        // STARTER FILE DOWNLOAD
        const starterMatch = url.pathname.match(/^\/api\/exercises\/([^/]+)\/starter-file$/);
        if (starterMatch && request.method === 'GET') {
          const exId = decodeURIComponent(starterMatch[1]);
          const row = await db.prepare('SELECT * FROM exercises WHERE id = ?').bind(exId).first();
          if (!row) return jsonResponse({ error: 'Không tìm thấy bài tập.' }, 404, request);
          const ex = formatExerciseRow(row);
          const type = url.searchParams.get('type') === 'solution' ? 'solution' : 'starter';
          const state = type === 'solution' ? ex.solutionState : ex.starterState;

          if (ex.app === 'word') {
            const buf = await exportWordDocxBuffer(state);
            return new Response(buf, {
              headers: {
                ...corsHeaders(request),
                'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                'Content-Disposition': `attachment; filename="${ex.id}-${type}.docx"`,
              },
            });
          }
          if (ex.app === 'excel') {
            const buf = exportExcelXlsxBuffer(state);
            return new Response(buf, {
              headers: {
                ...corsHeaders(request),
                'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition': `attachment; filename="${ex.id}-${type}.xlsx"`,
              },
            });
          }
          const buf = await exportPowerPointPptxBuffer(state);
          return new Response(buf, {
            headers: {
              ...corsHeaders(request),
              'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
              'Content-Disposition': `attachment; filename="${ex.id}-${type}.pptx"`,
            },
          });
        }

        // CREATE / UPDATE / DELETE EXERCISE (TEACHER)
        if (url.pathname === '/api/exercises' && request.method === 'POST') {
          if (!authUser || authUser.role !== 'teacher') {
            return jsonResponse({ error: 'Chỉ giáo viên mới được thêm bài tập.' }, 403, request);
          }
          const body = await request.json();
          if (!body.title || !body.app || !body.grade) {
            return jsonResponse({ error: 'Thiếu thông tin bài tập.' }, 400, request);
          }
          const id = body.id || `ex-${body.app}-${Date.now()}`;
          const defaultStarter =
            body.app === 'word'
              ? { defaultFont: 'Times New Roman', header: '', footer: '', pageSetup: { margins: { top: 2, bottom: 2, left: 3, right: 1.5 }, columns: 1 }, paragraphs: [{ id: 'p1', text: body.title, fontFamily: 'Times New Roman', fontSize: 13, bold: true, align: 'center', lineSpacing: 1.3 }], tables: [], images: [] }
              : body.app === 'excel'
              ? { sheetName: 'BaiTap', cells: { A1: { value: body.title, bold: true } }, charts: [] }
              : { theme: 'ocean', slides: [{ id: 'slide-1', layout: 'title', transition: 'fade', elements: [{ id: 'el-1', type: 'text', text: body.title, x: 80, y: 180, w: 800, h: 80, fontSize: 34, bold: true, align: 'center', animation: 'none' }] }] };

          const starterState = body.starterState || defaultStarter;
          const solutionState = body.solutionState || starterState;
          const rubric = body.rubric || (body.app === 'word' ? { requiredFont: 'Times New Roman', requiredKeywords: [body.title] } : body.app === 'excel' ? { formulaChecks: [] } : { minSlides: 1, checkNoOverflow: true });

          await db
            .prepare(
              `INSERT INTO exercises (
                id, app, grade, level, folder_id, ppct_ref, title, description, xp_reward, duration_minutes,
                tasks_json, hints_json, starter_json, solution_json, rubric_json, created_by
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .bind(
              id,
              body.app,
              Number(body.grade),
              body.level || 'co-ban',
              body.folderId || '07-DU-AN-THUC-HANH',
              body.ppctRef || '',
              body.title,
              body.description || '',
              Number(body.xpReward || 80),
              Number(body.durationMinutes || 20),
              JSON.stringify(body.tasks || ['Hoàn thành bài tập theo yêu cầu giáo viên.']),
              JSON.stringify(body.hints || ['Kiểm tra lại định dạng trước khi nộp bài.']),
              JSON.stringify(starterState),
              JSON.stringify(solutionState),
              JSON.stringify(rubric),
              authUser.id
            )
            .run();

          const created = await db.prepare('SELECT * FROM exercises WHERE id = ?').bind(id).first();
          return jsonResponse({ exercise: formatExerciseRow(created) }, 201, request);
        }

        const exItemMatch = url.pathname.match(/^\/api\/exercises\/([^/]+)$/);
        if (exItemMatch && request.method === 'PUT') {
          if (!authUser || authUser.role !== 'teacher') {
            return jsonResponse({ error: 'Chỉ giáo viên mới được sửa bài tập.' }, 403, request);
          }
          const id = decodeURIComponent(exItemMatch[1]);
          const existing = await db.prepare('SELECT * FROM exercises WHERE id = ?').bind(id).first();
          if (!existing) return jsonResponse({ error: 'Không tìm thấy bài tập.' }, 404, request);
          const b = await request.json();
          await db
            .prepare(
              `UPDATE exercises SET title=?, description=?, grade=?, level=?, folder_id=?, xp_reward=?, duration_minutes=?, tasks_json=?, hints_json=?, rubric_json=? WHERE id=?`
            )
            .bind(
              b.title ?? existing.title,
              b.description ?? existing.description,
              Number(b.grade ?? existing.grade),
              b.level ?? existing.level,
              b.folderId ?? existing.folder_id,
              Number(b.xpReward ?? existing.xp_reward),
              Number(b.durationMinutes ?? existing.duration_minutes),
              b.tasks ? JSON.stringify(b.tasks) : existing.tasks_json,
              b.hints ? JSON.stringify(b.hints) : existing.hints_json,
              b.rubric ? JSON.stringify(b.rubric) : existing.rubric_json,
              id
            )
            .run();
          const updated = await db.prepare('SELECT * FROM exercises WHERE id = ?').bind(id).first();
          return jsonResponse({ exercise: formatExerciseRow(updated) }, 200, request);
        }

        if (exItemMatch && request.method === 'DELETE') {
          if (!authUser || authUser.role !== 'teacher') {
            return jsonResponse({ error: 'Chỉ giáo viên mới được xóa bài tập.' }, 403, request);
          }
          const id = decodeURIComponent(exItemMatch[1]);
          await db.prepare('DELETE FROM exercises WHERE id = ?').bind(id).run();
          return jsonResponse({ ok: true }, 200, request);
        }

        // AUTO-GRADE (STUDIO / DESKTOP / PARSED STATE)
        const gradeMatch = url.pathname.match(/^\/api\/grade\/([^/]+)$/);
        if (gradeMatch && request.method === 'POST') {
          const exId = decodeURIComponent(gradeMatch[1]);
          const row = await db.prepare('SELECT * FROM exercises WHERE id = ?').bind(exId).first();
          if (!row) return jsonResponse({ error: 'Không tìm thấy bài tập.' }, 404, request);
          const ex = formatExerciseRow(row);
          const { state, dryRun = false, mode = 'studio', fileName = '' } = await request.json();
          if (!state) return jsonResponse({ error: 'Thiếu dữ liệu bài làm.' }, 400, request);

          const report = gradeSubmission(ex.app, state, ex.rubric);
          let reward = { xpEarned: 0, profile: null };
          if (!dryRun && authUser) {
            reward = await recordSubmissionAndReward(db, authUser, ex, state, report, mode, fileName);
          }
          return jsonResponse({ report, xpEarned: reward.xpEarned, user: reward.profile }, 200, request);
        }

        // AUTO-GRADE (UPLOAD FILE .docx/.xlsx/.pptx)
        const gradeUploadMatch = url.pathname.match(/^\/api\/grade\/([^/]+)\/upload$/);
        if (gradeUploadMatch && request.method === 'POST') {
          const exId = decodeURIComponent(gradeUploadMatch[1]);
          const row = await db.prepare('SELECT * FROM exercises WHERE id = ?').bind(exId).first();
          if (!row) return jsonResponse({ error: 'Không tìm thấy bài tập.' }, 404, request);
          const ex = formatExerciseRow(row);

          const formData = await request.formData();
          const file = formData.get('file');
          if (!file || typeof file.arrayBuffer !== 'function') {
            return jsonResponse({ error: 'Vui lòng chọn tệp bài làm.' }, 400, request);
          }
          const ab = await file.arrayBuffer();
          const uint8 = new Uint8Array(ab);
          let parsedState;
          if (ex.app === 'word') parsedState = await parseWordDocx(uint8);
          else if (ex.app === 'excel') parsedState = await parseExcelXlsx(uint8);
          else parsedState = await parsePowerPointPptx(uint8);

          const report = gradeSubmission(ex.app, parsedState, ex.rubric);
          let reward = { xpEarned: 0, profile: null };
          if (authUser && formData.get('dryRun') !== 'true') {
            reward = await recordSubmissionAndReward(db, authUser, ex, parsedState, report, 'upload', file.name || '');
          }
          return jsonResponse(
            { report, parsedState, fileName: file.name || '', xpEarned: reward.xpEarned, user: reward.profile },
            200,
            request
          );
        }

        // MY SUBMISSIONS
        if (url.pathname === '/api/submissions/my' && request.method === 'GET') {
          if (!authUser) return jsonResponse({ error: 'Vui lòng đăng nhập.' }, 401, request);
          const { results } = await db
            .prepare(
              `SELECT s.id, s.exercise_id, s.app, s.mode, s.score, s.layer1_score, s.layer2_score, s.passed, s.xp_earned, s.file_name, s.created_at, e.title as exercise_title
               FROM submissions s
               LEFT JOIN exercises e ON e.id = s.exercise_id
               WHERE s.user_id = ?
               ORDER BY s.created_at DESC
               LIMIT 100`
            )
            .bind(authUser.id)
            .all();
          return jsonResponse({ submissions: results || [] }, 200, request);
        }

        // MATERIALS (ASSETS MANIFEST + D1 CUSTOM UPLOADS)
        if (url.pathname === '/api/materials' && request.method === 'GET') {
          let folders = DRIVE_FOLDERS.map((f) => ({ ...f, files: [] }));
          if (env.ASSETS) {
            try {
              const mResp = await env.ASSETS.fetch(new URL('/materials-manifest.json', request.url));
              if (mResp.ok) {
                const parsed = await mResp.json();
                if (Array.isArray(parsed)) folders = parsed;
              }
            } catch {}
          }
          const { results: customRows } = await db
            .prepare('SELECT id, folder_id, file_name, ext, size_bytes, created_at FROM custom_materials ORDER BY id DESC')
            .all();
          for (const cm of customRows || []) {
            const target = folders.find((f) => f.id === cm.folder_id);
            if (target) {
              target.files.push({
                id: `d1-${cm.id}`,
                folderId: cm.folder_id,
                fileName: cm.file_name,
                ext: cm.ext,
                sizeBytes: cm.size_bytes,
                updatedAt: cm.created_at,
                url: `/api/materials/custom/${cm.id}`,
              });
            }
          }
          return jsonResponse({ folders }, 200, request);
        }

        const customMatMatch = url.pathname.match(/^\/api\/materials\/custom\/(\d+)$/);
        if (customMatMatch && request.method === 'GET') {
          const row = await db
            .prepare('SELECT file_name, ext, content_base64 FROM custom_materials WHERE id = ?')
            .bind(Number(customMatMatch[1]))
            .first();
          if (!row) return jsonResponse({ error: 'Không tìm thấy tài liệu.' }, 404, request);
          const bytes = base64ToUint8(row.content_base64);
          const mimeMap = {
            pdf: 'application/pdf',
            docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            html: 'text/html; charset=utf-8',
            json: 'application/json; charset=utf-8',
          };
          return new Response(bytes, {
            headers: {
              ...corsHeaders(request),
              'Content-Type': mimeMap[row.ext] || 'application/octet-stream',
              'Content-Disposition': row.ext === 'pdf' ? 'inline' : `attachment; filename="${row.file_name}"`,
            },
          });
        }

        if (url.pathname === '/api/materials/upload' && request.method === 'POST') {
          if (!authUser || authUser.role !== 'teacher') {
            return jsonResponse({ error: 'Chỉ giáo viên mới được tải lên học liệu.' }, 403, request);
          }
          const fd = await request.formData();
          const folderId = fd.get('folderId');
          const file = fd.get('file');
          if (!DRIVE_FOLDERS.some((f) => f.id === folderId) || !file) {
            return jsonResponse({ error: 'Thư mục hoặc tệp tải lên không hợp lệ.' }, 400, request);
          }
          const name = String(file.name || 'material');
          const ext = name.split('.').pop().toLowerCase();
          if (!['pdf', 'docx', 'xlsx', 'pptx', 'html', 'json'].includes(ext)) {
            return jsonResponse({ error: 'Chỉ hỗ trợ .pdf, .docx, .xlsx, .pptx, .html, .json' }, 400, request);
          }
          const ab = await file.arrayBuffer();
          if (ab.byteLength > 2 * 1024 * 1024) {
            return jsonResponse({ error: 'Tệp tải lên trực tiếp trên Cloud tối đa 2 MB.' }, 400, request);
          }
          await db
            .prepare(
              'INSERT INTO custom_materials (folder_id, file_name, ext, size_bytes, content_base64) VALUES (?, ?, ?, ?, ?)'
            )
            .bind(folderId, name, ext, ab.byteLength, arrayBufferToBase64(ab))
            .run();
          return jsonResponse({ ok: true }, 201, request);
        }

        const delMatMatch = url.pathname.match(/^\/api\/materials\/([^/]+)\/([^/]+)$/);
        if (delMatMatch && request.method === 'DELETE') {
          if (!authUser || authUser.role !== 'teacher') {
            return jsonResponse({ error: 'Chỉ giáo viên mới được xóa học liệu.' }, 403, request);
          }
          const folderId = decodeURIComponent(delMatMatch[1]);
          const fileName = decodeURIComponent(delMatMatch[2]);
          await db
            .prepare('DELETE FROM custom_materials WHERE folder_id = ? AND file_name = ?')
            .bind(folderId, fileName)
            .run();
          return jsonResponse({ ok: true }, 200, request);
        }

        // TEACHER: STUDENT ROSTER & CSV EXPORT
        if (url.pathname === '/api/teacher/students' && request.method === 'GET') {
          if (!authUser || authUser.role !== 'teacher') {
            return jsonResponse({ error: 'Chỉ giáo viên mới xem được danh sách học sinh.' }, 403, request);
          }
          const students = await getStudentRosterRows(
            db,
            url.searchParams.get('grade'),
            url.searchParams.get('className')
          );
          return jsonResponse({ students }, 200, request);
        }

        const resetPwMatch = url.pathname.match(/^\/api\/teacher\/students\/([^/]+)\/reset-password$/);
        if (resetPwMatch && request.method === 'POST') {
          if (!authUser || authUser.role !== 'teacher') {
            return jsonResponse({ error: 'Chỉ giáo viên mới có quyền đặt lại mật khẩu.' }, 403, request);
          }
          const studentId = Number(resetPwMatch[1]);
          const { newPassword } = await request.json();
          if (!newPassword || String(newPassword).length < 4) {
            return jsonResponse({ error: 'Mật khẩu mới phải có ít nhất 4 ký tự.' }, 400, request);
          }
          const student = await db
            .prepare('SELECT id, full_name, username, role FROM users WHERE id = ?')
            .bind(studentId)
            .first();
          if (!student || student.role !== 'student') {
            return jsonResponse({ error: 'Không tìm thấy tài khoản học sinh.' }, 404, request);
          }
          const nextHash = await hashPassword(newPassword);
          await db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(nextHash, studentId).run();
          return jsonResponse(
            { message: `Đã đặt lại mật khẩu cho học sinh ${student.full_name} (${student.username}).` },
            200,
            request
          );
        }

        // TEACHER: MULTI-TEACHER ACCOUNT MANAGEMENT
        if (url.pathname === '/api/teacher/teachers' && request.method === 'GET') {
          if (!authUser || authUser.role !== 'teacher') {
            return jsonResponse({ error: 'Chỉ giáo viên mới xem được danh sách giáo viên.' }, 403, request);
          }
          const resRows = await db
            .prepare("SELECT id, username, full_name, class_name, created_at FROM users WHERE role = 'teacher' ORDER BY id ASC")
            .all();
          const teachers = (resRows.results || []).map((r) => ({
            id: r.id,
            username: r.username,
            fullName: r.full_name,
            className: r.class_name || 'Tổ Tin học',
            role: 'teacher',
            createdAt: r.created_at,
          }));
          return jsonResponse({ teachers }, 200, request);
        }

        if (url.pathname === '/api/teacher/teachers' && request.method === 'POST') {
          if (!authUser || authUser.role !== 'teacher') {
            return jsonResponse({ error: 'Chỉ giáo viên mới có quyền thêm tài khoản giáo viên.' }, 403, request);
          }
          const { username, password, fullName, department } = await request.json();
          const cleanUser = String(username || '').trim().toLowerCase();
          const cleanName = String(fullName || '').trim();
          const cleanDept = String(department || 'Tổ Tin học THCS').trim();
          if (!cleanUser || cleanUser.length < 3 || !/^[a-z0-9_.-]+$/.test(cleanUser)) {
            return jsonResponse({ error: 'Tên đăng nhập giáo viên tối thiểu 3 ký tự (chữ không dấu, số, _ . -).' }, 400, request);
          }
          if (!cleanName || cleanName.length < 2) {
            return jsonResponse({ error: 'Vui lòng nhập đầy đủ Họ và tên giáo viên.' }, 400, request);
          }
          if (!password || String(password).length < 4) {
            return jsonResponse({ error: 'Mật khẩu khởi tạo phải có ít nhất 4 ký tự.' }, 400, request);
          }
          const exists = await db.prepare('SELECT id FROM users WHERE username = ?').bind(cleanUser).first();
          if (exists) {
            return jsonResponse({ error: 'Tên đăng nhập này đã tồn tại.' }, 409, request);
          }
          const hash = await hashPassword(password);
          const ins = await db
            .prepare("INSERT INTO users (username, password_hash, full_name, role, grade, class_name, xp) VALUES (?, ?, ?, 'teacher', NULL, ?, 0)")
            .bind(cleanUser, hash, cleanName, cleanDept)
            .run();
          const createdId = ins.meta?.last_row_id || (await db.prepare('SELECT id FROM users WHERE username = ?').bind(cleanUser).first()).id;
          const created = await db
            .prepare('SELECT id, username, full_name, class_name, created_at FROM users WHERE id = ?')
            .bind(createdId)
            .first();
          return jsonResponse(
            {
              message: `Đã tạo tài khoản giáo viên ${created.full_name} (@${created.username}).`,
              teacher: {
                id: created.id,
                username: created.username,
                fullName: created.full_name,
                className: created.class_name,
                role: 'teacher',
                createdAt: created.created_at,
              },
            },
            201,
            request
          );
        }

        const resetTeacherPwMatch = url.pathname.match(/^\/api\/teacher\/teachers\/([^/]+)\/reset-password$/);
        if (resetTeacherPwMatch && request.method === 'POST') {
          if (!authUser || authUser.role !== 'teacher') {
            return jsonResponse({ error: 'Chỉ giáo viên mới có quyền đặt lại mật khẩu.' }, 403, request);
          }
          const teacherId = Number(resetTeacherPwMatch[1]);
          const { newPassword } = await request.json();
          if (!newPassword || String(newPassword).length < 4) {
            return jsonResponse({ error: 'Mật khẩu mới phải có ít nhất 4 ký tự.' }, 400, request);
          }
          const target = await db.prepare('SELECT id, full_name, username, role FROM users WHERE id = ?').bind(teacherId).first();
          if (!target || target.role !== 'teacher') {
            return jsonResponse({ error: 'Không tìm thấy tài khoản giáo viên.' }, 404, request);
          }
          const nextHash = await hashPassword(newPassword);
          await db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(nextHash, teacherId).run();
          return jsonResponse(
            { message: `Đã đặt lại mật khẩu cho giáo viên ${target.full_name} (${target.username}).` },
            200,
            request
          );
        }

        const delTeacherMatch = url.pathname.match(/^\/api\/teacher\/teachers\/([^/]+)$/);
        if (delTeacherMatch && request.method === 'DELETE') {
          if (!authUser || authUser.role !== 'teacher') {
            return jsonResponse({ error: 'Chỉ giáo viên mới có quyền xóa tài khoản giáo viên.' }, 403, request);
          }
          const teacherId = Number(delTeacherMatch[1]);
          if (teacherId === authUser.id) {
            return jsonResponse({ error: 'Không thể tự xóa tài khoản đang đăng nhập.' }, 400, request);
          }
          const target = await db.prepare('SELECT id, username, role FROM users WHERE id = ?').bind(teacherId).first();
          if (!target || target.role !== 'teacher') {
            return jsonResponse({ error: 'Không tìm thấy tài khoản giáo viên.' }, 404, request);
          }
          if (target.username === 'giaovien') {
            return jsonResponse({ error: 'Không thể xóa tài khoản giáo viên quản trị gốc (giaovien).' }, 400, request);
          }
          await db.prepare('DELETE FROM users WHERE id = ?').bind(teacherId).run();
          return jsonResponse({ ok: true, message: `Đã xóa tài khoản giáo viên @${target.username}.` }, 200, request);
        }

        if (url.pathname === '/api/teacher/export-csv' && request.method === 'GET') {
          if (!authUser || authUser.role !== 'teacher') {
            return jsonResponse({ error: 'Chỉ giáo viên mới được xuất bảng điểm.' }, 403, request);
          }
          const students = await getStudentRosterRows(
            db,
            url.searchParams.get('grade'),
            url.searchParams.get('className')
          );
          const headers = ['STT', 'Họ và tên', 'Tên đăng nhập', 'Khối', 'Lớp', 'XP', 'Số bài lý thuyết', 'Điểm Word', 'Điểm Excel', 'Điểm PowerPoint', 'Trung bình'];
          const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
          const lines = [headers.map(csvEscape).join(',')];
          students.forEach((s, idx) => {
            lines.push(
              [
                idx + 1,
                s.fullName,
                s.username,
                `Khối ${s.grade || ''}`,
                s.className,
                s.xp,
                s.lessonsCompleted,
                s.wordScore ?? 'Chưa làm',
                s.excelScore ?? 'Chưa làm',
                s.pptScore ?? 'Chưa làm',
                s.avgScore ?? 'Chưa có',
              ]
                .map(csvEscape)
                .join(',')
            );
          });
          const csvWithBom = '\uFEFF' + lines.join('\r\n');
          return new Response(encoder.encode(csvWithBom), {
            headers: {
              ...corsHeaders(request),
              'Content-Type': 'text/csv; charset=utf-8',
              'Content-Disposition': 'attachment; filename="Bang-diem-OfficeEdu-VN.csv"',
            },
          });
        }

        // TEACHER ANALYTICS & TEAM SELECTION (D1)
        const computeD1Analytics = async (gradeF, classF) => {
          const [{ results: userRows }, { results: subRows }, { results: lpRows }, { results: exRows }] = await Promise.all([
            db.prepare("SELECT id, username, full_name, role, grade, class_name, xp FROM users WHERE role = 'student'").all(),
            db.prepare('SELECT id, user_id, exercise_id, app, mode, score, passed, created_at FROM submissions').all(),
            db.prepare('SELECT user_id, lesson_id FROM lesson_progress').all(),
            db.prepare('SELECT id, app, grade, level, title FROM exercises').all(),
          ]);
          return computeOfficeStudentAnalytics({
            users: userRows || [],
            submissions: subRows || [],
            lessonProgress: lpRows || [],
            exercises: exRows || EXERCISES,
            gradeFilter: gradeF || '',
            classFilter: classF || '',
          });
        };

        if (url.pathname === '/api/teacher/analytics' && request.method === 'GET') {
          if (!authUser || authUser.role !== 'teacher') {
            return jsonResponse({ error: 'Chỉ giáo viên mới xem được phân tích tuyển chọn.' }, 403, request);
          }
          const analytics = await computeD1Analytics(
            url.searchParams.get('grade'),
            url.searchParams.get('className')
          );
          return jsonResponse({ analytics }, 200, request);
        }

        if (url.pathname === '/api/teacher/ai/generate-problem' && request.method === 'POST') {
          if (!authUser || authUser.role !== 'teacher') {
            return jsonResponse({ error: 'Chỉ giáo viên mới có quyền dùng trợ lý AI soạn bài tập.' }, 403, request);
          }
          const body = await request.json().catch(() => ({}));
          const effectiveKey = String(body.apiKey || env.GEMINI_API_KEY || '').trim();
          if (!effectiveKey) {
            return jsonResponse({ error: 'Vui lòng nhập Gemini API Key để tạo bài tập bằng AI.' }, 400, request);
          }
          try {
            const result = await generateOfficeExerciseWithGemini({
              apiKey: effectiveKey,
              model: body.model || 'gemini-4-hydrogen',
              app: body.app || 'word',
              grade: Number(body.grade || 8),
              level: body.level || 'kha',
              folderId: body.folderId || '',
              topic: body.topic || '',
              focusSkills: body.focusSkills || '',
              customInstructions: body.customInstructions || '',
            });
            return jsonResponse(result, 200, request);
          } catch (err) {
            return jsonResponse({ error: err.message || 'Lỗi khi gọi Gemini AI soạn bài.' }, 400, request);
          }
        }

        if (url.pathname === '/api/teacher/ai/analyze-students' && request.method === 'POST') {
          if (!authUser || authUser.role !== 'teacher') {
            return jsonResponse({ error: 'Chỉ giáo viên mới có quyền dùng cố vấn AI tuyển chọn.' }, 403, request);
          }
          const body = await request.json().catch(() => ({}));
          const effectiveKey = String(body.apiKey || env.GEMINI_API_KEY || '').trim();
          if (!effectiveKey) {
            return jsonResponse({ error: 'Vui lòng nhập Gemini API Key để chạy cố vấn AI.' }, 400, request);
          }
          try {
            const analytics = await computeD1Analytics(body.grade, body.className);
            const result = await analyzeOfficeSelectionWithGemini({
              apiKey: effectiveKey,
              model: body.model || 'gemini-4-hydrogen',
              analytics,
              targetExam: body.targetExam || 'Đội tuyển Tin học trẻ / Chứng chỉ IC3 - MOS - ICDL',
              gradeFilter: body.grade || '',
            });
            return jsonResponse({ ...result, analytics }, 200, request);
          } catch (err) {
            return jsonResponse({ error: err.message || 'Lỗi khi gọi Gemini AI phân tích học sinh.' }, 400, request);
          }
        }

        return jsonResponse({ error: 'API endpoint not found' }, 404, request);
      } catch (err) {
        return jsonResponse({ error: err.message || 'Lỗi máy chủ Cloudflare Worker.' }, 500, request);
      }
    }

    // Serve Static Assets (React SPA + materials/ + OfficeEdu-Local-Agent.zip)
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not found', { status: 404 });
  },
};
