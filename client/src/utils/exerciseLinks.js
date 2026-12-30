import { IS_STATIC_MODE } from '../services/api.js';

/**
 * Build shareable Student Studio & Desktop Exam links for OfficeEdu VN.
 * Automatically formats URLs for HashRouter (Cloudflare / GitHub Pages) or BrowserRouter (localhost).
 */
export function buildOfficeExerciseLinks(exerciseId) {
  const safeId = encodeURIComponent(String(exerciseId || '').trim());
  const studioRoute = `/studio/${safeId}`;
  const examRoute = `/studio/${safeId}?desktop=1&exam=1`;
  if (typeof window === 'undefined') {
    const pfx = IS_STATIC_MODE ? '#' : '';
    return {
      studioRoute,
      examRoute,
      studioUrl: `${pfx}${studioRoute}`,
      examUrl: `${pfx}${examRoute}`,
    };
  }
  const basePath =
    window.location.pathname === '/' ? '/' : `${window.location.pathname.replace(/\/$/, '')}/`;
  const studioUrl = IS_STATIC_MODE
    ? `${window.location.origin}${basePath}#${studioRoute}`
    : `${window.location.origin}${studioRoute}`;
  const examUrl = IS_STATIC_MODE
    ? `${window.location.origin}${basePath}#${examRoute}`
    : `${window.location.origin}${examRoute}`;
  return { studioRoute, examRoute, studioUrl, examUrl };
}

/**
 * Detect whether an OfficeEdu exercise was created by a teacher manually or via Gemini AI.
 */
export function isOfficeCustomExercise(ex) {
  if (!ex) return false;
  const id = String(ex.id || '');
  return (
    Boolean(ex.createdBy) ||
    Boolean(ex.createdByAi) ||
    id.startsWith('ex-ai-') ||
    /-(word|excel|powerpoint)-\d{10,}$/.test(id) ||
    /^ex-[a-z]+-\d{10,}$/.test(id)
  );
}

/**
 * Copy URL text cleanly to the clipboard with legacy fallback.
 */
export async function copyTextToClipboard(text) {
  const str = String(text || '');
  if (!str) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(str);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    if (typeof document !== 'undefined') {
      const el = document.createElement('textarea');
      el.value = str;
      el.setAttribute('readonly', '');
      el.style.position = 'fixed';
      el.style.left = '-9999px';
      document.body.appendChild(el);
      el.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(el);
      return ok;
    }
  } catch {
    return false;
  }
  return false;
}
