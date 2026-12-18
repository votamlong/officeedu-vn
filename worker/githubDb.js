import { DRIVE_FOLDERS, calculateLevelFromXp } from '../shared/constants.js';
import { LESSONS } from '../shared/lessonsData.js';
import { EXERCISES } from '../shared/exercisesData.js';
import { gradeSubmission } from '../shared/autoGrader.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function utf8ToBase64(str) {
  const bytes = encoder.encode(str);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function base64ToUtf8(b64) {
  const clean = String(b64 || '').replace(/\s+/g, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return decoder.decode(bytes);
}

function ghHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'User-Agent': 'OfficeEdu-VN-Worker',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

async function createInitialDb(hashPasswordFn) {
  const passHash = await hashPasswordFn('123456');
  return {
    version: 1,
    users: [
      { id: 1, username: 'giaovien', passwordHash: passHash, fullName: 'Cô Nguyễn Thị Lan', role: 'teacher', grade: null, className: 'Tổ Tin học', xp: 0, createdAt: '2026-10-01T00:00:00Z' },
      { id: 2, username: 'hocsinh', passwordHash: passHash, fullName: 'Nguyễn Minh Quân', role: 'student', grade: 7, className: '7A1', xp: 185, createdAt: '2026-10-02T00:00:00Z' },
      { id: 3, username: 'hocsinh6', passwordHash: passHash, fullName: 'Trần Bảo Ngọc', role: 'student', grade: 6, className: '6A2', xp: 95, createdAt: '2026-10-02T00:00:00Z' },
      { id: 4, username: 'hocsinh8', passwordHash: passHash, fullName: 'Lê Hoàng Nam', role: 'student', grade: 8, className: '8A1', xp: 290, createdAt: '2026-10-02T00:00:00Z' },
      { id: 5, username: 'hocsinh9', passwordHash: passHash, fullName: 'Phạm Thu Hà', role: 'student', grade: 9, className: '9A3', xp: 450, createdAt: '2026-10-02T00:00:00Z' },
    ],
    customExercises: [],
    deletedExerciseIds: [],
    lessonProgress: [
      { userId: 2, lessonId: 'word-1-ribbon-soan-thao', quizScore: 2, quizTotal: 2, completedAt: '2026-10-12T08:00:00Z' },
      { userId: 2, lessonId: 'excel-1-lam-quen-o-tinh', quizScore: 2, quizTotal: 2, completedAt: '2026-10-14T09:00:00Z' },
    ],
    submissions: [
      { id: 1, userId: 2, exerciseId: 'ex-word-1', app: 'word', mode: 'studio', score: 9.2, layer1Score: 2.7, layer2Score: 6.5, passed: true, xpEarned: 80, fileName: '', createdAt: '2026-10-12T08:30:00Z' },
      { id: 2, userId: 2, exerciseId: 'ex-excel-1', app: 'excel', mode: 'studio', score: 8.5, layer1Score: 2.5, layer2Score: 6.0, passed: true, xpEarned: 85, fileName: '', createdAt: '2026-10-14T09:40:00Z' },
    ],
    badges: [
      { userId: 2, badgeId: 'first-step', earnedAt: '2026-10-12T08:00:00Z' },
      { userId: 2, badgeId: 'word-craft', earnedAt: '2026-10-12T08:30:00Z' },
      { userId: 2, badgeId: 'excel-wizard', earnedAt: '2026-10-14T09:40:00Z' },
    ],
    customMaterials: [],
  };
}

export function createGithubDbClient(env, hashPasswordFn, fetchImpl = fetch) {
  const token = env.GITHUB_TOKEN;
  const repoFull = env.GITHUB_DB_REPO || 'votamlong/officeedu-db';
  const filePath = env.GITHUB_DB_PATH || 'data/officeedu-db.json';
  const branch = env.GITHUB_DB_BRANCH || 'main';
  const apiUrl = `https://api.github.com/repos/${repoFull}/contents/${filePath}`;

  async function readDb() {
    const res = await fetchImpl(`${apiUrl}?ref=${encodeURIComponent(branch)}&_t=${Date.now()}`, {
      headers: { ...ghHeaders(token), 'Cache-Control': 'no-cache' },
    });
    if (res.status === 404) {
      const init = await createInitialDb(hashPasswordFn);
      const putRes = await writeDb(init, null, 'Initialize OfficeEdu VN GitHub DB');
      return { db: init, sha: putRes.sha };
    }
    if (!res.ok) {
      const errTxt = await res.text();
      throw new Error(`GitHub DB Read Error (${res.status}): ${errTxt}`);
    }
    const payload = await res.json();
    const db = JSON.parse(base64ToUtf8(payload.content));
    return { db, sha: payload.sha };
  }

  async function writeDb(db, sha, message = 'Update OfficeEdu VN DB') {
    const body = {
      message,
      content: utf8ToBase64(JSON.stringify(db, null, 2)),
      branch,
    };
    if (sha) body.sha = sha;
    const res = await fetchImpl(apiUrl, {
      method: 'PUT',
      headers: ghHeaders(token),
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const err = new Error(`GitHub DB Write Error (${res.status})`);
      err.status = res.status;
      throw err;
    }
    const out = await res.json();
    return { sha: out.content?.sha || null };
  }

  // Optimistic locking retry loop for concurrent student writes
  async function mutateDb(mutatorFn, message) {
    let lastErr = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      const { db, sha } = await readDb();
      const result = await mutatorFn(db);
      try {
        await writeDb(db, sha, message);
        return { db, result };
      } catch (err) {
        lastErr = err;
        if (err.status === 409 || err.status === 422) {
          continue; // SHA conflict -> re-read latest and retry
        }
        throw err;
      }
    }
    throw lastErr || new Error('GitHub DB conflict after retries');
  }

  function buildUserProfile(db, userId) {
    const user = (db.users || []).find((u) => u.id === userId);
    if (!user) return null;
    const badges = (db.badges || [])
      .filter((b) => b.userId === userId)
      .map((b) => ({ badge_id: b.badgeId, earned_at: b.earnedAt }));
    const completedLessons = (db.lessonProgress || [])
      .filter((l) => l.userId === userId)
      .map((l) => ({
        lesson_id: l.lessonId,
        quiz_score: l.quizScore,
        quiz_total: l.quizTotal,
        completed_at: l.completedAt,
      }));
    return {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.role,
      grade: user.grade,
      className: user.className,
      xp: user.xp,
      levelInfo: calculateLevelFromXp(user.xp),
      badges,
      completedLessons,
    };
  }

  function awardBadgesAndXp(db, userId, xpGain, ctx = {}) {
    const user = db.users.find((u) => u.id === userId);
    if (!user) return;
    user.xp = (user.xp || 0) + xpGain;
    const addBadge = (badgeId) => {
      if (!db.badges.some((b) => b.userId === userId && b.badgeId === badgeId)) {
        db.badges.push({ userId, badgeId, earnedAt: new Date().toISOString() });
      }
    };
    if (ctx.lessonCompleted) addBadge('first-step');
    if (ctx.app === 'word' && ctx.score >= 8) addBadge('word-craft');
    if (ctx.app === 'excel' && ctx.score >= 8) addBadge('excel-wizard');
    if (ctx.app === 'powerpoint' && ctx.score >= 8) addBadge('ppt-designer');
    if (ctx.score >= 10) addBadge('perfect-ten');
    if (user.xp >= 500) addBadge('icdl-ready');
  }

  function getMergedExercises(db) {
    const deleted = new Set(db.deletedExerciseIds || []);
    const customMap = new Map((db.customExercises || []).map((e) => [e.id, e]));
    const merged = [];
    for (const ex of EXERCISES) {
      if (deleted.has(ex.id)) continue;
      merged.push(customMap.get(ex.id) || ex);
      customMap.delete(ex.id);
    }
    for (const ce of customMap.values()) {
      if (!deleted.has(ce.id)) merged.push(ce);
    }
    return merged;
  }

  return {
    repoFull,
    readDb,
    mutateDb,
    buildUserProfile,
    awardBadgesAndXp,
    getMergedExercises,
    gradeSubmission,
    LESSONS,
    DRIVE_FOLDERS,
    calculateLevelFromXp,
    utf8ToBase64,
    base64ToUtf8,
  };
}
