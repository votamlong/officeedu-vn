import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Use isolated temp SQLite DB for clean test run
const tmpDb = path.join(os.tmpdir(), `officeedu-test-${Date.now()}.db`);
process.env.OFFICEEDU_DB_PATH = tmpDb;

const { EXERCISES } = await import('../../shared/exercisesData.js');
const { LESSONS } = await import('../../shared/lessonsData.js');
const { DRIVE_FOLDERS } = await import('../../shared/constants.js');
const { gradeSubmission } = await import('../../shared/autoGrader.js');
const {
  exportWordDocxBuffer,
  exportExcelXlsxBuffer,
  exportPowerPointPptxBuffer,
  parseWordDocx,
  parseExcelXlsx,
  parsePowerPointPptx,
} = await import('../../shared/officeParsers.js');
const { startServer } = await import('../src/index.js');

async function run() {
  console.log('=== 1. KIỂM THỬ CURRICULUM & AUTO-GRADER STUDIO (15/15 BÀI = 10/10) ===');
  assert.equal(DRIVE_FOLDERS.length, 8, 'Phải đủ 8 thư mục học liệu');
  assert.ok(LESSONS.length >= 24, 'Phải có tối thiểu 24 bài lý thuyết (bao gồm PPCT K6-K8)');
  assert.ok(EXERCISES.length >= 15, 'Phải có tối thiểu 15 bài tập thực hành (bao gồm PPCT K6-K8)');

  for (const ex of EXERCISES) {
    const report = gradeSubmission(ex.app, ex.solutionState, ex.rubric);
    console.log(`  [Studio] ${ex.id} (${ex.app}): ${report.totalScore}/10 (L1=${report.layer1Score}, L2=${report.layer2Score})`);
    if (report.totalScore !== 10) {
      console.error('Failed criteria:', report.criteria.filter((c) => !c.passed));
    }
    assert.equal(report.totalScore, 10, `Bài ${ex.id} solutionState phải đạt 10/10`);
    assert.equal(report.passed, true);

    // Also verify starterState does NOT get 10/10
    const starterReport = gradeSubmission(ex.app, ex.starterState, ex.rubric);
    assert.ok(starterReport.totalScore < 10, `Starter state ${ex.id} không được tự đạt 10/10`);
  }

  console.log('\n=== 2. KIỂM THỬ EXCEL ANTI-HARDCODING (PERTURBATION TEST) ===');
  const exExcel1 = EXERCISES.find((e) => e.id === 'ex-excel-1');
  const hardcodedState = JSON.parse(JSON.stringify(exExcel1.solutionState));
  hardcodedState.cells.F3 = { value: 24.5, formula: '', border: true };
  const hcReport = gradeSubmission('excel', hardcodedState, exExcel1.rubric);
  assert.ok(hcReport.totalScore < 10, 'Gõ cứng kết quả F3=24.5 phải bị trừ điểm');
  console.log(`  [Hardcode Check] F3=24.5 (không công thức) -> bị trừ còn ${hcReport.totalScore}/10 (Đạt chuẩn!)`);

  console.log('\n=== 3. KIỂM THỬ ROUND-TRIP FILE THẬT (.DOCX / .XLSX / .PPTX = 10/10) ===');
  for (const ex of EXERCISES) {
    let parsed;
    if (ex.app === 'word') {
      const buf = await exportWordDocxBuffer(ex.solutionState);
      parsed = await parseWordDocx(buf);
    } else if (ex.app === 'excel') {
      const buf = exportExcelXlsxBuffer(ex.solutionState);
      parsed = await parseExcelXlsx(buf);
    } else {
      const buf = await exportPowerPointPptxBuffer(ex.solutionState);
      parsed = await parsePowerPointPptx(buf);
    }
    const report = gradeSubmission(ex.app, parsed, ex.rubric);
    console.log(`  [File Roundtrip] ${ex.id} (${ex.app}): ${report.totalScore}/10`);
    if (report.totalScore !== 10) {
      console.error('Failed roundtrip criteria:', report.criteria.filter((c) => !c.passed));
    }
    assert.equal(report.totalScore, 10, `File export/import ${ex.id} phải đạt 10/10`);
  }

  console.log('\n=== 4. KIỂM THỬ API BACKEND EXPRESS + SQLITE + UPLOAD ===');
  const server = await startServer(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    // Login student
    const stuLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'hocsinh', password: '123456' }),
    }).then((r) => r.json());
    assert.ok(stuLogin.token, 'Student login phải trả về JWT token');

    // Login teacher
    const teaLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'giaovien', password: '123456' }),
    }).then((r) => r.json());
    assert.ok(teaLogin.token, 'Teacher login phải trả về JWT token');

    // Materials scan
    const matRes = await fetch(`${baseUrl}/api/materials`).then((r) => r.json());
    assert.equal(matRes.folders.length, 8);
    const totalFiles = matRes.folders.reduce((a, f) => a + f.files.length, 0);
    assert.ok(totalFiles >= 8, `Phải quét được >= 8 file mẫu trong materials/, thấy ${totalFiles}`);
    console.log(`  [Materials] Quét được ${totalFiles} tệp mẫu trong 8 thư mục.`);

    // Upload real .xlsx to auto-grader endpoint
    const ex2 = EXERCISES.find((e) => e.id === 'ex-excel-2');
    const xlsxBuf = exportExcelXlsxBuffer(ex2.solutionState);
    const fd = new FormData();
    fd.append('file', new Blob([xlsxBuf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'solution.xlsx');
    const uploadRes = await fetch(`${baseUrl}/api/grade/ex-excel-2/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${stuLogin.token}` },
      body: fd,
    }).then((r) => r.json());
    assert.equal(uploadRes.report.totalScore, 10, 'Upload .xlsx phải chấm đạt 10/10');
    console.log(`  [Upload Grader] ex-excel-2 upload đạt ${uploadRes.report.totalScore}/10`);

    // Teacher CSV export UTF-8 BOM
    const csvResp = await fetch(`${baseUrl}/api/teacher/export-csv`, {
      headers: { Authorization: `Bearer ${teaLogin.token}` },
    });
    const csvBuf = Buffer.from(await csvResp.arrayBuffer());
    assert.equal(csvBuf[0], 0xef);
    assert.equal(csvBuf[1], 0xbb);
    assert.equal(csvBuf[2], 0xbf);
    console.log('  [CSV Export] Có chuẩn UTF-8 BOM (EF BB BF) mở tiếng Việt chuẩn trên Excel.');

    // Change password (student + teacher) & Teacher reset student password
    const stuChg = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${stuLogin.token}` },
      body: JSON.stringify({ currentPassword: '123456', newPassword: 'hsLocal2026' }),
    });
    assert.equal(stuChg.status, 200);
    const stuLoginNew = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'hocsinh', password: 'hsLocal2026' }),
    });
    assert.equal(stuLoginNew.status, 200);

    const teaChg = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${teaLogin.token}` },
      body: JSON.stringify({ currentPassword: '123456', newPassword: 'gvLocal2026' }),
    });
    assert.equal(teaChg.status, 200);

    const rosterData = await fetch(`${baseUrl}/api/teacher/students`, {
      headers: { Authorization: `Bearer ${teaLogin.token}` },
    }).then((r) => r.json());
    const hsRow = rosterData.students.find((s) => s.username === 'hocsinh');
    assert.ok(hsRow);
    const resetStuRes = await fetch(`${baseUrl}/api/teacher/students/${hsRow.id}/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${teaLogin.token}` },
      body: JSON.stringify({ newPassword: 'hsReset2026' }),
    });
    assert.equal(resetStuRes.status, 200);
    const stuAfterReset = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'hocsinh', password: 'hsReset2026' }),
    });
    assert.equal(stuAfterReset.status, 200);
    console.log('  [Password Flow] Đổi mật khẩu (HS + GV) & GV đặt lại mật khẩu HS hoạt động chính xác.');

    // Multi-teacher create, list, login, reset-password, delete
    const createTea = await fetch(`${baseUrl}/api/teacher/teachers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${teaLogin.token}` },
      body: JSON.stringify({
        username: 'gv_huong',
        password: 'gvHuong2026',
        fullName: 'Cô Lê Thu Hương',
        department: 'Tổ Tin học',
      }),
    });
    assert.equal(createTea.status, 201);
    const createdTeaData = await createTea.json();
    const teaLogin2 = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'gv_huong', password: 'gvHuong2026' }),
    });
    assert.equal(teaLogin2.status, 200);
    const delTea = await fetch(`${baseUrl}/api/teacher/teachers/${createdTeaData.teacher.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${teaLogin.token}` },
    });
    assert.equal(delTea.status, 200);
    console.log('  [Multi-Teacher] Tạo, đăng nhập và xóa tài khoản giáo viên hoạt động chuẩn.');

    // Desktop Agent detection & collect/grade test (without spawning GUI window)
    const agentStatus = await fetch(`${baseUrl}/api/desktop-agent/status`).then((r) => r.json());
    assert.equal(agentStatus.available, true);
    console.log(`  [Desktop Agent] Phát hiện Office trên máy: Word=${Boolean(agentStatus.apps.word)}, Excel=${Boolean(agentStatus.apps.excel)}, PPT=${Boolean(agentStatus.apps.powerpoint)}`);

    const { getExamFilePath } = await import('../src/desktopAgent.js');
    const exWord1 = EXERCISES.find((e) => e.id === 'ex-word-1');
    const { filePath: desktopDocxPath } = getExamFilePath(exWord1, 'hocsinh');
    const solWordBuf = await exportWordDocxBuffer(exWord1.solutionState);
    fs.writeFileSync(desktopDocxPath, Buffer.from(solWordBuf));

    const pollRes = await fetch(`${baseUrl}/api/desktop-agent/poll/ex-word-1`, {
      headers: { Authorization: `Bearer ${stuLogin.token}` },
    }).then((r) => r.json());
    assert.equal(pollRes.exists, true);

    const collectRes = await fetch(`${baseUrl}/api/desktop-agent/collect/ex-word-1`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${stuLogin.token}`,
      },
      body: JSON.stringify({}),
    }).then((r) => r.json());
    assert.equal(collectRes.report.totalScore, 10, 'Thu bài từ Desktop Office phải chấm đạt 10/10');
    console.log(`  [Desktop Collect] Thu bài ex-word-1 từ máy tính & tự chấm đạt ${collectRes.report.totalScore}/10`);
    try { fs.unlinkSync(desktopDocxPath); } catch {}
  } finally {
    server.close();
    try { fs.unlinkSync(tmpDb); } catch {}
  }

  console.log('\nTAT CA KIEM THU DAT 100%!');
}

run().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
