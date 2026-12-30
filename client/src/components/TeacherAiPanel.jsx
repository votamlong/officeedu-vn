import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Link2,
  Loader2,
  Presentation,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
  UserCheck,
  Wand2,
} from 'lucide-react';
import { APP_COLORS, DRIVE_FOLDERS, GRADES, LEVELS } from '@shared/constants.js';
import { GEMINI_MODELS } from '@shared/geminiAi.js';
import { buildFallbackTeamAnalysis } from '@shared/studentAnalytics.js';
import { api } from '../services/api.js';
import { buildOfficeExerciseLinks, copyTextToClipboard, isOfficeCustomExercise } from '../utils/exerciseLinks.js';

const GEMINI_KEY_STORAGE = 'officeedu_gemini_key_v1';
const GEMINI_MODEL_STORAGE = 'officeedu_gemini_model_v1';

const APP_PRESETS = {
  word: [
    'Thể thức văn bản NĐ 30/2020 (Thông báo / Đơn xin phép)',
    'Lập bảng Thời khóa biểu & Header/Footer đánh số trang',
    'Bài báo tường chia 2 cột kèm chèn bảng tổng hợp',
  ],
  excel: [
    'Bảng điểm học sinh: SUM, AVERAGE, MAX, MIN, IF xếp loại',
    'Thống kê doanh thu: IF, COUNTIF khóa địa chỉ $, định dạng VNĐ',
    'Phân tích bán hàng theo tháng & Vẽ biểu đồ cột',
  ],
  powerpoint: [
    'Slide giới thiệu dự án STEM (4 slide + Theme + Shapes)',
    'Tuyên truyền An toàn Internet (5 slide + Transition + Animation)',
    'Báo cáo tổng kết hoạt động lớp (Theme + Hình khối + Hiệu ứng)',
  ],
};

function defaultFolderForApp(app) {
  if (app === 'word') return '02-WORD-CO-BAN-VA-NANG-CAO';
  if (app === 'excel') return '03-EXCEL-CONG-THUC-HAM';
  return '05-POWERPOINT-THIET-KE-SLIDE';
}

export default function TeacherAiPanel({
  mode = 'selection', // 'selection' | 'ai-author'
  backendInfo,
  gradeFilter,
  classFilter,
  exercises = [],
  onSwitchMode,
  onExercisePublished,
  onExerciseDeleted,
  onNotice,
}) {
  const [apiKey, setApiKey] = useState(() => localStorage.getItem(GEMINI_KEY_STORAGE) || '');
  const [showKey, setShowKey] = useState(false);
  const [model, setModel] = useState(() => localStorage.getItem(GEMINI_MODEL_STORAGE) || 'gemini-4-hydrogen');

  // Selection analytics state
  const [analytics, setAnalytics] = useState(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [targetExam, setTargetExam] = useState('Đội tuyển Tin học trẻ THCS & Chứng chỉ IC3 / MOS / ICDL');
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState('');

  // AI problem generator state
  const [genForm, setGenForm] = useState({
    app: 'excel',
    grade: 8,
    level: 'nang-cao',
    folderId: '03-EXCEL-CONG-THUC-HAM',
    topic: '',
    focusSkills: '',
    customInstructions: '',
  });
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');
  const [generatedBundle, setGeneratedBundle] = useState(null); // { exercise, verification, modelUsed }
  const [publishing, setPublishing] = useState(false);
  const [publishedExercise, setPublishedExercise] = useState(null);
  const [copiedKey, setCopiedKey] = useState('');

  const saveGeminiConfig = (nextKey, nextModel) => {
    const k = String(nextKey ?? apiKey).trim();
    const m = nextModel ?? model;
    setApiKey(k);
    setModel(m);
    if (k) localStorage.setItem(GEMINI_KEY_STORAGE, k);
    else localStorage.removeItem(GEMINI_KEY_STORAGE);
    localStorage.setItem(GEMINI_MODEL_STORAGE, m);
    onNotice?.(k ? 'Đã lưu Gemini API Key cục bộ trên trình duyệt.' : 'Đã xóa Gemini API Key cục bộ.');
  };

  const loadAnalytics = async () => {
    setLoadingAnalytics(true);
    try {
      const res = await api.getTeacherAnalytics({ grade: gradeFilter, className: classFilter });
      setAnalytics(res.analytics);
    } catch (err) {
      setAnalysisError(err.message);
    } finally {
      setLoadingAnalytics(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [gradeFilter, classFilter]);

  const handleRunSelectionAnalysis = async (forceOffline = false) => {
    setAnalysisError('');
    if (forceOffline || (!apiKey.trim() && !backendInfo?.hasServerGeminiKey)) {
      if (analytics) {
        setAiAnalysis(buildFallbackTeamAnalysis(analytics));
        if (!forceOffline) {
          onNotice?.('Chưa nhập Gemini API Key — đã hiển thị phân tích định lượng nhanh trên hệ thống.');
        }
      }
      return;
    }

    setAnalyzing(true);
    try {
      const res = await api.aiAnalyzeStudents({
        apiKey: apiKey.trim(),
        model,
        grade: gradeFilter,
        className: classFilter,
        targetExam,
      });
      if (res.analytics) setAnalytics(res.analytics);
      setAiAnalysis(res.analysis);
    } catch (err) {
      setAnalysisError(err.message);
      if (analytics) setAiAnalysis(buildFallbackTeamAnalysis(analytics));
    } finally {
      setAnalyzing(false);
    }
  };

  const handleGenerateExercise = async (e) => {
    e?.preventDefault();
    setGenError('');
    if (!apiKey.trim() && !backendInfo?.hasServerGeminiKey) {
      setGenError('Vui lòng dán Gemini API Key (bắt đầu bằng AIza...) vào khung cấu hình phía trên.');
      return;
    }
    setGenerating(true);
    try {
      const res = await api.aiGenerateExercise({
        apiKey: apiKey.trim(),
        model,
        ...genForm,
      });
      setGeneratedBundle(res);
      onNotice?.(
        `AI Gemini đã soạn xong "${res.exercise.title}" (Kiểm tra lời giải mẫu: ${res.verification?.solutionScore}/10).`
      );
    } catch (err) {
      setGenError(err.message);
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyLink = async (text, key) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 2200);
    }
  };

  const customExercises = useMemo(
    () =>
      [...(exercises || [])]
        .filter((ex) => isOfficeCustomExercise(ex))
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))),
    [exercises]
  );

  const handlePublishExercise = async () => {
    if (!generatedBundle?.exercise) return;
    setPublishing(true);
    setGenError('');
    try {
      const res = await api.createExercise({ ...generatedBundle.exercise, createdByAi: true });
      const created = res?.exercise || generatedBundle.exercise;
      setPublishedExercise(created);
      onNotice?.(`Đã xuất bản bài tập "${created.title}" lên kho bài tập cho học sinh làm bài!`);
      setGeneratedBundle(null);
      await onExercisePublished?.();
    } catch (err) {
      setGenError(err.message);
    } finally {
      setPublishing(false);
    }
  };

  const jumpToAuthorWithContext = ({ app, grade, level, topic, focusSkills }) => {
    const safeApp = ['word', 'excel', 'powerpoint'].includes(app) ? app : 'excel';
    setGenForm({
      app: safeApp,
      grade: [6, 7, 8, 9].includes(Number(grade)) ? Number(grade) : 8,
      level: level || 'kha',
      folderId: defaultFolderForApp(safeApp),
      topic: topic || '',
      focusSkills: focusSkills || '',
      customInstructions: '',
    });
    onSwitchMode?.('ai-author');
  };

  const summary = analytics?.summary || {};
  const rankedStudents = analytics?.students || [];

  const tierBadge = (tier, label) => {
    if (tier === 'DoiTuyen') {
      return <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-[#16A34A]"><Trophy className="h-3 w-3" /> {label}</span>;
    }
    if (tier === 'TiemNang') {
      return <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800"><Sparkles className="h-3 w-3" /> {label}</span>;
    }
    return <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">{label}</span>;
  };

  return (
    <div className="space-y-6">
      {/* Shared Gemini API Key Configuration Bar */}
      <div className="rounded-3xl border border-indigo-200 bg-gradient-to-r from-indigo-50 via-blue-50 to-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-xl">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#185ABD] text-white">
                <KeyRound className="h-4 w-4" />
              </span>
              <h2 className="font-display text-base font-bold text-slate-900">
                Cấu hình Gemini API Key &amp; Mô hình AI
              </h2>
              {backendInfo?.hasServerGeminiKey && (
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-[#16A34A]">
                  ✓ Đã cấu hình Key máy chủ
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Dán Gemini API Key cá nhân (lưu an toàn trong trình duyệt máy thầy/cô) để AI tự động soạn đề Word/Excel/PowerPoint có bộ chấm 10/10 và cố vấn chọn học sinh đi thi IC3 / MOS / ICDL / Tin học trẻ.
            </p>
          </div>

          <div className="flex flex-1 flex-wrap items-center gap-2 sm:min-w-[420px]">
            <div className="relative flex-1 min-w-[210px]">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={backendInfo?.hasServerGeminiKey ? 'Đang dùng Key máy chủ (hoặc nhập Key riêng)...' : 'Dán Gemini API Key (AIza...)...'}
                className="w-full rounded-xl border border-indigo-200 bg-white py-2 pl-3 pr-9 font-mono text-xs outline-none focus:border-[#185ABD]"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                title={showKey ? 'Ẩn API Key' : 'Hiện API Key'}
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-[#185ABD]"
            >
              {GEMINI_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => saveGeminiConfig(apiKey, model)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#185ABD] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#103E85]"
            >
              <Save className="h-3.5 w-3.5" />
              Lưu Key
            </button>
          </div>
        </div>
      </div>

      {/* MODE 1: STUDENT PROGRESS & COMPETITION SELECTION */}
      {mode === 'selection' && (
        <div className="space-y-6">
          {/* KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-semibold text-slate-500">Tổng học sinh đang lọc</div>
              <div className="mt-1 font-display text-2xl font-bold text-slate-900">{summary.totalStudents ?? 0}</div>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-sm">
              <div className="text-xs font-bold text-[#16A34A]">Đề xuất Đội tuyển</div>
              <div className="mt-1 font-display text-2xl font-bold text-[#16A34A]">{summary.teamCandidatesCount ?? 0}</div>
              <div className="text-[11px] text-emerald-700">Điểm tuyển chọn ≥ 65 &amp; ĐTB ≥ 8</div>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-sm">
              <div className="text-xs font-bold text-amber-800">Tiềm năng / Dự bị</div>
              <div className="mt-1 font-display text-2xl font-bold text-amber-700">{summary.reserveCandidatesCount ?? 0}</div>
              <div className="text-[11px] text-amber-700">Đang bứt phá / cân bằng 2–3 môn</div>
            </div>
            <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 shadow-sm">
              <div className="text-xs font-bold text-[#185ABD]">Học sinh tiến bộ</div>
              <div className="mt-1 font-display text-2xl font-bold text-[#185ABD]">{summary.mostImprovedCount ?? 0}</div>
              <div className="text-[11px] text-blue-700">Xu hướng điểm gần đây tăng</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-semibold text-slate-500">TB Lớp (W / E / P)</div>
              <div className="mt-1.5 flex items-center gap-2 text-xs font-bold">
                <span className="text-[#185ABD]">W: {summary.appAverages?.word ?? '—'}</span>
                <span className="text-[#107C41]">E: {summary.appAverages?.excel ?? '—'}</span>
                <span className="text-[#C43E1C]">P: {summary.appAverages?.powerpoint ?? '—'}</span>
              </div>
              <div className="mt-1 text-[11px] text-slate-400">Cần bồi dưỡng: {summary.needSupportCount ?? 0} em</div>
            </div>
          </div>

          {/* Gemini Team Advisor Box */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 font-display text-lg font-bold text-slate-900">
                  <Sparkles className="h-5 w-5 text-[#FFAB19]" />
                  Cố vấn AI Tuyển chọn Đội tuyển &amp; Bồi dưỡng HSG
                </h3>
                <p className="text-xs text-slate-500">
                  Đánh giá đồng thời điểm Word, Excel, PowerPoint, bài thi trên Office máy tính thật và mức độ tiến bộ qua từng lần nộp
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={targetExam}
                  onChange={(e) => setTargetExam(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 sm:w-72"
                  placeholder="Mục tiêu kỳ thi (VD: Tin học trẻ / IC3 / MOS)..."
                />
                <button
                  type="button"
                  onClick={() => handleRunSelectionAnalysis(false)}
                  disabled={analyzing || loadingAnalytics}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#185ABD] px-4 py-2 text-xs font-bold text-white shadow hover:bg-[#103E85] disabled:opacity-60"
                >
                  {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
                  {analyzing ? 'Gemini đang phân tích...' : 'Phân tích Tuyển chọn bằng AI'}
                </button>
                <button
                  type="button"
                  onClick={() => handleRunSelectionAnalysis(true)}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  <Cpu className="h-3.5 w-3.5" />
                  Gợi ý nhanh (Offline)
                </button>
                <button
                  type="button"
                  onClick={loadAnalytics}
                  className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
                  title="Tải lại dữ liệu"
                >
                  <RefreshCw className={`h-4 w-4 ${loadingAnalytics ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {analysisError && (
              <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-[#DC2626]">
                {analysisError}
              </div>
            )}

            {aiAnalysis && (
              <div className="mt-5 space-y-4 border-t border-slate-100 pt-4">
                <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-xs leading-relaxed text-slate-800">
                  <div className="mb-1 flex items-center gap-2 font-bold text-[#185ABD]">
                    <UserCheck className="h-4 w-4" />
                    Tổng quan ({aiAnalysis.source === 'gemini-ai' ? `Gemini ${aiAnalysis.modelUsed}` : 'Phân tích định lượng tự động'}):
                  </div>
                  {aiAnalysis.summaryOverview}
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-[#16A34A]">
                      <Trophy className="h-4 w-4" /> Đề xuất Đội tuyển Chính thức ({aiAnalysis.officialTeam?.length || 0})
                    </h4>
                    <div className="space-y-2">
                      {(aiAnalysis.officialTeam || []).map((st, idx) => (
                        <div key={idx} className="rounded-xl bg-white p-2.5 text-xs shadow-xs">
                          <div className="font-bold text-slate-900">{st.fullName} <span className="font-mono text-[11px] text-slate-400">@{st.username}</span></div>
                          <div className="mt-0.5 text-slate-600">{st.reason}</div>
                          <div className="mt-1 text-[11px] text-[#16A34A]"><strong>Thế mạnh:</strong> {st.strengths}</div>
                          <div className="text-[11px] text-amber-700"><strong>Cần rèn thêm:</strong> {st.focusAreas}</div>
                        </div>
                      ))}
                      {!aiAnalysis.officialTeam?.length && <p className="text-xs text-slate-400">Chưa có ứng viên đạt ngưỡng đội tuyển.</p>}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4">
                    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold text-amber-800">
                      <TrendingUp className="h-4 w-4" /> Tiến bộ nổi bật &amp; Dự bị ({(aiAnalysis.mostImproved?.length || 0) + (aiAnalysis.reserveTeam?.length || 0)})
                    </h4>
                    <div className="space-y-2">
                      {(aiAnalysis.mostImproved || []).map((st, idx) => (
                        <div key={`imp-${idx}`} className="rounded-xl bg-white p-2.5 text-xs shadow-xs">
                          <div className="font-bold text-slate-900">{st.fullName} <span className="font-mono text-[11px] text-slate-400">@{st.username}</span></div>
                          <div className="mt-0.5 text-[#16A34A]">{st.progressNote}</div>
                        </div>
                      ))}
                      {(aiAnalysis.reserveTeam || []).slice(0, 3).map((st, idx) => (
                        <div key={`res-${idx}`} className="rounded-xl bg-white p-2.5 text-xs shadow-xs">
                          <div className="font-bold text-slate-900">{st.fullName} <span className="font-mono text-[11px] text-slate-400">@{st.username}</span></div>
                          <div className="mt-0.5 text-slate-600">{st.reason} — {st.potential}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {!!aiAnalysis.recommendedExercisesToAssign?.length && (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <div className="mb-2 text-xs font-bold text-slate-800">
                      Đề xuất bài tập nên giao thêm cho cả nhóm (bấm để AI soạn ngay):
                    </div>
                    <div className="grid gap-2.5 md:grid-cols-3">
                      {aiAnalysis.recommendedExercisesToAssign.map((rec, idx) => (
                        <div key={idx} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3 text-xs">
                          <div>
                            <span
                              className="inline-block rounded-md px-2 py-0.5 text-[10px] font-bold text-white"
                              style={{ backgroundColor: APP_COLORS[rec.app]?.primary || '#185ABD' }}
                            >
                              {APP_COLORS[rec.app]?.short || rec.app} • {LEVELS.find((l) => l.id === rec.level)?.label || rec.level}
                            </span>
                            <div className="mt-1.5 font-bold text-slate-900">{rec.topic}</div>
                            <p className="mt-1 text-[11px] text-slate-500">{rec.why}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              jumpToAuthorWithContext({
                                app: rec.app,
                                grade: gradeFilter || 8,
                                level: rec.level,
                                topic: rec.topic,
                                focusSkills: rec.why,
                              })
                            }
                            className="mt-2.5 inline-flex items-center justify-center gap-1 rounded-lg bg-indigo-50 py-1.5 text-[11px] font-bold text-[#185ABD] hover:bg-indigo-100"
                          >
                            <Wand2 className="h-3.5 w-3.5" />
                            Soạn ngay đề này bằng AI
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Quantitative Ranking Table */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Bảng Xếp hạng Tuyển chọn Đội tuyển &amp; Mức độ Tiến bộ ({rankedStudents.length} học sinh)
              </h3>
              <span className="text-xs text-slate-500">
                Thang Điểm tuyển chọn 0–100 (45đ năng lực 3 môn • 20đ số bài đạt • 15đ lý thuyết/XP • 10đ tiến bộ • 10đ bài thi Office thật)
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 font-bold text-slate-600">
                  <tr>
                    <th className="px-3 py-3">#</th>
                    <th className="px-3 py-3">Học sinh</th>
                    <th className="px-3 py-3">Điểm Tuyển chọn</th>
                    <th className="px-3 py-3">Xếp loại</th>
                    <th className="px-3 py-3">Word / Excel / PPT</th>
                    <th className="px-3 py-3">Xu hướng Tiến bộ</th>
                    <th className="px-3 py-3">Nhận xét &amp; Bồi dưỡng</th>
                    <th className="px-3 py-3 text-right">Hành động</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rankedStudents.map((st, idx) => {
                    const weakAppKey = st.weakApps[0] === 'Word' ? 'word' : st.weakApps[0] === 'PowerPoint' ? 'powerpoint' : 'excel';
                    return (
                      <tr key={st.id} className="hover:bg-slate-50">
                        <td className="px-3 py-3 font-bold text-slate-500">{idx + 1}</td>
                        <td className="px-3 py-3">
                          <div className="font-bold text-slate-900">{st.fullName}</div>
                          <div className="text-[11px] text-slate-400">
                            @{st.username} • Lớp {st.className} (Khối {st.grade}) • {st.xp} XP
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2">
                            <span className="w-8 font-display text-sm font-bold text-slate-900">{st.selectionScore}</span>
                            <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${st.selectionScore}%`,
                                  backgroundColor:
                                    st.selectionScore >= 65 ? '#16A34A' : st.selectionScore >= 38 ? '#FFAB19' : '#94A3B8',
                                }}
                              />
                            </div>
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-400">
                            Đạt {st.uniqueExercisesPassed} bài • {st.icdlDesktopPassed} bài Office thật
                          </div>
                        </td>
                        <td className="px-3 py-3">{tierBadge(st.tier, st.tierLabel)}</td>
                        <td className="px-3 py-3 font-bold">
                          <span className="text-[#185ABD]">{st.wordScore ?? '—'}</span>
                          {' / '}
                          <span className="text-[#107C41]">{st.excelScore ?? '—'}</span>
                          {' / '}
                          <span className="text-[#C43E1C]">{st.pptScore ?? '—'}</span>
                        </td>
                        <td className="px-3 py-3">
                          <div
                            className={`inline-flex items-center gap-1 font-bold ${
                              st.trendDelta >= 0.3
                                ? 'text-[#16A34A]'
                                : st.trendDelta <= -0.5
                                ? 'text-[#DC2626]'
                                : 'text-slate-600'
                            }`}
                          >
                            {st.trendDelta >= 0.3 && <TrendingUp className="h-3.5 w-3.5" />}
                            {st.trendDelta <= -0.5 && <TrendingDown className="h-3.5 w-3.5" />}
                            {st.trendLabel}
                            {st.trendDelta !== 0 && ` (${st.trendDelta > 0 ? '+' : ''}${st.trendDelta})`}
                          </div>
                        </td>
                        <td className="max-w-xs px-3 py-3 text-[11px] text-slate-600">{st.recommendationHint}</td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              jumpToAuthorWithContext({
                                app: weakAppKey,
                                grade: st.grade || 8,
                                level: st.tier === 'DoiTuyen' ? 'nang-cao' : 'kha',
                                topic: `Bồi dưỡng ${st.weakApps[0] || 'Tin học tổng hợp'} cho ${st.fullName}`,
                                focusSkills: st.recommendationHint,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-bold text-[#185ABD] hover:bg-indigo-100"
                          >
                            <Wand2 className="h-3 w-3" />
                            Giao đề AI
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODE 2: AI GEMINI EXERCISE AUTHORING STUDIO */}
      {mode === 'ai-author' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleGenerateExercise} className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
            <div>
              <h3 className="flex items-center gap-2 font-display text-lg font-bold text-slate-900">
                <Wand2 className="h-5 w-5 text-[#185ABD]" />
                AI Gemini Soạn Đề &amp; Bộ Chấm Tự Động
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                AI sẽ tự tạo đề gốc, bài giải mẫu, công thức/rubric và chạy kiểm thử Auto-Grader 2 lớp trước khi xuất bản.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'word', label: 'Word', icon: FileText, color: '#185ABD' },
                { id: 'excel', label: 'Excel', icon: FileSpreadsheet, color: '#107C41' },
                { id: 'powerpoint', label: 'PowerPoint', icon: Presentation, color: '#C43E1C' },
              ].map((item) => {
                const Icon = item.icon;
                const active = genForm.app === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      setGenForm({
                        ...genForm,
                        app: item.id,
                        folderId: defaultFolderForApp(item.id),
                      })
                    }
                    className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold transition ${
                      active ? 'text-white shadow-sm' : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                    style={active ? { backgroundColor: item.color, borderColor: item.color } : undefined}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700">Khối lớp</label>
                <select
                  value={genForm.grade}
                  onChange={(e) => setGenForm({ ...genForm, grade: Number(e.target.value) })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold"
                >
                  {GRADES.map((g) => (
                    <option key={g} value={g}>Khối {g}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">Cấp độ</label>
                <select
                  value={genForm.level}
                  onChange={(e) => setGenForm({ ...genForm, level: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold"
                >
                  {LEVELS.map((l) => (
                    <option key={l.id} value={l.id}>{l.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">Thư mục học liệu đích</label>
              <select
                value={genForm.folderId}
                onChange={(e) => setGenForm({ ...genForm, folderId: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
              >
                {DRIVE_FOLDERS.map((f) => (
                  <option key={f.id} value={f.id}>{f.name} — {f.title}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">Chủ đề / Gợi ý nhanh</label>
              <input
                type="text"
                value={genForm.topic}
                onChange={(e) => setGenForm({ ...genForm, topic: e.target.value })}
                placeholder="VD: Bảng thống kê thi đua tuần kèm hàm IF, COUNTIF và biểu đồ..."
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-[#185ABD]"
              />
              <div className="mt-1.5 flex flex-wrap gap-1">
                {(APP_PRESETS[genForm.app] || []).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setGenForm({ ...genForm, topic: preset })}
                    className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-blue-50 hover:text-[#185ABD]"
                  >
                    + {preset}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">Kỹ năng &amp; Yêu cầu bổ sung (tuỳ chọn)</label>
              <textarea
                rows={2}
                value={genForm.focusSkills}
                onChange={(e) => setGenForm({ ...genForm, focusSkills: e.target.value })}
                placeholder="VD: Bắt buộc dùng địa chỉ tuyệt đối $ và kiểm tra định dạng VNĐ..."
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-[#185ABD]"
              />
            </div>

            {genError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-[#DC2626]">
                {genError}
              </div>
            )}

            <button
              type="submit"
              disabled={generating}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#185ABD] py-3 text-xs font-bold text-white shadow hover:bg-[#103E85] disabled:opacity-60"
            >
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {generating ? 'Gemini AI đang soạn đề & kiểm chứng...' : 'AI Gemini Tạo Đề + Lời giải + Máy chấm'}
            </button>
          </form>

          {/* Right Column: Live Preview & Published Link Result */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7 space-y-4">
            {publishedExercise && (() => {
              const links = buildOfficeExerciseLinks(publishedExercise.id);
              return (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs space-y-2.5">
                  <div className="flex items-center gap-2 font-bold text-[#16A34A]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    Đã xuất bản bài &ldquo;{publishedExercise.title}&rdquo; — Link giao cho học sinh (Mã: <code>{publishedExercise.id}</code>):
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      readOnly
                      value={links.studioUrl}
                      onClick={(e) => e.target.select()}
                      className="flex-1 min-w-[220px] rounded-xl border border-emerald-300 bg-white px-3 py-1.5 font-mono text-[11px] text-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() => handleCopyLink(links.studioUrl, `pub-studio-${publishedExercise.id}`)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#185ABD] px-3 py-1.5 font-bold text-white hover:bg-[#103E85]"
                    >
                      {copiedKey === `pub-studio-${publishedExercise.id}` ? (
                        <><Check className="h-3.5 w-3.5" /> Đã chép Link</>
                      ) : (
                        <><Copy className="h-3.5 w-3.5" /> Sao chép Link</>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyLink(links.examUrl, `pub-exam-${publishedExercise.id}`)}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {copiedKey === `pub-exam-${publishedExercise.id}` ? '✓ Đã chép Link Thi' : 'Link Thi Office thật'}
                    </button>
                    <Link
                      to={links.studioRoute}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#16A34A] px-3 py-1.5 font-bold text-white hover:bg-emerald-700"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Mở Studio ngay
                    </Link>
                  </div>
                </div>
              );
            })()}

            {!generatedBundle ? (
              <div className="flex h-full min-h-[360px] flex-col items-center justify-center text-center text-slate-400">
                <Wand2 className="mb-3 h-10 w-10 text-indigo-200" />
                <p className="font-display text-base font-bold text-slate-600">Chưa có bản nháp đề AI</p>
                <p className="mt-1 max-w-md text-xs">
                  Chọn ứng dụng Word / Excel / PowerPoint bên trái và bấm nút tạo đề. Hệ thống sẽ kiểm thử lời giải mẫu qua Auto-Grader 2 lớp ngay tại đây trước khi xuất bản cho học sinh.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="flex-1 min-w-[240px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="rounded-lg px-2.5 py-0.5 text-[11px] font-bold text-white"
                        style={{ backgroundColor: APP_COLORS[generatedBundle.exercise.app]?.primary }}
                      >
                        {APP_COLORS[generatedBundle.exercise.app]?.short} • Lớp {generatedBundle.exercise.grade}
                      </span>
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-[#185ABD]">
                        Model: {generatedBundle.modelUsed}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          generatedBundle.verification?.solutionPassed
                            ? 'bg-emerald-50 text-[#16A34A]'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        Lời giải mẫu: {generatedBundle.verification?.solutionScore}/10 (Đề gốc: {generatedBundle.verification?.starterScore}/10)
                      </span>
                    </div>

                    <input
                      type="text"
                      value={generatedBundle.exercise.title}
                      onChange={(e) =>
                        setGeneratedBundle({
                          ...generatedBundle,
                          exercise: { ...generatedBundle.exercise, title: e.target.value },
                        })
                      }
                      className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-1.5 font-display text-base font-bold text-slate-900"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handlePublishExercise}
                      disabled={publishing}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Award className="h-4 w-4" />}
                      Xuất bản cho Học sinh
                    </button>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-slate-600">{generatedBundle.exercise.description}</p>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-2xl bg-slate-50 p-3.5 text-xs">
                    <div className="mb-1.5 font-bold text-slate-800">Nhiệm vụ thực hành ({generatedBundle.exercise.tasks?.length || 0}):</div>
                    <ul className="list-disc space-y-1 pl-4 text-slate-600">
                      {(generatedBundle.exercise.tasks || []).map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-2xl bg-emerald-50/50 p-3.5 text-xs">
                    <div className="mb-1.5 font-bold text-[#16A34A]">
                      Kiểm chứng tiêu chí Auto-Grader ({generatedBundle.verification?.criteria?.filter((c) => c.passed).length}/{generatedBundle.verification?.criteria?.length}):
                    </div>
                    <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                      {(generatedBundle.verification?.criteria || []).map((c, i) => (
                        <div key={i} className={`flex items-start gap-1.5 text-[11px] ${c.passed ? 'text-emerald-800' : 'text-[#DC2626]'}`}>
                          <span>{c.passed ? '✓' : '✗'}</span>
                          <span><strong>L{c.layer}:</strong> {c.title}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* App-specific preview snippet */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                  {generatedBundle.exercise.app === 'word' && (
                    <div>
                      <div className="font-bold text-slate-800">
                        Xem trước cấu trúc Word mẫu ({generatedBundle.exercise.solutionState?.paragraphs?.length || 0} đoạn, {generatedBundle.exercise.solutionState?.tables?.length || 0} bảng):
                      </div>
                      <div className="mt-1.5 max-h-28 space-y-1 overflow-y-auto rounded-lg bg-white p-2.5 text-[11px] text-slate-700">
                        {(generatedBundle.exercise.solutionState?.paragraphs || []).map((p, idx) => (
                          <div key={idx} className={p.bold ? 'font-bold' : ''}>[{p.align}] {p.text}</div>
                        ))}
                      </div>
                    </div>
                  )}
                  {generatedBundle.exercise.app === 'excel' && (
                    <div>
                      <div className="font-bold text-slate-800">
                        Công thức chuẩn trong lời giải mẫu ({Object.values(generatedBundle.exercise.solutionState?.cells || {}).filter((c) => c.formula).length} ô công thức):
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {Object.entries(generatedBundle.exercise.solutionState?.cells || {})
                          .filter(([, v]) => v.formula)
                          .map(([ref, v]) => (
                            <span key={ref} className="rounded-lg border border-emerald-200 bg-white px-2 py-1 font-mono text-[11px] text-[#107C41]">
                              {ref}: {v.formula}
                            </span>
                          ))}
                      </div>
                    </div>
                  )}
                  {generatedBundle.exercise.app === 'powerpoint' && (
                    <div>
                      <div className="font-bold text-slate-800">
                        Cấu trúc Slide mẫu ({generatedBundle.exercise.solutionState?.slides?.length || 0} slide • Theme: {generatedBundle.exercise.solutionState?.theme}):
                      </div>
                      <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                        {(generatedBundle.exercise.solutionState?.slides || []).map((sl, idx) => (
                          <div key={idx} className="rounded-lg border border-orange-200 bg-white p-2 text-[11px]">
                            <div className="font-bold text-[#C43E1C]">Slide {idx + 1} ({sl.transition})</div>
                            <div className="line-clamp-2 text-slate-600">
                              {(sl.elements || []).map((el) => el.text).join(' • ')}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Published AI & Teacher-created Exercises Link Manager */}
          <div className="lg:col-span-12 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
                  <Link2 className="h-4 w-4 text-[#185ABD]" />
                  Danh sách Bài tập AI &amp; Giáo viên đã xuất bản ({customExercises.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kiểm soát toàn bộ đường link bài Word / Excel / PowerPoint đã tạo từ AI để gửi cho học sinh qua Zalo, Classroom hoặc mở làm thử trực tiếp.
                </p>
              </div>
            </div>

            {customExercises.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs text-slate-500">
                Chưa có bài tập AI / tùy chỉnh nào được xuất bản. Khi bạn bấm <strong>Xuất bản cho Học sinh</strong>, link bài tập sẽ tự lưu tại đây.
              </div>
            ) : (
              <div className="space-y-2.5">
                {customExercises.map((ex) => {
                  const links = buildOfficeExerciseLinks(ex.id);
                  return (
                    <div
                      key={ex.id}
                      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span
                            className="rounded-lg px-2 py-0.5 font-bold text-white"
                            style={{ backgroundColor: APP_COLORS[ex.app]?.primary }}
                          >
                            {APP_COLORS[ex.app]?.short} • Lớp {ex.grade}
                          </span>
                          <span className="rounded-md bg-indigo-100 text-[#185ABD] px-2 py-0.5 font-bold">
                            {ex.createdByAi || String(ex.id || '').startsWith('ex-ai-') ? '🤖 AI Gemini tạo' : '✏️ GV tự tạo'}
                          </span>
                          <code className="text-[10px] text-slate-500">ID: {ex.id}</code>
                        </div>
                        <div className="font-bold text-sm text-slate-900 truncate">{ex.title}</div>
                        <input
                          readOnly
                          value={links.studioUrl}
                          onClick={(e) => e.target.select()}
                          className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-mono text-slate-700"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyLink(links.studioUrl, `ai-studio-${ex.id}`)}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#185ABD] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#103E85]"
                        >
                          {copiedKey === `ai-studio-${ex.id}` ? (
                            <><Check className="h-3.5 w-3.5" /> Đã chép Link</>
                          ) : (
                            <><Copy className="h-3.5 w-3.5" /> Copy Link</>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyLink(links.examUrl, `ai-exam-${ex.id}`)}
                          className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          {copiedKey === `ai-exam-${ex.id}` ? '✓ Đã chép Thi' : 'Link Thi'}
                        </button>
                        <Link
                          to={links.studioRoute}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#16A34A] px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          <ExternalLink className="h-3.5 w-3.5" /> Mở bài
                        </Link>
                        <button
                          type="button"
                          onClick={async () => {
                            if (window.confirm(`Xóa bài tập "${ex.title}" khỏi hệ thống?`)) {
                              await api.deleteExercise(ex.id);
                              await onExerciseDeleted?.();
                            }
                          }}
                          className="rounded-xl border border-red-200 bg-white p-2 text-[#DC2626] hover:bg-red-50"
                          title="Xóa bài tập"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
