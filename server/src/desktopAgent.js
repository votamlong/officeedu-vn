import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SERVER_ROOT } from './db.js';
import {
  exportWordDocxBuffer,
  exportExcelXlsxBuffer,
  exportPowerPointPptxBuffer,
  parseWordDocx,
  parseExcelXlsx,
  parsePowerPointPptx,
} from '../../shared/officeParsers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const EXAM_WORKSPACE_DIR = path.join(SERVER_ROOT, 'exam-workspace');
export const HUD_SCRIPT_PATH = path.join(__dirname, 'examHud.ps1');
fs.mkdirSync(EXAM_WORKSPACE_DIR, { recursive: true });

// In-memory store for latest grading result submitted via Always-on-Top HUD
const latestResults = new Map();

const OFFICE_SEARCH_DIRS = [
  'C:\\Program Files\\Microsoft Office\\root\\Office16',
  'C:\\Program Files\\Microsoft Office\\Office16',
  'C:\\Program Files (x86)\\Microsoft Office\\root\\Office16',
  'C:\\Program Files (x86)\\Microsoft Office\\Office16',
  'C:\\Program Files\\Microsoft Office\\Office15',
  'C:\\Program Files (x86)\\Microsoft Office\\Office15',
];

const EXE_MAP = {
  word: 'WINWORD.EXE',
  excel: 'EXCEL.EXE',
  powerpoint: 'POWERPNT.EXE',
};

function findExe(exeName) {
  for (const dir of OFFICE_SEARCH_DIRS) {
    const candidate = path.join(dir, exeName);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

export function detectInstalledOffice() {
  const isWindows = process.platform === 'win32';
  const word = isWindows ? findExe(EXE_MAP.word) : null;
  const excel = isWindows ? findExe(EXE_MAP.excel) : null;
  const powerpoint = isWindows ? findExe(EXE_MAP.powerpoint) : null;
  const libreOffice =
    isWindows && fs.existsSync('C:\\Program Files\\LibreOffice\\program\\soffice.exe')
      ? 'C:\\Program Files\\LibreOffice\\program\\soffice.exe'
      : null;

  return {
    platform: process.platform,
    isWindows,
    hudSupported: isWindows && fs.existsSync(HUD_SCRIPT_PATH),
    apps: {
      word: word || libreOffice,
      excel: excel || libreOffice,
      powerpoint: powerpoint || libreOffice,
    },
    names: {
      word: word ? 'Microsoft Word (Desktop)' : libreOffice ? 'LibreOffice Writer' : 'Trình mở mặc định Windows',
      excel: excel ? 'Microsoft Excel (Desktop)' : libreOffice ? 'LibreOffice Calc' : 'Trình mở mặc định Windows',
      powerpoint: powerpoint
        ? 'Microsoft PowerPoint (Desktop)'
        : libreOffice
        ? 'LibreOffice Impress'
        : 'Trình mở mặc định Windows',
    },
  };
}

export function getExamFilePath(exercise, userKey = 'guest') {
  const ext = exercise.app === 'word' ? 'docx' : exercise.app === 'excel' ? 'xlsx' : 'pptx';
  const safeUser = String(userKey).replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileName = `${safeUser}-${exercise.id}.${ext}`;
  return {
    ext,
    fileName,
    filePath: path.join(EXAM_WORKSPACE_DIR, fileName),
    hudConfigPath: path.join(EXAM_WORKSPACE_DIR, `${safeUser}-${exercise.id}.hud.json`),
  };
}

export function spawnExamHudBar(exercise, userKey, { fileName, filePath, hudConfigPath, appLabel, initialModifiedMs, token = '', apiBase = 'http://127.0.0.1:3001' }) {
  if (process.platform !== 'win32' || !fs.existsSync(HUD_SCRIPT_PATH)) return false;

  const hudConfig = {
    exerciseId: exercise.id,
    app: exercise.app,
    appLabel,
    title: exercise.title,
    durationSeconds: (exercise.durationMinutes || 20) * 60,
    tasks: exercise.tasks || [],
    hints: exercise.hints || [],
    fileName,
    filePath,
    initialModifiedMs,
    token,
    apiBase,
  };

  fs.writeFileSync(hudConfigPath, JSON.stringify(hudConfig, null, 2), 'utf8');

  const child = spawn(
    'cmd.exe',
    [
      '/c',
      'start',
      '""',
      'powershell.exe',
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-STA',
      '-WindowStyle',
      'Minimized',
      '-File',
      HUD_SCRIPT_PATH,
      '-ConfigPath',
      hudConfigPath,
    ],
    { detached: true, stdio: 'ignore' }
  );
  child.unref();
  return true;
}

export async function launchDesktopOfficeForExercise(
  exercise,
  userKey = 'guest',
  { reset = false, launchHud = true, token = '', apiBase = 'http://127.0.0.1:3001' } = {}
) {
  fs.mkdirSync(EXAM_WORKSPACE_DIR, { recursive: true });
  const { ext, fileName, filePath, hudConfigPath } = getExamFilePath(exercise, userKey);

  if (reset || !fs.existsSync(filePath)) {
    let bytes;
    if (exercise.app === 'word') bytes = await exportWordDocxBuffer(exercise.starterState);
    else if (exercise.app === 'excel') bytes = exportExcelXlsxBuffer(exercise.starterState);
    else bytes = await exportPowerPointPptxBuffer(exercise.starterState);
    fs.writeFileSync(filePath, Buffer.from(bytes));
  }

  const stat = fs.statSync(filePath);
  const detected = detectInstalledOffice();
  const exePath = detected.apps[exercise.app];
  const appLabel = detected.names[exercise.app];

  if (process.platform === 'win32') {
    if (exePath) {
      const child = spawn(exePath, [filePath], { detached: true, stdio: 'ignore', windowsHide: false });
      child.unref();
    } else {
      const child = spawn('cmd.exe', ['/c', 'start', '""', filePath], { detached: true, stdio: 'ignore', windowsHide: false });
      child.unref();
    }
  } else {
    throw new Error('Tính năng mở Microsoft Office trên máy tính chỉ khả dụng khi chạy máy chủ trên Windows.');
  }

  let hudLaunched = false;
  if (launchHud) {
    hudLaunched = spawnExamHudBar(exercise, userKey, {
      fileName,
      filePath,
      hudConfigPath,
      appLabel,
      initialModifiedMs: stat.mtimeMs,
      token,
      apiBase,
    });
  }

  return {
    fileName,
    filePath,
    ext,
    appLabel,
    hudLaunched,
    lastModifiedMs: stat.mtimeMs,
  };
}

export function launchHudOnlyForExercise(
  exercise,
  userKey = 'guest',
  { token = '', apiBase = 'http://127.0.0.1:3001' } = {}
) {
  const { fileName, filePath, hudConfigPath } = getExamFilePath(exercise, userKey);
  if (!fs.existsSync(filePath)) {
    throw new Error('Chưa khởi tạo tệp bài thi. Hãy mở Office trước.');
  }
  const stat = fs.statSync(filePath);
  const detected = detectInstalledOffice();
  const appLabel = detected.names[exercise.app];
  const ok = spawnExamHudBar(exercise, userKey, {
    fileName,
    filePath,
    hudConfigPath,
    appLabel,
    initialModifiedMs: stat.mtimeMs,
    token,
    apiBase,
  });
  return { ok, fileName };
}

export function recordLatestDesktopResult(exerciseId, userKey, payload) {
  latestResults.set(`${userKey}:${exerciseId}`, {
    ...payload,
    updatedAt: Date.now(),
  });
}

export function pollExamFileStatus(exercise, userKey = 'guest') {
  const { fileName, filePath, ext } = getExamFilePath(exercise, userKey);
  const latestResult = latestResults.get(`${userKey}:${exercise.id}`) || null;
  if (!fs.existsSync(filePath)) {
    return { exists: false, fileName, filePath, ext, lastModifiedMs: 0, latestResult };
  }
  const stat = fs.statSync(filePath);
  return {
    exists: true,
    fileName,
    filePath,
    ext,
    sizeBytes: stat.size,
    lastModifiedMs: stat.mtimeMs,
    latestResult,
  };
}

export async function readAndParseExamFile(exercise, userKey = 'guest') {
  const { fileName, filePath } = getExamFilePath(exercise, userKey);
  const snapPath = `${filePath}.snap`;
  if (!fs.existsSync(filePath) && !fs.existsSync(snapPath)) {
    throw new Error('Chưa tìm thấy tệp bài thi trên máy. Hãy bấm "Mở Microsoft Office trên máy tính" trước.');
  }

  let buf;
  try {
    buf = fs.readFileSync(filePath);
  } catch (err) {
    if ((err.code === 'EBUSY' || err.code === 'EACCES') && fs.existsSync(snapPath)) {
      buf = fs.readFileSync(snapPath);
    } else if (err.code === 'EBUSY' || err.code === 'EACCES') {
      throw new Error(
        'Tệp đang được Microsoft Office khóa. Em hãy nhấn Ctrl+S để lưu và đóng cửa sổ Office lại rồi bấm Chấm điểm nhé!'
      );
    } else {
      throw err;
    }
  }

  const uint8 = new Uint8Array(buf);
  let parsedState;
  if (exercise.app === 'word') parsedState = await parseWordDocx(uint8);
  else if (exercise.app === 'excel') parsedState = await parseExcelXlsx(uint8);
  else parsedState = await parsePowerPointPptx(uint8);

  return { fileName, parsedState };
}
