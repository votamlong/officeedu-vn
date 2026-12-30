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
import { createGithubDbClient } from './githubDb.js';

function arrayBufferToBase64(ab) {
  const bytes = new Uint8Array(ab);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function base64ToUint8(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function handleGithubDbApi({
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
  fetchImpl = fetch,
}) {
  const gh = createGithubDbClient(env, hashPassword, fetchImpl);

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
    const passHash = await hashPassword(password);
    const parsedGrade = [6, 7, 8, 9].includes(Number(grade)) ? Number(grade) : 6;

    try {
      const { result } = await gh.mutateDb((db) => {
        if (db.users.some((u) => u.username === cleanUser)) {
          const e = new Error('Tên đăng nhập đã tồn tại. Hãy chọn tên khác.');
          e.status = 409;
          throw e;
        }
        const id = Math.max(0, ...db.users.map((u) => u.id)) + 1;
        const user = {
          id,
          username: cleanUser,
          passwordHash: passHash,
          fullName: String(fullName).trim(),
          role: 'student',
          grade: parsedGrade,
          className: String(className || `${parsedGrade}A1`).trim(),
          xp: 0,
          createdAt: new Date().toISOString(),
        };
        db.users.push(user);
        return { user, profile: gh.buildUserProfile(db, id) };
      }, `Register student ${cleanUser}`);

      const token = await signJwt(
        {
          id: result.user.id,
          username: result.user.username,
          role: result.user.role,
          fullName: result.user.fullName,
          grade: result.user.grade,
          className: result.user.className,
        },
        secret
      );
      return jsonResponse({ token, user: result.profile }, 201, request);
    } catch (err) {
      return jsonResponse({ error: err.message }, err.status || 500, request);
    }
  }

  // AUTH: LOGIN
  if (url.pathname === '/api/auth/login' && request.method === 'POST') {
    const { username, password } = await request.json();
    if (!username || !password) {
      return jsonResponse({ error: 'Vui lòng nhập Tên đăng nhập và Mật khẩu.' }, 400, request);
    }
    const cleanUser = String(username).trim().toLowerCase();
    const { db } = await gh.readDb();
    const user = db.users.find((u) => u.username === cleanUser);
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return jsonResponse({ error: 'Tên đăng nhập hoặc mật khẩu không đúng.' }, 401, request);
    }
    const token = await signJwt(
      {
        id: user.id,
        username: user.username,
        role: user.role,
        fullName: user.fullName,
        grade: user.grade,
        className: user.className,
      },
      secret
    );
    return jsonResponse({ token, user: gh.buildUserProfile(db, user.id) }, 200, request);
  }

  // AUTH: ME
  if (url.pathname === '/api/auth/me' && request.method === 'GET') {
    if (!authUser) return jsonResponse({ error: 'Vui lòng đăng nhập.' }, 401, request);
    const { db } = await gh.readDb();
    const profile = gh.buildUserProfile(db, authUser.id);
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
    const { db } = await gh.readDb();
    const target = db.users.find((u) => u.id === authUser.id);
    if (!target) return jsonResponse({ error: 'Không tìm thấy tài khoản.' }, 404, request);
    const valid = await verifyPassword(currentPassword, target.passwordHash);
    if (!valid) return jsonResponse({ error: 'Mật khẩu hiện tại không đúng.' }, 401, request);

    const nextHash = await hashPassword(newPassword);
    await gh.mutateDb((wdb) => {
      const u = wdb.users.find((item) => item.id === authUser.id);
      if (u) u.passwordHash = nextHash;
    }, `Change password for ${authUser.username}`);
    return jsonResponse({ message: 'Đã đổi mật khẩu thành công!' }, 200, request);
  }

  // LESSONS
  if (url.pathname === '/api/lessons' && request.method === 'GET') {
    const completedMap = {};
    if (authUser) {
      const { db } = await gh.readDb();
      for (const lp of db.lessonProgress.filter((l) => l.userId === authUser.id)) {
        completedMap[lp.lessonId] = { quizScore: lp.quizScore, quizTotal: lp.quizTotal, completedAt: lp.completedAt };
      }
    }
    return jsonResponse(
      {
        lessons: gh.LESSONS.map((l) => ({ ...l, completion: completedMap[l.id] || null })),
        folders: gh.DRIVE_FOLDERS,
      },
      200,
      request
    );
  }

  const lessonCompleteMatch = url.pathname.match(/^\/api\/lessons\/([^/]+)\/complete$/);
  if (lessonCompleteMatch && request.method === 'POST') {
    if (!authUser) return jsonResponse({ error: 'Vui lòng đăng nhập để lưu tiến độ.' }, 401, request);
    const lessonId = decodeURIComponent(lessonCompleteMatch[1]);
    const lesson = gh.LESSONS.find((l) => l.id === lessonId);
    if (!lesson) return jsonResponse({ error: 'Không tìm thấy bài học.' }, 404, request);
    const { quizScore = 0, quizTotal = lesson.quiz.length } = await request.json();

    const { result } = await gh.mutateDb((db) => {
      const existing = db.lessonProgress.find((l) => l.userId === authUser.id && l.lessonId === lesson.id);
      let xpAwarded = 0;
      if (!existing) {
        db.lessonProgress.push({
          userId: authUser.id,
          lessonId: lesson.id,
          quizScore: Number(quizScore),
          quizTotal: Number(quizTotal),
          completedAt: new Date().toISOString(),
        });
        xpAwarded = lesson.xpReward;
      } else {
        existing.quizScore = Math.max(existing.quizScore, Number(quizScore));
        existing.completedAt = new Date().toISOString();
      }
      gh.awardBadgesAndXp(db, authUser.id, xpAwarded, { lessonCompleted: true });
      return { xpAwarded, user: gh.buildUserProfile(db, authUser.id) };
    }, `Complete lesson ${lesson.id} by ${authUser.username}`);

    return jsonResponse({ ok: true, ...result }, 200, request);
  }

  // EXERCISES
  if (url.pathname === '/api/exercises' && request.method === 'GET') {
    const { db } = await gh.readDb();
    const list = gh.getMergedExercises(db);
    const bestMap = {};
    if (authUser) {
      for (const s of db.submissions.filter((sub) => sub.userId === authUser.id)) {
        const cur = bestMap[s.exerciseId];
        if (!cur || s.score > cur.bestScore) {
          bestMap[s.exerciseId] = { bestScore: s.score, passed: Boolean(s.passed || cur?.passed) };
        } else if (s.passed) {
          cur.passed = true;
        }
      }
    }
    return jsonResponse(
      { exercises: list.map((ex) => ({ ...ex, userStatus: bestMap[ex.id] || null })) },
      200,
      request
    );
  }

  const starterMatch = url.pathname.match(/^\/api\/exercises\/([^/]+)\/starter-file$/);
  if (starterMatch && request.method === 'GET') {
    const exId = decodeURIComponent(starterMatch[1]);
    const { db } = await gh.readDb();
    const ex = gh.getMergedExercises(db).find((e) => e.id === exId);
    if (!ex) return jsonResponse({ error: 'Không tìm thấy bài tập.' }, 404, request);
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

  if (url.pathname === '/api/exercises' && request.method === 'POST') {
    if (!authUser || authUser.role !== 'teacher') {
      return jsonResponse({ error: 'Chỉ giáo viên mới được thêm bài tập.' }, 403, request);
    }
    const body = await request.json();
    if (!body.title || !body.app || !body.grade) {
      return jsonResponse({ error: 'Thiếu thông tin bài tập.' }, 400, request);
    }
    const id = body.id || `ex-${body.app}-${Date.now()}`;
    const starterState =
      body.starterState ||
      (body.app === 'word'
        ? { defaultFont: 'Times New Roman', header: '', footer: '', pageSetup: { margins: { top: 2, bottom: 2, left: 3, right: 1.5 }, columns: 1 }, paragraphs: [{ id: 'p1', text: body.title, fontFamily: 'Times New Roman', fontSize: 13, bold: true, align: 'center', lineSpacing: 1.3 }], tables: [], images: [] }
        : body.app === 'excel'
        ? { sheetName: 'BaiTap', cells: { A1: { value: body.title, bold: true } }, charts: [] }
        : { theme: 'ocean', slides: [{ id: 'slide-1', layout: 'title', transition: 'fade', elements: [{ id: 'el-1', type: 'text', text: body.title, x: 80, y: 180, w: 800, h: 80, fontSize: 34, bold: true, align: 'center', animation: 'none' }] }] });
    const ex = {
      id,
      app: body.app,
      grade: Number(body.grade),
      level: body.level || 'co-ban',
      folderId: body.folderId || '07-DU-AN-THUC-HANH',
      ppctRef: body.ppctRef || '',
      title: body.title,
      description: body.description || '',
      xpReward: Number(body.xpReward || 80),
      durationMinutes: Number(body.durationMinutes || 20),
      tasks: body.tasks || ['Hoàn thành bài tập theo hướng dẫn.'],
      hints: body.hints || ['Kiểm tra lại định dạng trước khi nộp.'],
      starterState,
      solutionState: body.solutionState || starterState,
      rubric: body.rubric || (body.app === 'word' ? { requiredFont: 'Times New Roman', requiredKeywords: [body.title] } : body.app === 'excel' ? { formulaChecks: [] } : { minSlides: 1, checkNoOverflow: true }),
      createdBy: authUser.id,
      createdByAi: Boolean(body.createdByAi),
      createdAt: new Date().toISOString(),
    };

    await gh.mutateDb((db) => {
      db.customExercises = db.customExercises || [];
      db.customExercises.push(ex);
    }, `Create exercise ${id}`);
    return jsonResponse({ exercise: ex }, 201, request);
  }

  const exItemMatch = url.pathname.match(/^\/api\/exercises\/([^/]+)$/);
  if (exItemMatch && request.method === 'PUT') {
    if (!authUser || authUser.role !== 'teacher') {
      return jsonResponse({ error: 'Chỉ giáo viên mới được sửa bài tập.' }, 403, request);
    }
    const id = decodeURIComponent(exItemMatch[1]);
    const b = await request.json();
    const { result } = await gh.mutateDb((db) => {
      const existing = gh.getMergedExercises(db).find((e) => e.id === id);
      if (!existing) {
        const err = new Error('Không tìm thấy bài tập.');
        err.status = 404;
        throw err;
      }
      const updated = { ...existing, ...b };
      db.customExercises = db.customExercises || [];
      const idx = db.customExercises.findIndex((e) => e.id === id);
      if (idx >= 0) db.customExercises[idx] = updated;
      else db.customExercises.push(updated);
      return updated;
    }, `Update exercise ${id}`);
    return jsonResponse({ exercise: result }, 200, request);
  }

  if (exItemMatch && request.method === 'DELETE') {
    if (!authUser || authUser.role !== 'teacher') {
      return jsonResponse({ error: 'Chỉ giáo viên mới được xóa bài tập.' }, 403, request);
    }
    const id = decodeURIComponent(exItemMatch[1]);
    await gh.mutateDb((db) => {
      db.deletedExerciseIds = db.deletedExerciseIds || [];
      if (!db.deletedExerciseIds.includes(id)) db.deletedExerciseIds.push(id);
      db.customExercises = (db.customExercises || []).filter((e) => e.id !== id);
    }, `Delete exercise ${id}`);
    return jsonResponse({ ok: true }, 200, request);
  }

  // AUTO-GRADE
  const gradeMatch = url.pathname.match(/^\/api\/grade\/([^/]+)$/);
  if (gradeMatch && request.method === 'POST') {
    const exId = decodeURIComponent(gradeMatch[1]);
    const { state, dryRun = false, mode = 'studio', fileName = '' } = await request.json();
    if (!state) return jsonResponse({ error: 'Thiếu dữ liệu bài làm.' }, 400, request);

    const { db } = await gh.readDb();
    const ex = gh.getMergedExercises(db).find((e) => e.id === exId);
    if (!ex) return jsonResponse({ error: 'Không tìm thấy bài tập.' }, 404, request);

    const report = gh.gradeSubmission(ex.app, state, ex.rubric);
    if (!dryRun && authUser) {
      const { result } = await gh.mutateDb((wdb) => {
        const prevBest = wdb.submissions.filter((s) => s.userId === authUser.id && s.exerciseId === ex.id);
        const prevPassed = prevBest.some((s) => s.passed);
        let xpEarned = 0;
        if (report.passed && !prevPassed) xpEarned = ex.xpReward;
        else if (prevBest.length === 0) xpEarned = Math.round(ex.xpReward * 0.25);

        wdb.submissions.push({
          id: Date.now(),
          userId: authUser.id,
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
        gh.awardBadgesAndXp(wdb, authUser.id, xpEarned, { app: ex.app, score: report.totalScore });
        return { xpEarned, user: gh.buildUserProfile(wdb, authUser.id) };
      }, `Grade ${ex.id} for ${authUser.username}: ${report.totalScore}/10`);
      return jsonResponse({ report, ...result }, 200, request);
    }
    return jsonResponse({ report, xpEarned: 0, user: null }, 200, request);
  }

  const gradeUploadMatch = url.pathname.match(/^\/api\/grade\/([^/]+)\/upload$/);
  if (gradeUploadMatch && request.method === 'POST') {
    const exId = decodeURIComponent(gradeUploadMatch[1]);
    const formData = await request.formData();
    const file = formData.get('file');
    if (!file || typeof file.arrayBuffer !== 'function') {
      return jsonResponse({ error: 'Vui lòng chọn tệp bài làm.' }, 400, request);
    }
    const { db } = await gh.readDb();
    const ex = gh.getMergedExercises(db).find((e) => e.id === exId);
    if (!ex) return jsonResponse({ error: 'Không tìm thấy bài tập.' }, 404, request);

    const uint8 = new Uint8Array(await file.arrayBuffer());
    let parsedState;
    if (ex.app === 'word') parsedState = await parseWordDocx(uint8);
    else if (ex.app === 'excel') parsedState = await parseExcelXlsx(uint8);
    else parsedState = await parsePowerPointPptx(uint8);

    const report = gh.gradeSubmission(ex.app, parsedState, ex.rubric);
    if (authUser && formData.get('dryRun') !== 'true') {
      const { result } = await gh.mutateDb((wdb) => {
        const prevPassed = wdb.submissions.some((s) => s.userId === authUser.id && s.exerciseId === ex.id && s.passed);
        const xpEarned = report.passed && !prevPassed ? ex.xpReward : 0;
        wdb.submissions.push({
          id: Date.now(),
          userId: authUser.id,
          exerciseId: ex.id,
          app: ex.app,
          mode: 'upload',
          score: report.totalScore,
          layer1Score: report.layer1Score,
          layer2Score: report.layer2Score,
          passed: report.passed,
          xpEarned,
          fileName: file.name || '',
          createdAt: new Date().toISOString(),
        });
        gh.awardBadgesAndXp(wdb, authUser.id, xpEarned, { app: ex.app, score: report.totalScore });
        return { xpEarned, user: gh.buildUserProfile(wdb, authUser.id) };
      }, `Upload grade ${ex.id} for ${authUser.username}`);
      return jsonResponse({ report, parsedState, fileName: file.name || '', ...result }, 200, request);
    }
    return jsonResponse({ report, parsedState, fileName: file.name || '', xpEarned: 0, user: null }, 200, request);
  }

  // MY SUBMISSIONS
  if (url.pathname === '/api/submissions/my' && request.method === 'GET') {
    if (!authUser) return jsonResponse({ error: 'Vui lòng đăng nhập.' }, 401, request);
    const { db } = await gh.readDb();
    const exMap = Object.fromEntries(gh.getMergedExercises(db).map((e) => [e.id, e.title]));
    const subs = db.submissions
      .filter((s) => s.userId === authUser.id)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 100)
      .map((s) => ({
        id: s.id,
        exercise_id: s.exerciseId,
        exercise_title: exMap[s.exerciseId] || s.exerciseId,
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
    return jsonResponse({ submissions: subs }, 200, request);
  }

  // MATERIALS
  if (url.pathname === '/api/materials' && request.method === 'GET') {
    let folders = gh.DRIVE_FOLDERS.map((f) => ({ ...f, files: [] }));
    if (env.ASSETS) {
      try {
        const mResp = await env.ASSETS.fetch(new URL('/materials-manifest.json', request.url));
        if (mResp.ok) {
          const parsed = await mResp.json();
          if (Array.isArray(parsed)) folders = parsed;
        }
      } catch {}
    }
    const { db } = await gh.readDb();
    for (const cm of db.customMaterials || []) {
      const target = folders.find((f) => f.id === cm.folderId);
      if (target) {
        target.files.push({
          id: `gh-${cm.id}`,
          folderId: cm.folderId,
          fileName: cm.fileName,
          ext: cm.ext,
          sizeBytes: cm.sizeBytes,
          updatedAt: cm.createdAt,
          url: `/api/materials/custom/${cm.id}`,
        });
      }
    }
    return jsonResponse({ folders }, 200, request);
  }

  const customMatMatch = url.pathname.match(/^\/api\/materials\/custom\/(\d+)$/);
  if (customMatMatch && request.method === 'GET') {
    const id = Number(customMatMatch[1]);
    const { db } = await gh.readDb();
    const row = (db.customMaterials || []).find((m) => m.id === id);
    if (!row) return jsonResponse({ error: 'Không tìm thấy tài liệu.' }, 404, request);
    const bytes = base64ToUint8(row.contentBase64);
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
        'Content-Disposition': row.ext === 'pdf' ? 'inline' : `attachment; filename="${row.fileName}"`,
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
    if (!gh.DRIVE_FOLDERS.some((f) => f.id === folderId) || !file) {
      return jsonResponse({ error: 'Thư mục hoặc tệp tải lên không hợp lệ.' }, 400, request);
    }
    const name = String(file.name || 'material');
    const ext = name.split('.').pop().toLowerCase();
    if (!['pdf', 'docx', 'xlsx', 'pptx', 'html', 'json'].includes(ext)) {
      return jsonResponse({ error: 'Chỉ hỗ trợ .pdf, .docx, .xlsx, .pptx, .html, .json' }, 400, request);
    }
    const ab = await file.arrayBuffer();
    if (ab.byteLength > 1024 * 1024) {
      return jsonResponse({ error: 'Tệp tải lên GitHub DB tối đa 1 MB.' }, 400, request);
    }
    await gh.mutateDb((db) => {
      db.customMaterials = db.customMaterials || [];
      db.customMaterials.push({
        id: Date.now(),
        folderId,
        fileName: name,
        ext,
        sizeBytes: ab.byteLength,
        contentBase64: arrayBufferToBase64(ab),
        createdAt: new Date().toISOString(),
      });
    }, `Upload material ${name}`);
    return jsonResponse({ ok: true }, 201, request);
  }

  const delMatMatch = url.pathname.match(/^\/api\/materials\/([^/]+)\/([^/]+)$/);
  if (delMatMatch && request.method === 'DELETE') {
    if (!authUser || authUser.role !== 'teacher') {
      return jsonResponse({ error: 'Chỉ giáo viên mới được xóa học liệu.' }, 403, request);
    }
    const folderId = decodeURIComponent(delMatMatch[1]);
    const fileName = decodeURIComponent(delMatMatch[2]);
    await gh.mutateDb((db) => {
      db.customMaterials = (db.customMaterials || []).filter(
        (m) => !(m.folderId === folderId && m.fileName === fileName)
      );
    }, `Delete material ${fileName}`);
    return jsonResponse({ ok: true }, 200, request);
  }

  // TEACHER ROSTER & CSV
  const buildRoster = (db) => {
    const gradeFilter = url.searchParams.get('grade');
    const classFilter = url.searchParams.get('className');
    let students = db.users.filter((u) => u.role === 'student');
    if (gradeFilter) students = students.filter((u) => Number(u.grade) === Number(gradeFilter));
    if (classFilter) {
      const q = classFilter.trim().toLowerCase();
      students = students.filter((u) => (u.className || '').toLowerCase().includes(q));
    }
    students.sort((a, b) => (a.grade || 0) - (b.grade || 0) || (a.fullName || '').localeCompare(b.fullName || '', 'vi'));

    return students.map((st) => {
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
        levelInfo: gh.calculateLevelFromXp(st.xp),
        lessonsCompleted: db.lessonProgress.filter((l) => l.userId === st.id).length,
        wordScore: w,
        excelScore: e,
        pptScore: p,
        avgScore: avg,
      };
    });
  };

  if (url.pathname === '/api/teacher/students' && request.method === 'GET') {
    if (!authUser || authUser.role !== 'teacher') {
      return jsonResponse({ error: 'Chỉ giáo viên mới xem được danh sách học sinh.' }, 403, request);
    }
    const { db } = await gh.readDb();
    return jsonResponse({ students: buildRoster(db) }, 200, request);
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
    const nextHash = await hashPassword(newPassword);
    const studentInfo = await gh.mutateDb((wdb) => {
      const st = wdb.users.find((u) => u.id === studentId && u.role === 'student');
      if (!st) return null;
      st.passwordHash = nextHash;
      return { fullName: st.fullName, username: st.username };
    }, `Teacher ${authUser.username} reset password for student #${studentId}`);
    if (!studentInfo) {
      return jsonResponse({ error: 'Không tìm thấy tài khoản học sinh.' }, 404, request);
    }
    return jsonResponse(
      { message: `Đã đặt lại mật khẩu cho học sinh ${studentInfo.fullName} (${studentInfo.username}).` },
      200,
      request
    );
  }

  // TEACHER: MULTI-TEACHER ACCOUNT MANAGEMENT
  if (url.pathname === '/api/teacher/teachers' && request.method === 'GET') {
    if (!authUser || authUser.role !== 'teacher') {
      return jsonResponse({ error: 'Chỉ giáo viên mới xem được danh sách giáo viên.' }, 403, request);
    }
    const { db } = await gh.readDb();
    const teachers = (db.users || [])
      .filter((u) => u.role === 'teacher')
      .map((t) => ({
        id: t.id,
        username: t.username,
        fullName: t.fullName,
        className: t.className || 'Tổ Tin học',
        role: 'teacher',
        createdAt: t.createdAt,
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
    const passwordHash = await hashPassword(password);
    const { result: outcome } = await gh.mutateDb((wdb) => {
      if ((wdb.users || []).some((u) => u.username === cleanUser)) {
        return { conflict: true };
      }
      const nextId = (wdb.users || []).reduce((m, u) => Math.max(m, Number(u.id) || 0), 0) + 1;
      const newTeacher = {
        id: nextId,
        username: cleanUser,
        passwordHash,
        fullName: cleanName,
        role: 'teacher',
        grade: null,
        className: cleanDept,
        xp: 0,
        createdAt: new Date().toISOString(),
      };
      wdb.users.push(newTeacher);
      return {
        conflict: false,
        teacher: {
          id: newTeacher.id,
          username: newTeacher.username,
          fullName: newTeacher.fullName,
          className: newTeacher.className,
          role: 'teacher',
          createdAt: newTeacher.createdAt,
        },
      };
    }, `Teacher ${authUser.username} created teacher ${cleanUser}`);

    if (outcome.conflict) {
      return jsonResponse({ error: 'Tên đăng nhập này đã tồn tại.' }, 409, request);
    }
    return jsonResponse(
      {
        message: `Đã tạo tài khoản giáo viên ${outcome.teacher.fullName} (@${outcome.teacher.username}).`,
        teacher: outcome.teacher,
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
    const nextHash = await hashPassword(newPassword);
    const { result: info } = await gh.mutateDb((wdb) => {
      const t = (wdb.users || []).find((u) => u.id === teacherId && u.role === 'teacher');
      if (!t) return null;
      t.passwordHash = nextHash;
      return { fullName: t.fullName, username: t.username };
    }, `Teacher ${authUser.username} reset password for teacher #${teacherId}`);
    if (!info) return jsonResponse({ error: 'Không tìm thấy tài khoản giáo viên.' }, 404, request);
    return jsonResponse(
      { message: `Đã đặt lại mật khẩu cho giáo viên ${info.fullName} (${info.username}).` },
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
    const { result: delOutcome } = await gh.mutateDb((wdb) => {
      const t = (wdb.users || []).find((u) => u.id === teacherId && u.role === 'teacher');
      if (!t) return { error: 'Không tìm thấy tài khoản giáo viên.', status: 404 };
      if (t.username === 'giaovien') return { error: 'Không thể xóa tài khoản giáo viên quản trị gốc (giaovien).', status: 400 };
      wdb.users = wdb.users.filter((u) => u.id !== teacherId);
      return { ok: true, username: t.username };
    }, `Teacher ${authUser.username} deleted teacher #${teacherId}`);
    if (delOutcome.error) return jsonResponse({ error: delOutcome.error }, delOutcome.status, request);
    return jsonResponse({ ok: true, message: `Đã xóa tài khoản giáo viên @${delOutcome.username}.` }, 200, request);
  }

  if (url.pathname === '/api/teacher/export-csv' && request.method === 'GET') {
    if (!authUser || authUser.role !== 'teacher') {
      return jsonResponse({ error: 'Chỉ giáo viên mới được xuất bảng điểm.' }, 403, request);
    }
    const { db } = await gh.readDb();
    const students = buildRoster(db);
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
    return new Response(new TextEncoder().encode(csvWithBom), {
      headers: {
        ...corsHeaders(request),
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="Bang-diem-OfficeEdu-VN.csv"',
      },
    });
  }

  // TEACHER ANALYTICS & TEAM SELECTION
  if (url.pathname === '/api/teacher/analytics' && request.method === 'GET') {
    if (!authUser || authUser.role !== 'teacher') {
      return jsonResponse({ error: 'Chỉ giáo viên mới xem được phân tích tuyển chọn.' }, 403, request);
    }
    const { db } = await gh.readDb();
    const analytics = computeOfficeStudentAnalytics({
      users: db.users || [],
      submissions: db.submissions || [],
      lessonProgress: db.lessonProgress || [],
      exercises: gh.getMergedExercises(db),
      gradeFilter: url.searchParams.get('grade') || '',
      classFilter: url.searchParams.get('className') || '',
    });
    return jsonResponse({ analytics }, 200, request);
  }

  // TEACHER AI: GENERATE EXERCISE WITH GEMINI API KEY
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
        fetchImpl,
      });
      return jsonResponse(result, 200, request);
    } catch (err) {
      return jsonResponse({ error: err.message || 'Lỗi khi gọi Gemini AI soạn bài.' }, 400, request);
    }
  }

  // TEACHER AI: ANALYZE STUDENTS FOR COMPETITION TEAM SELECTION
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
      const { db } = await gh.readDb();
      const analytics = computeOfficeStudentAnalytics({
        users: db.users || [],
        submissions: db.submissions || [],
        lessonProgress: db.lessonProgress || [],
        exercises: gh.getMergedExercises(db),
        gradeFilter: body.grade || '',
        classFilter: body.className || '',
      });
      const result = await analyzeOfficeSelectionWithGemini({
        apiKey: effectiveKey,
        model: body.model || 'gemini-4-hydrogen',
        analytics,
        targetExam: body.targetExam || 'Đội tuyển Tin học trẻ / Chứng chỉ IC3 - MOS - ICDL',
        gradeFilter: body.grade || '',
        fetchImpl,
      });
      return jsonResponse({ ...result, analytics }, 200, request);
    } catch (err) {
      return jsonResponse({ error: err.message || 'Lỗi khi gọi Gemini AI phân tích học sinh.' }, 400, request);
    }
  }

  return jsonResponse({ error: 'API endpoint not found' }, 404, request);
}
