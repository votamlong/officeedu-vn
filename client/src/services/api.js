import { staticStore } from './staticStore.js';
import { gradeSubmission } from '@shared/autoGrader.js';
import {
  generateOfficeExerciseWithGemini,
  analyzeOfficeSelectionWithGemini,
} from '@shared/geminiAi.js';
import {
  exportWordDocxBuffer,
  exportExcelXlsxBuffer,
  exportPowerPointPptxBuffer,
  parseWordDocx,
  parseExcelXlsx,
  parsePowerPointPptx,
} from '@shared/officeParsers.js';
import { EXERCISES } from '@shared/exercisesData.js';

function uint8ToBase64(uint8) {
  let binary = '';
  const len = uint8.byteLength;
  for (let i = 0; i < len; i++) binary += String.fromCharCode(uint8[i]);
  return btoa(binary);
}

function base64ToUint8(b64) {
  const binary = atob(b64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function detectStaticHost() {
  if (typeof window === 'undefined') return false;
  if (import.meta.env.VITE_STATIC_MODE === 'true') return true;
  if (import.meta.env.VITE_CF_PAGES === '1' || import.meta.env.VITE_WORKERS_CI === '1') return true;
  const host = window.location.hostname || '';
  if (
    host.endsWith('.github.io') ||
    host.endsWith('.pages.dev') ||
    host.endsWith('.workers.dev')
  ) {
    return true;
  }
  return false;
}

export const IS_STATIC_MODE = detectStaticHost();
const TOKEN_KEY = 'officeedu_token';
const CLOUD_WORKER_URL = 'https://officeedu-vn.votamlong.workers.dev';

let backendState = {
  initialized: !IS_STATIC_MODE,
  liveDb: !IS_STATIC_MODE,
  mode: IS_STATIC_MODE ? 'checking' : 'local-sqlite',
  apiBase: '',
  hasServerGeminiKey: false,
};
let initPromise = null;

export async function initBackendMode() {
  if (!IS_STATIC_MODE) {
    try {
      const res = await fetch('/api/health');
      const data = res.ok ? await res.json() : {};
      backendState = {
        initialized: true,
        liveDb: true,
        mode: 'local-sqlite',
        apiBase: '',
        hasServerGeminiKey: Boolean(data?.hasServerGeminiKey),
      };
    } catch {
      backendState = { initialized: true, liveDb: true, mode: 'local-sqlite', apiBase: '', hasServerGeminiKey: false };
    }
    return backendState;
  }
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const host = typeof window !== 'undefined' ? window.location.hostname || '' : '';
    const candidates = host.endsWith('.github.io')
      ? [CLOUD_WORKER_URL]
      : [''];

    for (const base of candidates) {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 3000);
        const res = await fetch(`${base}/api/health`, { signal: ctrl.signal });
        clearTimeout(t);
        if (res.ok) {
          const data = await res.json();
          if (data?.liveDb) {
            backendState = {
              initialized: true,
              liveDb: true,
              mode: data.mode || 'cloudflare-d1',
              apiBase: base,
              hasServerGeminiKey: Boolean(data?.hasServerGeminiKey),
            };
            return backendState;
          }
          backendState = {
            initialized: true,
            liveDb: false,
            mode: 'static-fallback',
            apiBase: base,
            hasServerGeminiKey: Boolean(data?.hasServerGeminiKey),
          };
          return backendState;
        }
      } catch {
        // fallback to staticStore
      }
    }

    backendState = {
      initialized: true,
      liveDb: false,
      mode: host.endsWith('.github.io') ? 'github-pages-static' : 'static-fallback',
      apiBase: '',
      hasServerGeminiKey: false,
    };
    return backendState;
  })();

  return initPromise;
}

export function getBackendState() {
  return backendState;
}

function useStaticFallback() {
  return !backendState.liveDb;
}

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function apiFetch(path, options = {}) {
  const token = getStoredToken();
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (!(options.body instanceof FormData) && options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const url = `${backendState.apiBase}${path}`;
  const res = await fetch(url, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    if (contentType.includes('application/json')) {
      const errData = await res.json();
      throw new Error(errData.error || `Lỗi máy chủ (${res.status})`);
    }
    throw new Error(`Lỗi máy chủ (${res.status})`);
  }
  if (contentType.includes('application/json')) {
    return res.json();
  }
  return res;
}

const LOCAL_AGENT_BASES = ['http://127.0.0.1:3001', 'http://localhost:3001'];
let detectedAgentBase = '';

async function fetchLocalAgent(path, options = {}) {
  const isRemoteHost = typeof window !== 'undefined' && !['localhost', '127.0.0.1'].includes(window.location.hostname);
  const bases = isRemoteHost
    ? (detectedAgentBase ? [detectedAgentBase] : LOCAL_AGENT_BASES)
    : [''];

  let lastErr = null;
  for (const base of bases) {
    try {
      const headers = { ...(options.headers || {}) };
      if (!isRemoteHost) {
        const token = getStoredToken();
        if (token) headers.Authorization = `Bearer ${token}`;
      }
      if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
      }
      const res = await fetch(`${base}${path}`, { ...options, headers });
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok) {
        if (contentType.includes('application/json')) {
          const errData = await res.json();
          throw new Error(errData.error || `Lỗi máy chủ (${res.status})`);
        }
        throw new Error(`Lỗi máy chủ (${res.status})`);
      }
      if (isRemoteHost && base) detectedAgentBase = base;
      return contentType.includes('application/json') ? res.json() : res;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Chưa kết nối được OfficeEdu Local Agent (http://localhost:3001).');
}

export const api = {
  get isStaticMode() {
    return useStaticFallback();
  },

  initBackendMode,
  getBackendState,

  async login(creds) {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.login(creds);
    return apiFetch('/api/auth/login', { method: 'POST', body: JSON.stringify(creds) });
  },

  async register(data) {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.register(data);
    return apiFetch('/api/auth/register', { method: 'POST', body: JSON.stringify(data) });
  },

  async getMe() {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.getMe(getStoredToken());
    return apiFetch('/api/auth/me');
  },

  async changePassword(payload) {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.changePassword(getStoredToken(), payload);
    return apiFetch('/api/auth/change-password', { method: 'POST', body: JSON.stringify(payload) });
  },

  async getLessons() {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.getLessons(getStoredToken());
    return apiFetch('/api/lessons');
  },

  async completeLesson(lessonId, payload) {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.completeLesson(getStoredToken(), lessonId, payload);
    return apiFetch(`/api/lessons/${lessonId}/complete`, { method: 'POST', body: JSON.stringify(payload) });
  },

  async getExercises() {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.getExercises(getStoredToken());
    return apiFetch('/api/exercises');
  },

  async createExercise(payload) {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.createExercise(getStoredToken(), payload);
    return apiFetch('/api/exercises', { method: 'POST', body: JSON.stringify(payload) });
  },

  async updateExercise(id, payload) {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.updateExercise(getStoredToken(), id, payload);
    return apiFetch(`/api/exercises/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  },

  async deleteExercise(id) {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.deleteExercise(getStoredToken(), id);
    return apiFetch(`/api/exercises/${id}`, { method: 'DELETE' });
  },

  async downloadStarterFile(exerciseId, type = 'starter') {
    await initBackendMode();
    if (useStaticFallback()) {
      const { blob, filename } = await staticStore.downloadStarterFile(exerciseId, type);
      triggerBlobDownload(blob, filename);
      return;
    }
    const res = await fetch(`${backendState.apiBase}/api/exercises/${exerciseId}/starter-file?type=${type}`);
    if (!res.ok) throw new Error('Không tải được file mẫu.');
    const blob = await res.blob();
    const disp = res.headers.get('content-disposition') || '';
    const match = disp.match(/filename="([^"]+)"/);
    triggerBlobDownload(blob, match ? match[1] : `${exerciseId}-${type}.bin`);
  },

  async gradeStudio(exerciseId, payload) {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.gradeStudio(getStoredToken(), exerciseId, payload);
    return apiFetch(`/api/grade/${exerciseId}`, { method: 'POST', body: JSON.stringify(payload) });
  },

  async gradeUpload(exerciseId, file) {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.gradeUpload(getStoredToken(), exerciseId, file);
    const fd = new FormData();
    fd.append('file', file);
    return apiFetch(`/api/grade/${exerciseId}/upload`, { method: 'POST', body: fd });
  },

  async getMySubmissions() {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.getMySubmissions(getStoredToken());
    return apiFetch('/api/submissions/my');
  },

  async getMaterials() {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.getMaterials();
    const data = await apiFetch('/api/materials');
    if (backendState.apiBase && Array.isArray(data?.folders)) {
      data.folders = data.folders.map((folder) => ({
        ...folder,
        files: (folder.files || []).map((f) => ({
          ...f,
          url: f.url?.startsWith('/') ? `${backendState.apiBase}${f.url}` : f.url,
        })),
      }));
    }
    return data;
  },

  async uploadMaterial(folderId, file) {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.uploadMaterial(getStoredToken(), folderId, file);
    const fd = new FormData();
    fd.append('folderId', folderId);
    fd.append('file', file);
    return apiFetch('/api/materials/upload', { method: 'POST', body: fd });
  },

  async deleteMaterial(folderId, fileName) {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.deleteMaterial(getStoredToken(), folderId, fileName);
    return apiFetch(`/api/materials/${encodeURIComponent(folderId)}/${encodeURIComponent(fileName)}`, { method: 'DELETE' });
  },

  async getTeacherStudents(filters = {}) {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.getTeacherStudents(getStoredToken(), filters);
    const qs = new URLSearchParams();
    if (filters.grade) qs.set('grade', filters.grade);
    if (filters.className) qs.set('className', filters.className);
    return apiFetch(`/api/teacher/students?${qs.toString()}`);
  },

  async getTeacherAnalytics(filters = {}) {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.getTeacherAnalytics(getStoredToken(), filters);
    const qs = new URLSearchParams();
    if (filters.grade) qs.set('grade', filters.grade);
    if (filters.className) qs.set('className', filters.className);
    return apiFetch(`/api/teacher/analytics?${qs.toString()}`);
  },

  async aiGenerateExercise(payload) {
    await initBackendMode();
    const hasClientKey = Boolean(String(payload?.apiKey || '').trim());
    // Call Gemini directly from the teacher's browser whenever a client key is provided
    // so Cloudflare edge POPs in unsupported regions (e.g. HKG) never trigger geo-blocks.
    if (useStaticFallback() || hasClientKey) {
      try {
        return await generateOfficeExerciseWithGemini(payload);
      } catch (err) {
        const msg = String(err?.message || '');
        const isNetworkErr = err?.name === 'TypeError' || /failed to fetch|network/i.test(msg);
        if (!isNetworkErr || useStaticFallback() || !backendState.hasServerGeminiKey) {
          throw err;
        }
      }
    }
    return apiFetch('/api/teacher/ai/generate-problem', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async aiAnalyzeStudents(payload) {
    await initBackendMode();
    const hasClientKey = Boolean(String(payload?.apiKey || '').trim());
    if (useStaticFallback()) {
      const { analytics } = await staticStore.getTeacherAnalytics(getStoredToken(), {
        grade: payload.grade,
        className: payload.className,
      });
      const res = await analyzeOfficeSelectionWithGemini({
        apiKey: payload.apiKey,
        model: payload.model,
        analytics,
        targetExam: payload.targetExam,
        gradeFilter: payload.grade,
      });
      return { ...res, analytics };
    }
    if (hasClientKey) {
      const { analytics } = await this.getTeacherAnalytics({
        grade: payload.grade,
        className: payload.className,
      });
      try {
        const res = await analyzeOfficeSelectionWithGemini({
          apiKey: payload.apiKey,
          model: payload.model,
          analytics,
          targetExam: payload.targetExam,
          gradeFilter: payload.grade,
        });
        return { ...res, analytics };
      } catch (err) {
        const msg = String(err?.message || '');
        const isNetworkErr = err?.name === 'TypeError' || /failed to fetch|network/i.test(msg);
        if (!isNetworkErr || !backendState.hasServerGeminiKey) {
          throw err;
        }
      }
    }
    return apiFetch('/api/teacher/ai/analyze-students', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async resetStudentPassword(studentId, newPassword) {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.resetStudentPassword(getStoredToken(), studentId, newPassword);
    return apiFetch(`/api/teacher/students/${encodeURIComponent(studentId)}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    });
  },

  async getTeacherAccounts() {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.getTeacherAccounts(getStoredToken());
    return apiFetch('/api/teacher/teachers');
  },

  async createTeacherAccount(payload) {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.createTeacherAccount(getStoredToken(), payload);
    return apiFetch('/api/teacher/teachers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async resetTeacherAccountPassword(teacherId, newPassword) {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.resetTeacherAccountPassword(getStoredToken(), teacherId, newPassword);
    return apiFetch(`/api/teacher/teachers/${encodeURIComponent(teacherId)}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    });
  },

  async deleteTeacherAccount(teacherId) {
    await initBackendMode();
    if (useStaticFallback()) return staticStore.deleteTeacherAccount(getStoredToken(), teacherId);
    return apiFetch(`/api/teacher/teachers/${encodeURIComponent(teacherId)}`, {
      method: 'DELETE',
    });
  },

  async exportTeacherCsv(filters = {}) {
    await initBackendMode();
    if (useStaticFallback()) {
      const blob = await staticStore.exportTeacherCsv(getStoredToken(), filters);
      triggerBlobDownload(blob, 'Bang-diem-OfficeEdu-VN.csv');
      return;
    }
    const qs = new URLSearchParams();
    if (filters.grade) qs.set('grade', filters.grade);
    if (filters.className) qs.set('className', filters.className);
    const res = await apiFetch(`/api/teacher/export-csv?${qs.toString()}`);
    const blob = await res.blob();
    triggerBlobDownload(blob, 'Bang-diem-OfficeEdu-VN.csv');
  },

  async getDesktopAgentStatus() {
    try {
      return await fetchLocalAgent('/api/desktop-agent/status');
    } catch {
      return { available: false, isWindows: navigator.userAgent.includes('Windows'), apps: {}, names: {} };
    }
  },

  async launchDesktopOffice(exerciseId, { reset = false, launchHud = true, exercise = null } = {}) {
    const isRemoteHost = typeof window !== 'undefined' && !['localhost', '127.0.0.1'].includes(window.location.hostname);
    try {
      const ex = exercise || EXERCISES.find((e) => e.id === exerciseId);
      let fileBase64 = '';
      let fileName = '';
      if (ex && isRemoteHost) {
        const ext = ex.app === 'word' ? 'docx' : ex.app === 'excel' ? 'xlsx' : 'pptx';
        fileName = `officeedu-${ex.id}.${ext}`;
        let bytes;
        if (ex.app === 'word') bytes = await exportWordDocxBuffer(ex.starterState);
        else if (ex.app === 'excel') bytes = exportExcelXlsxBuffer(ex.starterState);
        else bytes = await exportPowerPointPptxBuffer(ex.starterState);
        fileBase64 = uint8ToBase64(new Uint8Array(bytes));
      }

      return await fetchLocalAgent(`/api/desktop-agent/launch/${exerciseId}`, {
        method: 'POST',
        body: JSON.stringify({
          reset,
          launchHud,
          app: ex?.app,
          title: ex?.title,
          durationSeconds: (ex?.durationMinutes || 20) * 60,
          tasks: ex?.tasks || [],
          hints: ex?.hints || [],
          fileName,
          fileBase64,
        }),
      });
    } catch (err) {
      if (isRemoteHost) {
        throw new Error(
          'Chưa kết nối được OfficeEdu Local Agent trên máy tính (cổng 3001). Hãy tải & chạy OfficeEdu-Local-Agent.zip (hoặc start.bat), rồi bấm Kiểm tra lại.'
        );
      }
      throw err;
    }
  },

  async launchDesktopHudOnly(exerciseId) {
    return fetchLocalAgent(`/api/desktop-agent/hud/${exerciseId}`, {
      method: 'POST',
    });
  },

  async pollDesktopExamFile(exerciseId) {
    try {
      return await fetchLocalAgent(`/api/desktop-agent/poll/${exerciseId}`);
    } catch {
      return { exists: false };
    }
  },

  async collectAndGradeDesktopExam(exerciseId, { dryRun = false, exercise = null } = {}) {
    await initBackendMode();
    const res = await fetchLocalAgent(`/api/desktop-agent/collect/${exerciseId}`, {
      method: 'POST',
      body: JSON.stringify({ dryRun }),
    });

    // Portable Windows PowerShell Agent returns raw file bytes
    if (res?.portable && res?.fileBase64) {
      const ex = exercise || EXERCISES.find((e) => e.id === exerciseId);
      if (!ex) throw new Error('Không tìm thấy thông tin bài tập.');
      const uint8 = base64ToUint8(res.fileBase64);
      let parsedState;
      if (ex.app === 'word') parsedState = await parseWordDocx(uint8);
      else if (ex.app === 'excel') parsedState = await parseExcelXlsx(uint8);
      else parsedState = await parsePowerPointPptx(uint8);

      // If Live Cloud DB (D1) is active, submit parsed state straight to D1 API so teacher receives live score!
      if (!useStaticFallback()) {
        const cloudRes = await apiFetch(`/api/grade/${exerciseId}`, {
          method: 'POST',
          body: JSON.stringify({ state: parsedState, dryRun, mode: 'icdl-desktop', fileName: res.fileName || '' }),
        });
        return { ...cloudRes, parsedState, fileName: res.fileName };
      }

      const report = gradeSubmission(ex.app, parsedState, ex.rubric);
      let xpEarned = 0;
      let user = null;
      if (!dryRun) {
        const recorded = staticStore.recordExternalGrade(
          getStoredToken(),
          exerciseId,
          'icdl-desktop',
          report,
          res.fileName || ''
        );
        xpEarned = recorded.xpEarned;
        user = recorded.user;
      }
      return { report, parsedState, fileName: res.fileName, xpEarned, user };
    }

    // If local Node agent returned parsedState/report while user is logged into Cloudflare D1, sync to D1 too
    if (!useStaticFallback() && IS_STATIC_MODE && res?.parsedState) {
      const cloudRes = await apiFetch(`/api/grade/${exerciseId}`, {
        method: 'POST',
        body: JSON.stringify({ state: res.parsedState, dryRun, mode: 'icdl-desktop', fileName: res.fileName || '' }),
      });
      return { ...cloudRes, parsedState: res.parsedState, fileName: res.fileName };
    }

    if (useStaticFallback() && !dryRun && res?.report) {
      const recorded = staticStore.recordExternalGrade(
        getStoredToken(),
        exerciseId,
        'icdl-desktop',
        res.report,
        res.fileName || ''
      );
      if (recorded.user) {
        res.xpEarned = recorded.xpEarned;
        res.user = recorded.user;
      }
    }
    return res;
  },
};

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
