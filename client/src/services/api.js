import { staticStore } from './staticStore.js';

export function detectStaticMode() {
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

export const IS_STATIC_MODE = detectStaticMode();
const TOKEN_KEY = 'officeedu_token';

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
  const res = await fetch(path, { ...options, headers });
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
  const bases = IS_STATIC_MODE
    ? (detectedAgentBase ? [detectedAgentBase] : LOCAL_AGENT_BASES)
    : [''];

  let lastErr = null;
  for (const base of bases) {
    try {
      const headers = { ...(options.headers || {}) };
      if (!IS_STATIC_MODE) {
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
      if (IS_STATIC_MODE && base) detectedAgentBase = base;
      return contentType.includes('application/json') ? res.json() : res;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Chưa kết nối được OfficeEdu Local Agent (http://localhost:3001).');
}

export const api = {
  isStaticMode: IS_STATIC_MODE,

  async login(creds) {
    if (IS_STATIC_MODE) return staticStore.login(creds);
    return apiFetch('/api/auth/login', { method: 'POST', body: JSON.stringify(creds) });
  },

  async register(data) {
    if (IS_STATIC_MODE) return staticStore.register(data);
    return apiFetch('/api/auth/register', { method: 'POST', body: JSON.stringify(data) });
  },

  async getMe() {
    if (IS_STATIC_MODE) return staticStore.getMe(getStoredToken());
    return apiFetch('/api/auth/me');
  },

  async getLessons() {
    if (IS_STATIC_MODE) return staticStore.getLessons(getStoredToken());
    return apiFetch('/api/lessons');
  },

  async completeLesson(lessonId, payload) {
    if (IS_STATIC_MODE) return staticStore.completeLesson(getStoredToken(), lessonId, payload);
    return apiFetch(`/api/lessons/${lessonId}/complete`, { method: 'POST', body: JSON.stringify(payload) });
  },

  async getExercises() {
    if (IS_STATIC_MODE) return staticStore.getExercises(getStoredToken());
    return apiFetch('/api/exercises');
  },

  async createExercise(payload) {
    if (IS_STATIC_MODE) return staticStore.createExercise(getStoredToken(), payload);
    return apiFetch('/api/exercises', { method: 'POST', body: JSON.stringify(payload) });
  },

  async updateExercise(id, payload) {
    if (IS_STATIC_MODE) return staticStore.updateExercise(getStoredToken(), id, payload);
    return apiFetch(`/api/exercises/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  },

  async deleteExercise(id) {
    if (IS_STATIC_MODE) return staticStore.deleteExercise(getStoredToken(), id);
    return apiFetch(`/api/exercises/${id}`, { method: 'DELETE' });
  },

  async downloadStarterFile(exerciseId, type = 'starter') {
    if (IS_STATIC_MODE) {
      const { blob, filename } = await staticStore.downloadStarterFile(exerciseId, type);
      triggerBlobDownload(blob, filename);
      return;
    }
    const res = await fetch(`/api/exercises/${exerciseId}/starter-file?type=${type}`);
    if (!res.ok) throw new Error('Không tải được file mẫu.');
    const blob = await res.blob();
    const disp = res.headers.get('content-disposition') || '';
    const match = disp.match(/filename="([^"]+)"/);
    triggerBlobDownload(blob, match ? match[1] : `${exerciseId}-${type}.bin`);
  },

  async gradeStudio(exerciseId, payload) {
    if (IS_STATIC_MODE) return staticStore.gradeStudio(getStoredToken(), exerciseId, payload);
    return apiFetch(`/api/grade/${exerciseId}`, { method: 'POST', body: JSON.stringify(payload) });
  },

  async gradeUpload(exerciseId, file) {
    if (IS_STATIC_MODE) return staticStore.gradeUpload(getStoredToken(), exerciseId, file);
    const fd = new FormData();
    fd.append('file', file);
    return apiFetch(`/api/grade/${exerciseId}/upload`, { method: 'POST', body: fd });
  },

  async getMySubmissions() {
    if (IS_STATIC_MODE) return staticStore.getMySubmissions(getStoredToken());
    return apiFetch('/api/submissions/my');
  },

  async getMaterials() {
    if (IS_STATIC_MODE) return staticStore.getMaterials();
    return apiFetch('/api/materials');
  },

  async uploadMaterial(folderId, file) {
    if (IS_STATIC_MODE) return staticStore.uploadMaterial(getStoredToken(), folderId, file);
    const fd = new FormData();
    fd.append('folderId', folderId);
    fd.append('file', file);
    return apiFetch('/api/materials/upload', { method: 'POST', body: fd });
  },

  async deleteMaterial(folderId, fileName) {
    if (IS_STATIC_MODE) return staticStore.deleteMaterial(getStoredToken(), folderId, fileName);
    return apiFetch(`/api/materials/${encodeURIComponent(folderId)}/${encodeURIComponent(fileName)}`, { method: 'DELETE' });
  },

  async getTeacherStudents(filters = {}) {
    if (IS_STATIC_MODE) return staticStore.getTeacherStudents(getStoredToken(), filters);
    const qs = new URLSearchParams();
    if (filters.grade) qs.set('grade', filters.grade);
    if (filters.className) qs.set('className', filters.className);
    return apiFetch(`/api/teacher/students?${qs.toString()}`);
  },

  async exportTeacherCsv(filters = {}) {
    if (IS_STATIC_MODE) {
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

  async launchDesktopOffice(exerciseId, { reset = false, launchHud = true } = {}) {
    try {
      return await fetchLocalAgent(`/api/desktop-agent/launch/${exerciseId}`, {
        method: 'POST',
        body: JSON.stringify({ reset, launchHud }),
      });
    } catch (err) {
      if (IS_STATIC_MODE) {
        throw new Error(
          'Chưa kết nối được OfficeEdu Local Agent trên máy tính (cổng 3001). Hãy chạy file start.bat trên máy Windows trước, hoặc dùng nút "Tải đề" + "Nộp file" / "Web Studio".'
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

  async collectAndGradeDesktopExam(exerciseId, { dryRun = false } = {}) {
    const res = await fetchLocalAgent(`/api/desktop-agent/collect/${exerciseId}`, {
      method: 'POST',
      body: JSON.stringify({ dryRun }),
    });
    if (IS_STATIC_MODE && !dryRun && res?.report) {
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
