import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { getDb, MATERIALS_DIR, PROJECT_ROOT } from './db.js';
import { ensureDriveFolders, scanMaterials } from './materialsScanner.js';
import { EXERCISES } from '../../shared/exercisesData.js';
import {
  exportWordDocxBuffer,
  exportExcelXlsxBuffer,
  exportPowerPointPptxBuffer,
} from '../../shared/officeParsers.js';

function createSimplePdfBuffer(title, lines) {
  const escapePdf = (s) =>
    String(s)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)');

  let content = 'BT\n/F1 18 Tf\n50 780 Td\n';
  content += `(${escapePdf(title)}) Tj\n`;
  content += '/F1 11 Tf\n0 -28 Td\n';
  for (const line of lines) {
    content += `(${escapePdf(line)}) Tj\n0 -18 Td\n`;
  }
  content += 'ET\n';

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    `5 0 obj\n<< /Length ${Buffer.byteLength(content, 'utf8')} >>\nstream\n${content}endstream\nendobj\n`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

export async function generateSampleMaterialFiles() {
  ensureDriveFolders();

  const pdfTargets = [
    {
      folder: '01-LAM-QUEN-VAN-PHONG',
      name: 'Cam-nang-phim-tat-Word-Excel-PPT.pdf',
      title: 'OfficeEdu VN - Cam nang Phim tat Van phong (Lop 6-9)',
      lines: [
        '1. Phim tat chung: Ctrl+S (Luu), Ctrl+C (Sao chep), Ctrl+V (Dan), Ctrl+Z (Hoan tac).',
        '2. Microsoft Word: Ctrl+B (Dam), Ctrl+I (Nghieng), Ctrl+E (Can giua), Ctrl+J (Can deu).',
        '3. Microsoft Word (ND 30/2020): Font Times New Roman, co 13-14pt, le 2/2/3/1.5 cm.',
        '4. Microsoft Excel: =SUM(), =AVERAGE(), =MIN(), =MAX(), =IF(), =COUNTIF(), =VLOOKUP().',
        '5. Excel dia chi tuyet doi: Nhan F4 de them dau $ (vi du $E$3:$E$6).',
        '6. PowerPoint: Ctrl+M (Them slide), F5 (Trinh chieu tu dau), Ctrl+K (Chen Hyperlink).',
      ],
    },
    {
      folder: '08-TAI-LIEU-PDF-VA-FILE-MAU',
      name: 'Huong-dan-on-thi-IC3-MOS-ICDL-THCS.pdf',
      title: 'De cuong On thi Tin hoc Quoc te IC3 / MOS / ICDL',
      lines: [
        'Phan A - Ky nang Microsoft Word:',
        '  - Thiet lap kho giay A4, le trang va chia cot van ban.',
        '  - Tao bang bieu, Header/Footer, danh so trang tu dong va Muc luc.',
        'Phan B - Ky nang Microsoft Excel:',
        '  - Viet cong thuc dong bang dia chi o, tuyet doi khong nhap cung so ket qua.',
        '  - Ham thong ke co dieu kien IF, COUNTIF, SUMIF, VLOOKUP va ve bieu do.',
        'Phan C - Ky nang Microsoft PowerPoint:',
        '  - Ap dung Theme dong bo, quy tac 6x6, Transition va Animation.',
        '  - Tao nut tuong tac bang Hyperlink chuyen Slide dung/sai.',
        'Chuan dat diem: >= 75% (7.5/10 diem) theo mo hinh tu cham Skillsbox / ICDL.',
      ],
    },
  ];

  for (const p of pdfTargets) {
    const dest = path.join(MATERIALS_DIR, p.folder, p.name);
    if (!fs.existsSync(dest)) {
      fs.writeFileSync(dest, createSimplePdfBuffer(p.title, p.lines));
    }
  }

  // Generate sample starter & reference .docx, .xlsx, .pptx files
  const wordEx1 = EXERCISES.find((e) => e.id === 'ex-word-1');
  const wordEx2 = EXERCISES.find((e) => e.id === 'ex-word-2');
  const excelEx1 = EXERCISES.find((e) => e.id === 'ex-excel-1');
  const excelEx3 = EXERCISES.find((e) => e.id === 'ex-excel-3');
  const pptEx1 = EXERCISES.find((e) => e.id === 'ex-ppt-1');
  const pptEx2 = EXERCISES.find((e) => e.id === 'ex-ppt-2');

  const officeSamples = [
    {
      folder: '02-WORD-CO-BAN-VA-NANG-CAO',
      name: 'De-mau-Don-xin-phep-ND30.docx',
      build: () => exportWordDocxBuffer(wordEx1.starterState),
    },
    {
      folder: '08-TAI-LIEU-PDF-VA-FILE-MAU',
      name: 'Bai-giai-mau-Thoi-khoa-bieu.docx',
      build: () => exportWordDocxBuffer(wordEx2.solutionState),
    },
    {
      folder: '03-EXCEL-CONG-THUC-HAM',
      name: 'De-mau-Bang-diem-hoc-sinh.xlsx',
      build: () => Promise.resolve(exportExcelXlsxBuffer(excelEx1.starterState)),
    },
    {
      folder: '04-EXCEL-BIEU-DO-DU-LIEU',
      name: 'Bai-giai-mau-Phan-tich-ban-hang.xlsx',
      build: () => Promise.resolve(exportExcelXlsxBuffer(excelEx3.solutionState)),
    },
    {
      folder: '05-POWERPOINT-THIET-KE-SLIDE',
      name: 'De-mau-Gioi-thieu-ban-than.pptx',
      build: () => exportPowerPointPptxBuffer(pptEx1.starterState),
    },
    {
      folder: '06-POWERPOINT-HIEU-UNG-TRINH-CHIEU',
      name: 'Bai-giai-mau-An-toan-Internet.pptx',
      build: () => exportPowerPointPptxBuffer(pptEx2.solutionState),
    },
  ];

  for (const s of officeSamples) {
    const dest = path.join(MATERIALS_DIR, s.folder, s.name);
    if (!fs.existsSync(dest)) {
      const buf = await s.build();
      fs.writeFileSync(dest, Buffer.from(buf));
    }
  }

  // JSON & HTML sample materials
  const jsonDest = path.join(MATERIALS_DIR, '01-LAM-QUEN-VAN-PHONG', 'danh-muc-phim-tat.json');
  if (!fs.existsSync(jsonDest)) {
    fs.writeFileSync(
      jsonDest,
      JSON.stringify(
        {
          title: 'Bảng tra cứu nhanh phím tắt Office THCS',
          word: { 'Ctrl+S': 'Lưu file', 'Ctrl+E': 'Căn giữa', 'Ctrl+J': 'Căn đều hai bên' },
          excel: { F2: 'Sửa ô', F4: 'Khóa địa chỉ tuyệt đối $', 'Alt+=': 'AutoSum' },
          powerpoint: { 'Ctrl+M': 'Thêm slide', F5: 'Trình chiếu', 'Ctrl+K': 'Hyperlink' },
        },
        null,
        2
      ),
      'utf8'
    );
  }

  const htmlDest = path.join(MATERIALS_DIR, '07-DU-AN-THUC-HANH', 'Huong-dan-Du-an-THCS.html');
  if (!fs.existsSync(htmlDest)) {
    fs.writeFileSync(
      htmlDest,
      `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>Hướng dẫn Dự án Thực hành OfficeEdu VN</title></head><body style="font-family:sans-serif;padding:24px;line-height:1.6;"><h1>Hướng dẫn Dự án Thực hành Tin học THCS</h1><p>Học sinh thực hiện trực tiếp trên 3 Studio tương tác hoặc tải file đề mẫu <code>.docx</code>, <code>.xlsx</code>, <code>.pptx</code> về máy để làm trên Microsoft Office rồi nộp lại cho hệ thống tự động chấm.</p></body></html>`,
      'utf8'
    );
  }

  // Also mirror scanned manifest to client/public for static GitHub Pages / Cloudflare builds
  const scanned = scanMaterials();
  const publicDir = path.join(PROJECT_ROOT, 'client', 'public');
  if (fs.existsSync(path.join(PROJECT_ROOT, 'client'))) {
    fs.mkdirSync(publicDir, { recursive: true });
    fs.writeFileSync(path.join(publicDir, 'materials-manifest.json'), JSON.stringify(scanned, null, 2), 'utf8');
  }
}

export async function seedDatabase() {
  const db = getDb();

  // Seed demo accounts
  const passHash = bcrypt.hashSync('123456', 10);
  const usersToSeed = [
    { username: 'giaovien', fullName: 'Cô Nguyễn Thị Lan', role: 'teacher', grade: null, className: 'Tổ Tin học', xp: 0 },
    { username: 'hocsinh', fullName: 'Nguyễn Minh Quân', role: 'student', grade: 7, className: '7A1', xp: 185 },
    { username: 'hocsinh6', fullName: 'Trần Bảo Ngọc', role: 'student', grade: 6, className: '6A2', xp: 95 },
    { username: 'hocsinh8', fullName: 'Lê Hoàng Nam', role: 'student', grade: 8, className: '8A1', xp: 290 },
    { username: 'hocsinh9', fullName: 'Phạm Thu Hà', role: 'student', grade: 9, className: '9A3', xp: 450 },
  ];

  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (username, password_hash, full_name, role, grade, class_name, xp)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  for (const u of usersToSeed) {
    insertUser.run(u.username, passHash, u.fullName, u.role, u.grade, u.className, u.xp);
  }

  // Seed exercises
  const insertExercise = db.prepare(`
    INSERT OR IGNORE INTO exercises (
      id, app, grade, level, folder_id, title, description, xp_reward, duration_minutes,
      tasks_json, hints_json, starter_json, solution_json, rubric_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const ex of EXERCISES) {
    insertExercise.run(
      ex.id,
      ex.app,
      ex.grade,
      ex.level,
      ex.folderId,
      ex.title,
      ex.description,
      ex.xpReward,
      ex.durationMinutes,
      JSON.stringify(ex.tasks),
      JSON.stringify(ex.hints),
      JSON.stringify(ex.starterState),
      JSON.stringify(ex.solutionState),
      JSON.stringify(ex.rubric)
    );
  }

  // Seed initial submissions & lesson completions if submissions empty
  const subCount = db.prepare('SELECT COUNT(*) as cnt FROM submissions').get().cnt;
  if (subCount === 0) {
    const hs = db.prepare('SELECT id FROM users WHERE username = ?').get('hocsinh');
    const hs8 = db.prepare('SELECT id FROM users WHERE username = ?').get('hocsinh8');
    const hs9 = db.prepare('SELECT id FROM users WHERE username = ?').get('hocsinh9');

    const insSub = db.prepare(`
      INSERT INTO submissions (user_id, exercise_id, app, mode, score, layer1_score, layer2_score, passed, xp_earned, report_json, file_name)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insLesson = db.prepare(`
      INSERT OR IGNORE INTO lesson_progress (user_id, lesson_id, quiz_score, quiz_total)
      VALUES (?, ?, ?, ?)
    `);
    const insBadge = db.prepare(`
      INSERT OR IGNORE INTO badges (user_id, badge_id) VALUES (?, ?)
    `);

    if (hs) {
      insLesson.run(hs.id, 'word-1-ribbon-soan-thao', 2, 2);
      insLesson.run(hs.id, 'excel-1-lam-quen-o-tinh', 2, 2);
      insSub.run(hs.id, 'ex-word-1', 'word', 'studio', 9.2, 2.7, 6.5, 1, 80, JSON.stringify({ summary: 'Xuất sắc! Bạn đạt 9.2/10 điểm.' }), '');
      insSub.run(hs.id, 'ex-excel-1', 'excel', 'studio', 8.5, 2.5, 6.0, 1, 85, JSON.stringify({ summary: 'Xuất sắc! Bạn đạt 8.5/10 điểm.' }), '');
      insBadge.run(hs.id, 'first-step');
      insBadge.run(hs.id, 'word-craft');
      insBadge.run(hs.id, 'excel-wizard');
    }
    if (hs8) {
      insSub.run(hs8.id, 'ex-word-2', 'word', 'studio', 9.5, 3.0, 6.5, 1, 95, JSON.stringify({ summary: 'Đạt 9.5/10 điểm.' }), '');
      insSub.run(hs8.id, 'ex-excel-2', 'excel', 'upload', 9.0, 3.0, 6.0, 1, 100, JSON.stringify({ summary: 'Đạt 9.0/10 điểm.' }), 'DoanhThu_8A1.xlsx');
      insSub.run(hs8.id, 'ex-ppt-2', 'powerpoint', 'studio', 8.8, 2.8, 6.0, 1, 100, JSON.stringify({ summary: 'Đạt 8.8/10 điểm.' }), '');
      insBadge.run(hs8.id, 'first-step');
    }
    if (hs9) {
      insSub.run(hs9.id, 'ex-word-3', 'word', 'studio', 10.0, 3.0, 7.0, 1, 110, JSON.stringify({ summary: 'Đạt 10/10 điểm tuyệt đối!' }), '');
      insSub.run(hs9.id, 'ex-excel-3', 'excel', 'studio', 10.0, 3.0, 7.0, 1, 115, JSON.stringify({ summary: 'Đạt 10/10 điểm tuyệt đối!' }), '');
      insSub.run(hs9.id, 'ex-ppt-3', 'powerpoint', 'studio', 9.5, 3.0, 6.5, 1, 120, JSON.stringify({ summary: 'Đạt 9.5/10 điểm.' }), '');
      insBadge.run(hs9.id, 'perfect-ten');
    }
  }

  await generateSampleMaterialFiles();
}

// Run directly via `node src/seed.js`
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  seedDatabase()
    .then(() => {
      console.log('Seed OfficeEdu VN database & materials completed!');
    })
    .catch((err) => {
      console.error('Seed error:', err);
      process.exit(1);
    });
}
