import assert from 'node:assert/strict';
import { computeOfficeStudentAnalytics, buildFallbackTeamAnalysis } from '../../shared/studentAnalytics.js';
import { normalizeAndVerifyOfficeExercise, callGeminiStructured } from '../../shared/geminiAi.js';
import { gradeSubmission } from '../../shared/autoGrader.js';
import worker from '../../worker/index.js';

function testAnalyticsAndRanking() {
  const users = [
    { id: 1, username: 'giaovien', role: 'teacher', fullName: 'Cô Lan' },
    { id: 2, username: 'hs_gioi', role: 'student', fullName: 'Nguyễn Minh Quân', grade: 8, className: '8A1', xp: 520 },
    { id: 3, username: 'hs_tienbo', role: 'student', fullName: 'Trần Bảo Ngọc', grade: 8, className: '8A2', xp: 240 },
    { id: 4, username: 'hs_moi', role: 'student', fullName: 'Lê Văn An', grade: 7, className: '7A1', xp: 40 },
  ];
  const submissions = [
    { id: 1, userId: 2, exerciseId: 'ex-word-1', app: 'word', mode: 'icdl-desktop', score: 9.5, passed: true, createdAt: '2026-10-10T08:00:00Z' },
    { id: 2, userId: 2, exerciseId: 'ex-excel-1', app: 'excel', mode: 'studio', score: 9.0, passed: true, createdAt: '2026-10-11T08:00:00Z' },
    { id: 3, userId: 2, exerciseId: 'ex-ppt-1', app: 'powerpoint', mode: 'studio', score: 10, passed: true, createdAt: '2026-10-12T08:00:00Z' },
    { id: 4, userId: 3, exerciseId: 'ex-word-1', app: 'word', mode: 'studio', score: 5.5, passed: false, createdAt: '2026-10-10T08:00:00Z' },
    { id: 5, userId: 3, exerciseId: 'ex-excel-1', app: 'excel', mode: 'studio', score: 8.5, passed: true, createdAt: '2026-10-12T08:00:00Z' },
    { id: 6, userId: 4, exerciseId: 'ex-word-1', app: 'word', mode: 'studio', score: 6.0, passed: false, createdAt: '2026-10-12T08:00:00Z' },
  ];
  const lessonProgress = [
    { userId: 2, lessonId: 'l1' },
    { userId: 2, lessonId: 'l2' },
    { userId: 2, lessonId: 'l3' },
    { userId: 3, lessonId: 'l1' },
  ];

  const analytics = computeOfficeStudentAnalytics({ users, submissions, lessonProgress });
  assert.equal(analytics.students.length, 3);
  assert.equal(analytics.students[0].username, 'hs_gioi');
  assert.equal(analytics.students[0].tier, 'DoiTuyen');
  assert.ok(analytics.students[0].selectionScore >= 75);

  const improved = analytics.students.find((s) => s.username === 'hs_tienbo');
  assert.equal(improved.trendDelta, 3);
  assert.equal(improved.trendLabel, 'Tiến bộ mạnh');

  const fallback = buildFallbackTeamAnalysis(analytics);
  assert.equal(fallback.officialTeam[0].username, 'hs_gioi');
  assert.ok(fallback.mostImproved.some((m) => m.username === 'hs_tienbo'));
  console.log(`OfficeEdu Analytics test PASSED! Top candidate: ${analytics.students[0].fullName} score=${analytics.students[0].selectionScore}`);
}

function testNormalizationAndAutoGrader10() {
  // 1. Word
  const wordRaw = {
    title: 'Thông báo Đại hội Chi đội 8A',
    description: 'Soạn thông báo theo thể thức NĐ 30/2020.',
    xpReward: 90,
    durationMinutes: 15,
    tasks: ['Chỉnh font Times New Roman 13pt', 'Lề 2/2/3/1.5', 'Căn giữa Quốc hiệu và Tiêu đề'],
    hints: ['Chọn tab Layout để chỉnh lề chuẩn'],
    starterHeader: '',
    starterFooter: '',
    starterMargins: { top: 2.5, bottom: 2.5, left: 2.5, right: 2.5 },
    starterColumns: 1,
    starterParagraphs: [
      { text: 'THÔNG BÁO ĐẠI HỘI CHI ĐỘI', fontFamily: 'Arial', fontSize: 12, bold: false, align: 'left', lineSpacing: 1 },
      { text: 'Kính mời các bạn đội viên tham dự đầy đủ.', fontFamily: 'Arial', fontSize: 12, bold: false, align: 'left', lineSpacing: 1 },
    ],
    solutionHeader: 'Liên đội THCS Chu Văn An',
    solutionFooter: 'Trang 1',
    solutionMargins: { top: 2, bottom: 2, left: 3, right: 1.5 },
    solutionColumns: 1,
    solutionPageNumber: true,
    solutionParagraphs: [
      { text: 'THÔNG BÁO ĐẠI HỘI CHI ĐỘI', fontFamily: 'Times New Roman', fontSize: 14, bold: true, align: 'center', lineSpacing: 1.3 },
      { text: 'Kính mời các bạn đội viên tham dự đầy đủ.', fontFamily: 'Times New Roman', fontSize: 13, bold: false, align: 'justify', lineSpacing: 1.3 },
    ],
    solutionTableRows: [],
    rubric: {
      requiredFont: 'Times New Roman',
      requiredFontSizeMin: 13,
      requiredFontSizeMax: 14,
      requireMarginsCheck: true,
      requireBoldHeading: true,
      requireLineSpacing: 1.3,
      requiredColumns: 1,
      requireHeaderContains: 'Liên đội',
      requireFooterOrPageNum: true,
      requiredKeywords: ['THÔNG BÁO ĐẠI HỘI CHI ĐỘI', 'đội viên'],
      paragraphAlignments: [{ matchText: 'THÔNG BÁO', align: 'center' }],
      requireTableMinRows: 0,
      requireTableMinCols: 0,
      requireTableMinFilledCells: 0,
    },
  };
  const wRes = normalizeAndVerifyOfficeExercise(wordRaw, { app: 'word', grade: 8, level: 'kha' });
  assert.equal(wRes.verification.solutionScore, 10, `Word AI solution should score 10/10, got ${wRes.verification.solutionScore}`);
  assert.ok(wRes.verification.starterScore < 10);

  // 2. Excel with SUM, IF, COUNTIF ($) + Perturbation
  const excelRaw = {
    title: 'Thống kê điểm thi Tin học trẻ',
    description: 'Tính tổng, xếp loại Đạt và đếm số thí sinh đạt.',
    xpReward: 110,
    durationMinutes: 20,
    sheetName: 'TinHocTre',
    tasks: ['D3:D5 dùng =B3+C3', 'E3:E5 dùng IF>=15', 'E6 dùng COUNTIF($E$3:$E$5,"Đạt")'],
    hints: ['Khóa vùng bằng dấu $'],
    cells: [
      { ref: 'A1', starterValue: 'BẢNG ĐIỂM TIN HỌC TRẺ', solutionValue: '', solutionFormula: '', bold: true, bg: '', border: false, solutionFormat: '' },
      { ref: 'A2', starterValue: 'Thí sinh', solutionValue: '', solutionFormula: '', bold: true, bg: '#EAF6EF', border: true, solutionFormat: '' },
      { ref: 'B2', starterValue: 'Lý thuyết', solutionValue: '', solutionFormula: '', bold: true, bg: '#EAF6EF', border: true, solutionFormat: '' },
      { ref: 'C2', starterValue: 'Thực hành', solutionValue: '', solutionFormula: '', bold: true, bg: '#EAF6EF', border: true, solutionFormat: '' },
      { ref: 'D2', starterValue: 'Tổng', solutionValue: '', solutionFormula: '', bold: true, bg: '#EAF6EF', border: true, solutionFormat: '' },
      { ref: 'E2', starterValue: 'Kết quả', solutionValue: '', solutionFormula: '', bold: true, bg: '#EAF6EF', border: true, solutionFormat: '' },
      { ref: 'A3', starterValue: 'An', solutionValue: '', solutionFormula: '', bold: false, bg: '', border: true, solutionFormat: '' },
      { ref: 'B3', starterValue: '8', solutionValue: '', solutionFormula: '', bold: false, bg: '', border: true, solutionFormat: '' },
      { ref: 'C3', starterValue: '9', solutionValue: '', solutionFormula: '', bold: false, bg: '', border: true, solutionFormat: '' },
      { ref: 'D3', starterValue: '', solutionValue: '', solutionFormula: '=SUM(B3:C3)', bold: false, bg: '', border: true, solutionFormat: 'number' },
      { ref: 'E3', starterValue: '', solutionValue: '', solutionFormula: '=IF(D3>=15,"Đạt","Chưa đạt")', bold: false, bg: '', border: true, solutionFormat: '' },
      { ref: 'A4', starterValue: 'Bình', solutionValue: '', solutionFormula: '', bold: false, bg: '', border: true, solutionFormat: '' },
      { ref: 'B4', starterValue: '6', solutionValue: '', solutionFormula: '', bold: false, bg: '', border: true, solutionFormat: '' },
      { ref: 'C4', starterValue: '7', solutionValue: '', solutionFormula: '', bold: false, bg: '', border: true, solutionFormat: '' },
      { ref: 'D4', starterValue: '', solutionValue: '', solutionFormula: '=SUM(B4:C4)', bold: false, bg: '', border: true, solutionFormat: 'number' },
      { ref: 'E4', starterValue: '', solutionValue: '', solutionFormula: '=IF(D4>=15,"Đạt","Chưa đạt")', bold: false, bg: '', border: true, solutionFormat: '' },
      { ref: 'E6', starterValue: '', solutionValue: '', solutionFormula: '=COUNTIF($E$3:$E$4,"Đạt")', bold: true, bg: '', border: true, solutionFormat: 'number' },
    ],
    formulaChecks: [
      { cell: 'D3', requiredFn: 'SUM', requireAbsolute: false },
      { cell: 'E3', requiredFn: 'IF', requireAbsolute: false },
      { cell: 'D4', requiredFn: 'SUM', requireAbsolute: false },
      { cell: 'E4', requiredFn: 'IF', requireAbsolute: false },
      { cell: 'E6', requiredFn: 'COUNTIF', requireAbsolute: true },
    ],
    formatChecks: [{ cell: 'D3', format: 'number' }],
    perturbationInputs: [{ cell: 'B4', newNumericValue: 10 }],
    chartSpec: { includeChart: true, type: 'bar', title: 'Tổng điểm thí sinh', labelRange: 'A3:A4', dataRange: 'D3:D4' },
  };
  const eRes = normalizeAndVerifyOfficeExercise(excelRaw, { app: 'excel', grade: 8, level: 'nang-cao' });
  assert.equal(eRes.verification.solutionScore, 10, `Excel AI solution should score 10/10, got ${eRes.verification.solutionScore}`);
  assert.equal(eRes.exercise.rubric.perturbation.expected.E6, 2);

  // 3. PowerPoint
  const pptRaw = {
    title: 'An toàn thông tin số',
    description: 'Thiết kế 3 slide tuyên truyền.',
    xpReward: 95,
    durationMinutes: 15,
    tasks: ['3 slide', 'Theme ocean', 'Transition & Animation & Shape'],
    hints: ['Chọn tab Design để đổi Theme'],
    solutionTheme: 'ocean',
    starterSlides: [
      { layout: 'title', transition: 'none', elements: [{ type: 'text', shapeType: 'roundRect', text: 'AN TOÀN SỐ', x: 80, y: 180, w: 800, h: 80, fontSize: 36, bold: true, align: 'center', animation: 'none', bg: '', color: '' }] },
    ],
    solutionSlides: [
      { layout: 'title', transition: 'fade', elements: [{ type: 'text', shapeType: 'roundRect', text: 'AN TOÀN SỐ', x: 80, y: 160, w: 800, h: 80, fontSize: 36, bold: true, align: 'center', animation: 'zoom', bg: '', color: '' }] },
      { layout: 'title-content', transition: 'slide', elements: [{ type: 'shape', shapeType: 'roundRect', text: 'Bảo mật 2 lớp', x: 100, y: 120, w: 400, h: 80, fontSize: 22, bold: true, align: 'center', animation: 'fadeIn', bg: '#185ABD', color: '#FFFFFF' }] },
      { layout: 'title-content', transition: 'fade', elements: [{ type: 'text', shapeType: 'roundRect', text: 'Cảm ơn đã lắng nghe', x: 100, y: 200, w: 760, h: 70, fontSize: 26, bold: true, align: 'center', animation: 'none', bg: '', color: '' }] },
    ],
    rubric: {
      minSlides: 3,
      requireNonDefaultTheme: true,
      requireTransitions: true,
      minTransitions: 2,
      requireAnimations: true,
      minAnimations: 2,
      minShapes: 1,
      checkNoOverflow: true,
      requiredSlideTexts: ['AN TOÀN SỐ', 'Bảo mật 2 lớp'],
    },
  };
  const pRes = normalizeAndVerifyOfficeExercise(pptRaw, { app: 'powerpoint', grade: 7, level: 'kha' });
  assert.equal(pRes.verification.solutionScore, 10, `PowerPoint AI solution should score 10/10, got ${pRes.verification.solutionScore}`);

  console.log('Word / Excel / PowerPoint Gemini Normalization & 10/10 Grader Verification PASSED!');
}

async function testWorkerEndpointsWithMockedGemini() {
  const ghFiles = new Map();
  let sha = 1;
  const origFetch = globalThis.fetch;

  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.startsWith('https://api.github.com/repos/votamlong/officeedu-db/contents/')) {
      const m = (opts.method || 'GET').toUpperCase();
      const k = u.split('?')[0];
      if (m === 'GET') {
        const entry = ghFiles.get(k);
        if (!entry) return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
        return new Response(JSON.stringify(entry), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (m === 'PUT') {
        const b = JSON.parse(opts.body);
        const s = `sha-${sha++}`;
        ghFiles.set(k, { content: b.content, sha: s });
        return new Response(JSON.stringify({ content: { sha: s } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
    }
    if (u === 'https://generativelanguage.googleapis.com/v1beta/interactions') {
      const body = JSON.parse(opts.body || '{}');
      const isAnalyze = String(body.input || '').includes('DANH SÁCH HỌC SINH');
      const jsonOut = isAnalyze
        ? {
            summaryOverview: 'Đội tuyển có 1 ứng viên nổi bật và 1 học sinh tiến bộ nhanh.',
            officialTeam: [{ username: 'hocsinh', fullName: 'Nguyễn Minh Quân', reason: 'Đạt điểm cao Word & Excel', strengths: 'Word, Excel', focusAreas: 'PowerPoint nâng cao' }],
            reserveTeam: [{ username: 'hocsinh8', fullName: 'Lê Hoàng Nam', reason: 'XP 290', potential: 'Cần thêm bài thực hành' }],
            mostImproved: [],
            needSupport: [],
            recommendedExercisesToAssign: [{ app: 'powerpoint', level: 'nang-cao', topic: 'Thiết kế slide chuyên sâu', why: 'Hoàn thiện kỹ năng thuyết trình' }],
          }
        : {
            title: 'Đề Excel AI Thử Nghiệm',
            description: 'Tính tổng bằng SUM.',
            xpReward: 90,
            durationMinutes: 15,
            sheetName: 'TestAi',
            tasks: ['Tính =SUM(A3:B3) ở ô C3'],
            hints: ['Dùng hàm SUM'],
            cells: [
              { ref: 'A2', starterValue: 'Số 1', solutionValue: '', solutionFormula: '', bold: true, bg: '#EAF6EF', border: true, solutionFormat: '' },
              { ref: 'B2', starterValue: 'Số 2', solutionValue: '', solutionFormula: '', bold: true, bg: '#EAF6EF', border: true, solutionFormat: '' },
              { ref: 'C2', starterValue: 'Tổng', solutionValue: '', solutionFormula: '', bold: true, bg: '#EAF6EF', border: true, solutionFormat: '' },
              { ref: 'A3', starterValue: '12', solutionValue: '', solutionFormula: '', bold: false, bg: '', border: true, solutionFormat: '' },
              { ref: 'B3', starterValue: '18', solutionValue: '', solutionFormula: '', bold: false, bg: '', border: true, solutionFormat: '' },
              { ref: 'C3', starterValue: '', solutionValue: '', solutionFormula: '=SUM(A3:B3)', bold: false, bg: '', border: true, solutionFormat: 'number' },
            ],
            formulaChecks: [{ cell: 'C3', requiredFn: 'SUM', requireAbsolute: false }],
            formatChecks: [],
            perturbationInputs: [{ cell: 'A3', newNumericValue: 20 }],
            chartSpec: { includeChart: false, type: 'bar', title: '', labelRange: '', dataRange: '' },
          };
      return new Response(JSON.stringify({ output_text: JSON.stringify(jsonOut) }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return origFetch(url, opts);
  };

  try {
    const env = { GITHUB_TOKEN: 'ghp_test', GITHUB_DB_REPO: 'votamlong/officeedu-db', GEMINI_API_KEY: 'AIza-server-key' };
    const h = await (await worker.fetch(new Request('https://officeedu-vn.votamlong.workers.dev/api/health'), env)).json();
    assert.equal(h.hasServerGeminiKey, true);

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

    const anRes = await (
      await worker.fetch(
        new Request('https://officeedu-vn.votamlong.workers.dev/api/teacher/analytics', {
          headers: { Authorization: `Bearer ${tea.token}` },
        }),
        env
      )
    ).json();
    assert.ok(anRes.analytics.students.length >= 4);

    const genRes = await (
      await worker.fetch(
        new Request('https://officeedu-vn.votamlong.workers.dev/api/teacher/ai/generate-problem', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tea.token}` },
          body: JSON.stringify({ app: 'excel', grade: 8, level: 'nang-cao' }),
        }),
        env
      )
    ).json();
    assert.equal(genRes.verification.solutionScore, 10);

    const aiSel = await (
      await worker.fetch(
        new Request('https://officeedu-vn.votamlong.workers.dev/api/teacher/ai/analyze-students', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tea.token}` },
          body: JSON.stringify({ targetExam: 'IC3 / MOS / ICDL' }),
        }),
        env
      )
    ).json();
    assert.equal(aiSel.analysis.source, 'gemini-ai');
    assert.equal(aiSel.analysis.officialTeam[0].username, 'hocsinh');
    console.log('Worker GitHub DB + Gemini AI endpoints test PASSED!');
  } finally {
    globalThis.fetch = origFetch;
  }
}

async function testGeminiCorsHeadersAndLocationErrors() {
  let seenHeaders = null;
  const mockOkFetch = async (_url, opts = {}) => {
    seenHeaders = opts.headers || {};
    return new Response(JSON.stringify({ output_text: '{"ok":true}' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const okRes = await callGeminiStructured({
    apiKey: 'AIzaTestKey',
    model: 'gemini-4-hydrogen',
    input: 'hi',
    schema: { type: 'object', properties: { ok: { type: 'boolean' } } },
    fetchImpl: mockOkFetch,
  });
  assert.equal(okRes.data.ok, true);
  assert.equal('Api-Revision' in seenHeaders, false, 'Must NOT send Api-Revision so browser CORS preflight succeeds');

  const mockLocationErrFetch = async () =>
    new Response(JSON.stringify([{ error: { message: 'User location is not supported for the API use.' } }]), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  await assert.rejects(
    () =>
      callGeminiStructured({
        apiKey: 'AIzaTestKey',
        model: 'gemini-4-hydrogen',
        input: 'hi',
        schema: { type: 'object' },
        fetchImpl: mockLocationErrFetch,
      }),
    /trình duyệt tại Việt Nam|Hồng Kông|User location is not supported/
  );
  console.log('Gemini CORS Header & Location Error handling test PASSED!');
}

testAnalyticsAndRanking();
testNormalizationAndAutoGrader10();
await testGeminiCorsHeadersAndLocationErrors();
await testWorkerEndpointsWithMockedGemini();
