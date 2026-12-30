import { DRIVE_FOLDERS, calculateLevelFromXp } from '@shared/constants.js';
import { LESSONS } from '@shared/lessonsData.js';
import { gradeSubmission } from '@shared/autoGrader.js';
import { computeOfficeStudentAnalytics } from '@shared/studentAnalytics.js';
import {
  exportWordDocxBuffer,
  exportExcelXlsxBuffer,
  exportPowerPointPptxBuffer,
  parseWordDocx,
  parseExcelXlsx,
  parsePowerPointPptx,
} from '@shared/officeParsers.js';
import { STATIC_STORAGE_KEY, createInitialStaticDb } from './staticSeed.js';

function loadDb() {
  try {
    const raw = localStorage.getItem(STATIC_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const init = createInitialStaticDb();
      const existingIds = new Set((parsed.exercises || []).map((e) => e.id));
      for (const ex of init.exercises) {
        if (!existingIds.has(ex.id)) parsed.exercises.push(ex);
      }
      return parsed;
    }
  } catch {
    // ignore
  }
  const init = createInitialStaticDb();
  localStorage.setItem(STATIC_STORAGE_KEY, JSON.stringify(init));
  return init;
}

function saveDb(db) {
  localStorage.setItem(STATIC_STORAGE_KEY, JSON.stringify(db));
}

function buildUserProfile(db, userId) {
  const user = db.users.find((u) => u.id === userId);
  if (!user) return null;
  const badges = db.badges
    .filter((b) => b.userId === userId)
    .map((b) => ({ badge_id: b.badgeId, earned_at: b.earnedAt }));
  const completedLessons = db.lessonProgress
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

function awardStaticBadges(db, userId, xpGain, ctx = {}) {
  const user = db.users.find((u) => u.id === userId);
  if (!user) return;
  user.xp += xpGain;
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

function getCurrentUserIdFromToken(token) {
  if (!token) return null;
  if (token.startsWith('static-token-')) {
    const id = Number(token.replace('static-token-', ''));
    return Number.isNaN(id) ? null : id;
  }
  return null;
}

export const staticStore = {
  async login({ username, password }) {
    const db = loadDb();
    const clean = String(username || '').trim().toLowerCase();
    const user = db.users.find((u) => u.username === clean && u.password === String(password));
    if (!user) throw new Error('Tên đăng nhập hoặc mật khẩu không đúng.');
    return {
      token: `static-token-${user.id}`,
      user: buildUserProfile(db, user.id),
    };
  },

  async register({ username, password, fullName, grade, className }) {
    const db = loadDb();
    const clean = String(username || '').trim().toLowerCase();
    if (!clean || !password || !fullName) throw new Error('Vui lòng điền đầy đủ thông tin.');
    if (db.users.some((u) => u.username === clean)) throw new Error('Tên đăng nhập đã tồn tại.');
    const id = Math.max(0, ...db.users.map((u) => u.id)) + 1;
    const g = [6, 7, 8, 9].includes(Number(grade)) ? Number(grade) : 6;
    db.users.push({
      id,
      username: clean,
      password: String(password),
      fullName: String(fullName).trim(),
      role: 'student',
      grade: g,
      className: String(className || `${g}A1`).trim(),
      xp: 0,
    });
    saveDb(db);
    return {
      token: `static-token-${id}`,
      user: buildUserProfile(db, id),
    };
  },

  async getMe(token) {
    const db = loadDb();
    const userId = getCurrentUserIdFromToken(token);
    if (!userId) throw new Error('Chưa đăng nhập.');
    const profile = buildUserProfile(db, userId);
    if (!profile) throw new Error('Không tìm thấy người dùng.');
    return { user: profile };
  },

  async changePassword(token, { currentPassword, newPassword }) {
    const db = loadDb();
    const userId = getCurrentUserIdFromToken(token);
    if (!userId) throw new Error('Vui lòng đăng nhập.');
    if (!currentPassword || !newPassword) {
      throw new Error('Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới.');
    }
    if (String(newPassword).length < 4) {
      throw new Error('Mật khẩu mới phải có ít nhất 4 ký tự.');
    }
    const user = db.users.find((u) => u.id === userId);
    if (!user) throw new Error('Không tìm thấy tài khoản.');
    if (user.password !== String(currentPassword)) {
      throw new Error('Mật khẩu hiện tại không đúng.');
    }
    user.password = String(newPassword);
    saveDb(db);
    return { message: 'Đã đổi mật khẩu thành công!' };
  },

  async getLessons(token) {
    const db = loadDb();
    const userId = getCurrentUserIdFromToken(token);
    const map = {};
    if (userId) {
      for (const lp of db.lessonProgress.filter((l) => l.userId === userId)) {
        map[lp.lessonId] = { quizScore: lp.quizScore, quizTotal: lp.quizTotal, completedAt: lp.completedAt };
      }
    }
    return {
      lessons: LESSONS.map((l) => ({ ...l, completion: map[l.id] || null })),
      folders: DRIVE_FOLDERS,
    };
  },

  async completeLesson(token, lessonId, { quizScore, quizTotal }) {
    const db = loadDb();
    const userId = getCurrentUserIdFromToken(token);
    if (!userId) throw new Error('Vui lòng đăng nhập để lưu tiến độ.');
    const lesson = LESSONS.find((l) => l.id === lessonId);
    if (!lesson) throw new Error('Không tìm thấy bài học.');
    const existing = db.lessonProgress.find((l) => l.userId === userId && l.lessonId === lessonId);
    let xpAwarded = 0;
    if (!existing) {
      db.lessonProgress.push({
        userId,
        lessonId,
        quizScore: Number(quizScore || 0),
        quizTotal: Number(quizTotal || lesson.quiz.length),
        completedAt: new Date().toISOString(),
      });
      xpAwarded = lesson.xpReward;
    } else {
      existing.quizScore = Math.max(existing.quizScore, Number(quizScore || 0));
      existing.completedAt = new Date().toISOString();
    }
    awardStaticBadges(db, userId, xpAwarded, { lessonCompleted: true });
    saveDb(db);
    return { ok: true, xpAwarded, user: buildUserProfile(db, userId) };
  },

  async getExercises(token) {
    const db = loadDb();
    const userId = getCurrentUserIdFromToken(token);
    const bestMap = {};
    if (userId) {
      for (const s of db.submissions.filter((sub) => sub.userId === userId)) {
        const cur = bestMap[s.exerciseId];
        if (!cur || s.score > cur.bestScore) {
          bestMap[s.exerciseId] = { bestScore: s.score, passed: Boolean(s.passed || cur?.passed) };
        } else if (s.passed) {
          cur.passed = true;
        }
      }
    }
    return {
      exercises: db.exercises.map((ex) => ({
        ...ex,
        userStatus: bestMap[ex.id] || null,
      })),
    };
  },

  async createExercise(token, payload) {
    const db = loadDb();
    const userId = getCurrentUserIdFromToken(token);
    const user = db.users.find((u) => u.id === userId);
    if (!user || user.role !== 'teacher') throw new Error('Chỉ giáo viên mới được thêm bài tập.');
    const id = payload.id || `ex-${payload.app}-${Date.now()}`;
    const starterState =
      payload.starterState ||
      (payload.app === 'word'
        ? { defaultFont: 'Times New Roman', header: '', footer: '', pageSetup: { margins: { top: 2, bottom: 2, left: 3, right: 1.5 }, columns: 1 }, paragraphs: [{ id: 'p1', text: payload.title, fontFamily: 'Times New Roman', fontSize: 13, bold: true, align: 'center', lineSpacing: 1.3 }], tables: [], images: [] }
        : payload.app === 'excel'
        ? { sheetName: 'BaiTap', cells: { A1: { value: payload.title, bold: true } }, charts: [] }
        : { theme: 'ocean', slides: [{ id: 'slide-1', layout: 'title', transition: 'fade', elements: [{ id: 'el-1', type: 'text', text: payload.title, x: 80, y: 180, w: 800, h: 80, fontSize: 34, bold: true, align: 'center', animation: 'none' }] }] });
    const ex = {
      id,
      app: payload.app,
      grade: Number(payload.grade),
      level: payload.level || 'co-ban',
      folderId: payload.folderId || '07-DU-AN-THUC-HANH',
      ppctRef: payload.ppctRef || '',
      createdByAi: Boolean(payload.createdByAi),
      createdBy: userId,
      createdAt: new Date().toISOString(),
      title: payload.title,
      description: payload.description || '',
      xpReward: Number(payload.xpReward || 80),
      durationMinutes: Number(payload.durationMinutes || 20),
      tasks: payload.tasks || ['Hoàn thành bài tập theo hướng dẫn.'],
      hints: payload.hints || ['Kiểm tra lại các định dạng trước khi nộp.'],
      starterState,
      solutionState: payload.solutionState || starterState,
      rubric: payload.rubric || { requiredFont: 'Times New Roman' },
    };
    db.exercises.push(ex);
    saveDb(db);
    return { exercise: ex };
  },

  async updateExercise(token, id, payload) {
    const db = loadDb();
    const userId = getCurrentUserIdFromToken(token);
    const user = db.users.find((u) => u.id === userId);
    if (!user || user.role !== 'teacher') throw new Error('Chỉ giáo viên mới được sửa bài tập.');
    const idx = db.exercises.findIndex((e) => e.id === id);
    if (idx === -1) throw new Error('Không tìm thấy bài tập.');
    db.exercises[idx] = { ...db.exercises[idx], ...payload };
    saveDb(db);
    return { exercise: db.exercises[idx] };
  },

  async deleteExercise(token, id) {
    const db = loadDb();
    const userId = getCurrentUserIdFromToken(token);
    const user = db.users.find((u) => u.id === userId);
    if (!user || user.role !== 'teacher') throw new Error('Chỉ giáo viên mới được xóa bài tập.');
    db.exercises = db.exercises.filter((e) => e.id !== id);
    saveDb(db);
    return { ok: true };
  },

  async downloadStarterFile(exerciseId, type = 'starter') {
    const db = loadDb();
    const ex = db.exercises.find((e) => e.id === exerciseId);
    if (!ex) throw new Error('Không tìm thấy bài tập.');
    const state = type === 'solution' ? ex.solutionState : ex.starterState;
    let bytes;
    let mime;
    let ext;
    if (ex.app === 'word') {
      bytes = await exportWordDocxBuffer(state);
      mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      ext = 'docx';
    } else if (ex.app === 'excel') {
      bytes = exportExcelXlsxBuffer(state);
      mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      ext = 'xlsx';
    } else {
      bytes = await exportPowerPointPptxBuffer(state);
      mime = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
      ext = 'pptx';
    }
    return { blob: new Blob([bytes], { type: mime }), filename: `${ex.id}-${type}.${ext}` };
  },

  async gradeStudio(token, exerciseId, { state, dryRun = false, mode = 'studio' }) {
    const db = loadDb();
    const ex = db.exercises.find((e) => e.id === exerciseId);
    if (!ex) throw new Error('Không tìm thấy bài tập.');
    const report = gradeSubmission(ex.app, state, ex.rubric);
    const userId = getCurrentUserIdFromToken(token);
    let xpEarned = 0;
    let profile = null;
    if (!dryRun && userId) {
      const prevPassed = db.submissions.some((s) => s.userId === userId && s.exerciseId === ex.id && s.passed);
      const anyPrev = db.submissions.some((s) => s.userId === userId && s.exerciseId === ex.id);
      if (report.passed && !prevPassed) xpEarned = ex.xpReward;
      else if (!anyPrev) xpEarned = Math.round(ex.xpReward * 0.25);

      db.submissions.push({
        id: Date.now(),
        userId,
        exerciseId: ex.id,
        app: ex.app,
        mode,
        score: report.totalScore,
        layer1Score: report.layer1Score,
        layer2Score: report.layer2Score,
        passed: report.passed,
        xpEarned,
        fileName: '',
        createdAt: new Date().toISOString(),
      });
      awardStaticBadges(db, userId, xpEarned, { app: ex.app, score: report.totalScore });
      saveDb(db);
      profile = buildUserProfile(db, userId);
    }
    return { report, xpEarned, user: profile };
  },

  async gradeUpload(token, exerciseId, file) {
    const db = loadDb();
    const ex = db.exercises.find((e) => e.id === exerciseId);
    if (!ex) throw new Error('Không tìm thấy bài tập.');
    const ab = await file.arrayBuffer();
    const uint8 = new Uint8Array(ab);
    let parsedState;
    if (ex.app === 'word') parsedState = await parseWordDocx(uint8);
    else if (ex.app === 'excel') parsedState = await parseExcelXlsx(uint8);
    else parsedState = await parsePowerPointPptx(uint8);

    const report = gradeSubmission(ex.app, parsedState, ex.rubric);
    const userId = getCurrentUserIdFromToken(token);
    let xpEarned = 0;
    let profile = null;
    if (userId) {
      const prevPassed = db.submissions.some((s) => s.userId === userId && s.exerciseId === ex.id && s.passed);
      if (report.passed && !prevPassed) xpEarned = ex.xpReward;
      db.submissions.push({
        id: Date.now(),
        userId,
        exerciseId: ex.id,
        app: ex.app,
        mode: 'upload',
        score: report.totalScore,
        layer1Score: report.layer1Score,
        layer2Score: report.layer2Score,
        passed: report.passed,
        xpEarned,
        fileName: file.name,
        createdAt: new Date().toISOString(),
      });
      awardStaticBadges(db, userId, xpEarned, { app: ex.app, score: report.totalScore });
      saveDb(db);
      profile = buildUserProfile(db, userId);
    }
    return { report, parsedState, fileName: file.name, xpEarned, user: profile };
  },

  recordExternalGrade(token, exerciseId, mode, report, fileName = '') {
    const db = loadDb();
    const ex = db.exercises.find((e) => e.id === exerciseId);
    const userId = getCurrentUserIdFromToken(token);
    if (!ex || !userId || !report) return { xpEarned: 0, user: null };
    const prevPassed = db.submissions.some((s) => s.userId === userId && s.exerciseId === ex.id && s.passed);
    const anyPrev = db.submissions.some((s) => s.userId === userId && s.exerciseId === ex.id);
    let xpEarned = 0;
    if (report.passed && !prevPassed) xpEarned = ex.xpReward;
    else if (!anyPrev) xpEarned = Math.round(ex.xpReward * 0.25);

    db.submissions.push({
      id: Date.now(),
      userId,
      exerciseId: ex.id,
      app: ex.app,
      mode,
      score: report.totalScore,
      layer1Score: report.layer1Score,
      layer2Score: report.layer2Score,
      passed: report.passed,
      xpEarned,
      fileName,
      createdAt: new Date().toISOString(),
    });
    awardStaticBadges(db, userId, xpEarned, { app: ex.app, score: report.totalScore });
    saveDb(db);
    return { xpEarned, user: buildUserProfile(db, userId) };
  },

  async getMySubmissions(token) {
    const db = loadDb();
    const userId = getCurrentUserIdFromToken(token);
    if (!userId) return { submissions: [] };
    const subs = db.submissions
      .filter((s) => s.userId === userId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((s) => ({
        id: s.id,
        exercise_id: s.exerciseId,
        exercise_title: db.exercises.find((e) => e.id === s.exerciseId)?.title || s.exerciseId,
        app: s.app,
        mode: s.mode,
        score: s.score,
        layer1_score: s.layer1Score,
        layer2_score: s.layer2Score,
        passed: s.passed,
        xp_earned: s.xpEarned,
        file_name: s.fileName,
        created_at: s.createdAt,
      }));
    return { submissions: subs };
  },

  async getMaterials() {
    const db = loadDb();
    let baseFolders = DRIVE_FOLDERS.map((f) => ({ ...f, files: [] }));
    try {
      const resp = await fetch('./materials-manifest.json');
      if (resp.ok) {
        const manifest = await resp.json();
        if (Array.isArray(manifest)) {
          baseFolders = manifest.map((folder) => ({
            ...folder,
            files: (folder.files || []).map((f) => ({
              ...f,
              url: f.url?.startsWith('/materials/') ? `.${f.url}` : f.url,
            })),
          }));
        }
      }
    } catch {
      // fallback
    }
    for (const cm of db.customMaterials || []) {
      const target = baseFolders.find((f) => f.id === cm.folderId);
      if (target) target.files.push(cm);
    }
    return { folders: baseFolders };
  },

  async uploadMaterial(token, folderId, file) {
    const db = loadDb();
    const userId = getCurrentUserIdFromToken(token);
    const user = db.users.find((u) => u.id === userId);
    if (!user || user.role !== 'teacher') throw new Error('Chỉ giáo viên mới được tải học liệu.');
    const ext = file.name.split('.').pop().toLowerCase();
    const dataUrl = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(file);
    });
    db.customMaterials = db.customMaterials || [];
    db.customMaterials.push({
      id: `${folderId}/${file.name}`,
      folderId,
      fileName: file.name,
      ext,
      sizeBytes: file.size,
      updatedAt: new Date().toISOString(),
      url: dataUrl,
      isStaticUpload: true,
    });
    saveDb(db);
    return this.getMaterials();
  },

  async deleteMaterial(token, folderId, fileName) {
    const db = loadDb();
    db.customMaterials = (db.customMaterials || []).filter(
      (m) => !(m.folderId === folderId && m.fileName === fileName)
    );
    saveDb(db);
    return this.getMaterials();
  },

  async getTeacherStudents(token, { grade, className } = {}) {
    const db = loadDb();
    const userId = getCurrentUserIdFromToken(token);
    const user = db.users.find((u) => u.id === userId);
    if (!user || user.role !== 'teacher') throw new Error('Chỉ giáo viên mới xem được bảng điểm.');

    let students = db.users.filter((u) => u.role === 'student');
    if (grade) students = students.filter((u) => Number(u.grade) === Number(grade));
    if (className) {
      const q = className.trim().toLowerCase();
      students = students.filter((u) => u.className.toLowerCase().includes(q));
    }

    const rows = students.map((st) => {
      const subs = db.submissions.filter((s) => s.userId === st.id);
      const bestFor = (app) => {
        const list = subs.filter((s) => s.app === app).map((s) => s.score);
        return list.length ? Math.max(...list) : null;
      };
      const w = bestFor('word');
      const e = bestFor('excel');
      const p = bestFor('powerpoint');
      const valid = [w, e, p].filter((x) => x !== null);
      const avg = valid.length ? Number((valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(2)) : null;
      return {
        id: st.id,
        username: st.username,
        fullName: st.fullName,
        grade: st.grade,
        className: st.className,
        xp: st.xp,
        levelInfo: calculateLevelFromXp(st.xp),
        lessonsCompleted: db.lessonProgress.filter((l) => l.userId === st.id).length,
        wordScore: w,
        excelScore: e,
        pptScore: p,
        avgScore: avg,
      };
    });
    return { students: rows };
  },

  async getTeacherAnalytics(token, { grade, className } = {}) {
    const db = loadDb();
    const userId = getCurrentUserIdFromToken(token);
    const user = db.users.find((u) => u.id === userId);
    if (!user || user.role !== 'teacher') throw new Error('Chỉ giáo viên mới xem được phân tích tuyển chọn.');
    const analytics = computeOfficeStudentAnalytics({
      users: db.users || [],
      submissions: db.submissions || [],
      lessonProgress: db.lessonProgress || [],
      exercises: db.exercises || [],
      gradeFilter: grade || '',
      classFilter: className || '',
    });
    return { analytics };
  },

  async resetStudentPassword(token, studentId, newPassword) {
    const db = loadDb();
    const userId = getCurrentUserIdFromToken(token);
    const teacher = db.users.find((u) => u.id === userId);
    if (!teacher || teacher.role !== 'teacher') {
      throw new Error('Chỉ giáo viên mới có quyền đặt lại mật khẩu.');
    }
    if (!newPassword || String(newPassword).length < 4) {
      throw new Error('Mật khẩu mới phải có ít nhất 4 ký tự.');
    }
    const student = db.users.find((u) => u.id === Number(studentId) && u.role === 'student');
    if (!student) throw new Error('Không tìm thấy tài khoản học sinh.');
    student.password = String(newPassword);
    saveDb(db);
    return { message: `Đã đặt lại mật khẩu cho học sinh ${student.fullName} (${student.username}).` };
  },

  async getTeacherAccounts(token) {
    const db = loadDb();
    const userId = getCurrentUserIdFromToken(token);
    const teacher = db.users.find((u) => u.id === userId);
    if (!teacher || teacher.role !== 'teacher') {
      throw new Error('Chỉ giáo viên mới xem được danh sách giáo viên.');
    }
    const teachers = db.users
      .filter((u) => u.role === 'teacher')
      .map((t) => ({
        id: t.id,
        username: t.username,
        fullName: t.fullName,
        className: t.className || 'Tổ Tin học',
        role: 'teacher',
        createdAt: t.createdAt || null,
      }));
    return { teachers };
  },

  async createTeacherAccount(token, { username, password, fullName, department }) {
    const db = loadDb();
    const userId = getCurrentUserIdFromToken(token);
    const teacher = db.users.find((u) => u.id === userId);
    if (!teacher || teacher.role !== 'teacher') {
      throw new Error('Chỉ giáo viên mới có quyền thêm tài khoản giáo viên.');
    }
    const cleanUser = String(username || '').trim().toLowerCase();
    const cleanName = String(fullName || '').trim();
    const cleanDept = String(department || 'Tổ Tin học THCS').trim();
    if (!cleanUser || cleanUser.length < 3 || !/^[a-z0-9_.-]+$/.test(cleanUser)) {
      throw new Error('Tên đăng nhập giáo viên tối thiểu 3 ký tự (chữ không dấu, số, _ . -).');
    }
    if (!cleanName || cleanName.length < 2) throw new Error('Vui lòng nhập đầy đủ Họ và tên giáo viên.');
    if (!password || String(password).length < 4) throw new Error('Mật khẩu khởi tạo phải có ít nhất 4 ký tự.');
    if (db.users.some((u) => u.username === cleanUser)) throw new Error('Tên đăng nhập này đã tồn tại.');

    const id = Math.max(0, ...db.users.map((u) => u.id)) + 1;
    const newTeacher = {
      id,
      username: cleanUser,
      password: String(password),
      fullName: cleanName,
      role: 'teacher',
      grade: null,
      className: cleanDept,
      xp: 0,
      createdAt: new Date().toISOString(),
    };
    db.users.push(newTeacher);
    saveDb(db);
    return {
      message: `Đã tạo tài khoản giáo viên ${newTeacher.fullName} (@${newTeacher.username}).`,
      teacher: {
        id: newTeacher.id,
        username: newTeacher.username,
        fullName: newTeacher.fullName,
        className: newTeacher.className,
        role: 'teacher',
        createdAt: newTeacher.createdAt,
      },
    };
  },

  async resetTeacherAccountPassword(token, teacherId, newPassword) {
    const db = loadDb();
    const userId = getCurrentUserIdFromToken(token);
    const teacher = db.users.find((u) => u.id === userId);
    if (!teacher || teacher.role !== 'teacher') throw new Error('Chỉ giáo viên mới có quyền đặt lại mật khẩu.');
    if (!newPassword || String(newPassword).length < 4) throw new Error('Mật khẩu mới phải có ít nhất 4 ký tự.');
    const target = db.users.find((u) => u.id === Number(teacherId) && u.role === 'teacher');
    if (!target) throw new Error('Không tìm thấy tài khoản giáo viên.');
    target.password = String(newPassword);
    saveDb(db);
    return { message: `Đã đặt lại mật khẩu cho giáo viên ${target.fullName} (${target.username}).` };
  },

  async deleteTeacherAccount(token, teacherId) {
    const db = loadDb();
    const userId = getCurrentUserIdFromToken(token);
    const teacher = db.users.find((u) => u.id === userId);
    if (!teacher || teacher.role !== 'teacher') throw new Error('Chỉ giáo viên mới có quyền xóa tài khoản giáo viên.');
    const id = Number(teacherId);
    if (id === userId) throw new Error('Không thể tự xóa tài khoản đang đăng nhập.');
    const target = db.users.find((u) => u.id === id && u.role === 'teacher');
    if (!target) throw new Error('Không tìm thấy tài khoản giáo viên.');
    if (target.username === 'giaovien') throw new Error('Không thể xóa tài khoản giáo viên quản trị gốc (giaovien).');
    db.users = db.users.filter((u) => u.id !== id);
    saveDb(db);
    return { ok: true, message: `Đã xóa tài khoản giáo viên @${target.username}.` };
  },

  async exportTeacherCsv(token, filters = {}) {
    const { students } = await this.getTeacherStudents(token, filters);
    const headers = ['STT', 'Họ và tên', 'Tên đăng nhập', 'Khối', 'Lớp', 'XP', 'Số bài lý thuyết', 'Điểm Word', 'Điểm Excel', 'Điểm PowerPoint', 'Trung bình'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [headers.map(esc).join(',')];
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
          .map(esc)
          .join(',')
      );
    });
    const csvWithBom = '\uFEFF' + lines.join('\r\n');
    return new Blob([csvWithBom], { type: 'text/csv;charset=utf-8;' });
  },
};
