import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Flag,
  FlaskConical,
  Laptop,
  Lightbulb,
  MonitorCheck,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Timer,
  UploadCloud,
  Wand2,
  X,
  XCircle,
} from 'lucide-react';
import { APP_COLORS } from '@shared/constants.js';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import WordStudio from '../components/studios/WordStudio.jsx';
import ExcelStudio from '../components/studios/ExcelStudio.jsx';
import PowerPointStudio from '../components/studios/PowerPointStudio.jsx';

export default function StudioWorkspacePage() {
  const { exerciseId } = useParams();
  const [searchParams] = useSearchParams();
  const { user, setUser } = useAuth();

  const [exercise, setExercise] = useState(null);
  const [workState, setWorkState] = useState(null);
  const [report, setReport] = useState(null);
  const [showReport, setShowReport] = useState(true);
  const [xpToast, setXpToast] = useState('');
  const [showHints, setShowHints] = useState(false);
  const [checkedTasks, setCheckedTasks] = useState({});
  const [flaggedTasks, setFlaggedTasks] = useState({});
  const [activeTaskIdx, setActiveTaskIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Skillsbox Exam timer & Workspace Mode ('studio' | 'icdl-desktop')
  const [isExamMode, setIsExamMode] = useState(searchParams.get('exam') === '1');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [practiceMode, setPracticeMode] = useState(
    searchParams.get('desktop') === '1' ? 'icdl-desktop' : 'studio'
  );

  // ICDL / MOS Desktop Agent state
  const [agentStatus, setAgentStatus] = useState(null);
  const [desktopSession, setDesktopSession] = useState(null);
  const [pollInfo, setPollInfo] = useState(null);
  const [lastHudSyncTs, setLastHudSyncTs] = useState(0);

  useEffect(() => {
    api.getDesktopAgentStatus().then(setAgentStatus);
  }, []);

  useEffect(() => {
    api.getExercises().then((data) => {
      const found = (data.exercises || []).find((e) => e.id === exerciseId) || data.exercises?.[0];
      if (found) {
        setExercise(found);
        setWorkState(JSON.parse(JSON.stringify(found.starterState)));
        setSecondsLeft((found.durationMinutes || 20) * 60);
        setReport(null);
        setShowReport(true);
        setXpToast('');
        setCheckedTasks({});
        setFlaggedTasks({});
        setActiveTaskIdx(0);
        setDesktopSession(null);
        setPollInfo(null);
      }
    });
  }, [exerciseId]);

  useEffect(() => {
    if (!isExamMode || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [isExamMode, secondsLeft]);

  // Poll desktop Office file modification time & HUD submission sync
  useEffect(() => {
    if (practiceMode !== 'icdl-desktop' || !exercise || !agentStatus?.available) return;
    let cancelled = false;
    const check = async () => {
      try {
        const info = await api.pollDesktopExamFile(exercise.id);
        if (!cancelled) {
          setPollInfo(info);
          if (info.hudCollectRequested) {
            handleCollectAndGradeDesktop(Boolean(info.hudDryRun));
          } else if (info.latestResult && info.latestResult.updatedAt > lastHudSyncTs) {
            setLastHudSyncTs(info.latestResult.updatedAt);
            setReport(info.latestResult.report);
            setShowReport(true);
            if (info.latestResult.parsedState) setWorkState(info.latestResult.parsedState);
            if (info.latestResult.user) setUser(info.latestResult.user);
            if (!info.latestResult.dryRun) {
              setXpToast(
                info.latestResult.xpEarned > 0
                  ? `Đã chấm từ Thanh đề thi ICDL/MOS! +${info.latestResult.xpEarned} XP!`
                  : `Đã đồng bộ kết quả chấm từ Thanh đề thi ICDL/MOS (${info.latestResult.report.totalScore}/10)!`
              );
            }
          }
        }
      } catch {
        // ignore poll error
      }
    };
    check();
    const id = setInterval(check, 2000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [practiceMode, exercise, agentStatus?.available, lastHudSyncTs, setUser]);

  if (!exercise || !workState) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-slate-500">
        Đang tải Workspace thực hành...
      </div>
    );
  }

  const appTheme = APP_COLORS[exercise.app] || APP_COLORS.word;
  const ext = exercise.app === 'word' ? '.docx' : exercise.app === 'excel' ? '.xlsx' : '.pptx';
  const installedAppName = agentStatus?.names?.[exercise.app] || `Microsoft ${appTheme.short}`;
  const tasks = exercise.tasks || [];
  const completedCount = tasks.filter((_, i) => checkedTasks[i]).length;
  const hasDesktopSavedUpdate =
    Boolean(desktopSession && pollInfo?.exists && pollInfo.lastModifiedMs > desktopSession.lastModifiedMs + 500);

  const formatClock = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleGrade = async (dryRun = false) => {
    setBusy(true);
    setError('');
    setXpToast('');
    try {
      const res = await api.gradeStudio(exercise.id, {
        state: workState,
        dryRun,
        mode: isExamMode ? 'exam' : 'studio',
      });
      setReport(res.report);
      setShowReport(true);
      if (res.user) setUser(res.user);
      if (!dryRun) {
        if (res.xpEarned > 0) setXpToast(`Chúc mừng! Bạn vừa nhận +${res.xpEarned} XP!`);
        else if (!user) setXpToast('Đã chấm điểm! Đăng nhập để lưu điểm vào bảng điểm cá nhân.');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleUploadFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError('');
    setXpToast('');
    try {
      const res = await api.gradeUpload(exercise.id, file);
      setReport(res.report);
      setShowReport(true);
      if (res.parsedState) setWorkState(res.parsedState);
      if (res.user) setUser(res.user);
      if (res.xpEarned > 0) setXpToast(`Đã chấm tệp "${res.fileName}"! +${res.xpEarned} XP!`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleLaunchDesktopOffice = async (reset = false) => {
    setBusy(true);
    setError('');
    try {
      const info = await api.launchDesktopOffice(exercise.id, { reset, launchHud: true, exercise });
      setDesktopSession(info);
      setIsExamMode(true);
      setXpToast(
        info.hudLaunched
          ? `Đã mở ${info.appLabel} ở phía dưới & Thanh Đề thi Skillsbox ở phía trên!`
          : `Đã mở ${info.appLabel} với tệp ${info.fileName}!`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleOpenHudOnly = async () => {
    try {
      await api.launchDesktopHudOnly(exercise.id);
      setXpToast('Đã bật lại Thanh Đề thi ICDL/MOS ghim ở phía trên màn hình!');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRecheckAgent = async () => {
    const status = await api.getDesktopAgentStatus();
    setAgentStatus(status);
    if (status?.available) {
      setError('');
      setXpToast(`Đã kết nối thành công với OfficeEdu Local Agent (${status.names?.[exercise.app] || 'Windows'})!`);
    } else {
      setError('Vẫn chưa thấy Local Agent chạy ở http://localhost:3001 trên máy tính. Hãy chạy start.bat trên máy Windows rồi bấm Kiểm tra lại, hoặc chuyển sang Web Studio / Tải đề & Nộp file.');
    }
  };

  const handleCollectAndGradeDesktop = async (dryRun = false) => {
    setBusy(true);
    setError('');
    setXpToast('');
    try {
      const res = await api.collectAndGradeDesktopExam(exercise.id, { dryRun, exercise });
      setReport(res.report);
      setShowReport(true);
      if (res.parsedState) setWorkState(res.parsedState);
      if (res.user) setUser(res.user);
      if (!dryRun) {
        setXpToast(
          res.xpEarned > 0
            ? `Đã thu bài từ ${res.fileName} & chấm xong! +${res.xpEarned} XP!`
            : `Đã thu bài từ tệp ${res.fileName} trên máy và hoàn tất chấm điểm 2 lớp!`
        );
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1460px] space-y-3 px-3 py-3 sm:px-5">
      {/* =================================================================
          PHẦN TRÊN (TOP DOCK KIỂU SKILLSBOX / ICDL / MOS): ĐỀ BÀI & THANH TIẾN ĐỘ
         ================================================================= */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* Top Row: Title + Timer + Mode Switch + Action Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <Link
              to="/thuc-hanh"
              className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
              title="Quay lại danh sách bài tập"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-display text-sm font-bold text-[#0B74B8]">OfficeEdu | Skillsbox</span>
                <span
                  className="rounded-md px-2 py-0.5 text-[11px] font-bold text-white"
                  style={{ backgroundColor: appTheme.primary }}
                >
                  {appTheme.short} • Lớp {exercise.grade}
                </span>
                {exercise.ppctRef && (
                  <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-[#0B74B8]">
                    {exercise.ppctRef}
                  </span>
                )}
                <button
                  onClick={() => setIsExamMode(!isExamMode)}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    isExamMode ? 'bg-[#C43E1C] text-white' : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  <Timer className="h-3 w-3" />
                  {isExamMode ? formatClock(secondsLeft) : 'Bật đồng hồ'}
                </button>
              </div>
              <h1 className="font-display text-base font-bold text-slate-900">{exercise.title}</h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Mode Switcher */}
            <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
              <button
                onClick={() => setPracticeMode('studio')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  practiceMode === 'studio' ? 'bg-[#185ABD] text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Laptop className="h-3.5 w-3.5" />
                Web Studio (Ở dưới)
              </button>
              <button
                onClick={() => setPracticeMode('icdl-desktop')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  practiceMode === 'icdl-desktop' ? 'bg-[#C43E1C] text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <MonitorCheck className="h-3.5 w-3.5" />
                Thi ICDL/MOS (Mở Office máy tính)
              </button>
            </div>

            {practiceMode === 'studio' && (
              <>
                <button
                  onClick={() => {
                    setWorkState(JSON.parse(JSON.stringify(exercise.starterState)));
                    setReport(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Làm lại
                </button>
                <button
                  onClick={() => {
                    setWorkState(JSON.parse(JSON.stringify(exercise.solutionState)));
                    setReport(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-purple-200 bg-purple-50 px-2.5 py-1.5 text-xs font-bold text-purple-700 hover:bg-purple-100"
                >
                  <Wand2 className="h-3.5 w-3.5" /> Nạp lời giải mẫu
                </button>
              </>
            )}
          </div>
        </div>

        {/* Middle Row: Current Question Prompt + Hints + Upload Fallback */}
        <div className="px-4 py-3">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                <span>Câu {activeTaskIdx + 1} / {tasks.length}</span>
                <span>•</span>
                <span className="text-[#16A34A]">Tiến độ tự đánh dấu: {completedCount}/{tasks.length}</span>
                <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-[#16A34A] transition-all"
                    style={{ width: `${tasks.length ? (completedCount / tasks.length) * 100 : 0}%` }}
                  />
                </div>
              </div>
              <p className="mt-1.5 text-sm font-semibold leading-relaxed text-slate-900 sm:text-[15px]">
                {tasks[activeTaskIdx] || exercise.description}
              </p>
              {showHints && (
                <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <strong>Gợi ý:</strong> {(exercise.hints || []).join(' • ')}
                </div>
              )}
            </div>

            {/* Quick File Upload / Starter Download */}
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                onClick={() => api.downloadStarterFile(exercise.id, 'starter')}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5" /> Tải đề {ext}
              </button>
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#185ABD] hover:bg-blue-100">
                <UploadCloud className="h-3.5 w-3.5" />
                Nộp file {ext}
                <input type="file" accept={ext} onChange={handleUploadFile} className="hidden" />
              </label>
            </div>
          </div>
        </div>

        {/* Bottom Skillsbox Pagination & Grade Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-2">
          {/* Question Number Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setActiveTaskIdx((i) => Math.max(0, i - 1))}
              disabled={activeTaskIdx === 0}
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
              title="Câu trước"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            {tasks.map((_, idx) => {
              const isCur = idx === activeTaskIdx;
              const isDone = Boolean(checkedTasks[idx]);
              const isFlag = Boolean(flaggedTasks[idx]);
              let cls = 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100';
              if (isCur) cls = 'border-[#0B74B8] bg-[#0B74B8] text-white shadow-sm';
              else if (isFlag) cls = 'border-amber-400 bg-amber-100 text-amber-900';
              else if (isDone) cls = 'border-emerald-300 bg-emerald-50 text-[#16A34A]';
              return (
                <button
                  key={idx}
                  onClick={() => setActiveTaskIdx(idx)}
                  className={`h-8 min-w-[34px] rounded-lg border px-2 text-xs font-bold transition ${cls}`}
                >
                  {idx + 1}
                </button>
              );
            })}
            <button
              onClick={() => setActiveTaskIdx((i) => Math.min(tasks.length - 1, i + 1))}
              disabled={activeTaskIdx >= tasks.length - 1}
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
              title="Câu tiếp"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            <label className="ml-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-xs font-bold text-[#16A34A]">
              <input
                type="checkbox"
                checked={Boolean(checkedTasks[activeTaskIdx])}
                onChange={() =>
                  setCheckedTasks({ ...checkedTasks, [activeTaskIdx]: !checkedTasks[activeTaskIdx] })
                }
                className="accent-[#16A34A]"
              />
              Đã làm câu này
            </label>
          </div>

          {/* Right: Hint, Flag, DryRun, Final Grade */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowHints(!showHints)}
              className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100"
            >
              <Lightbulb className="h-3.5 w-3.5" /> Gợi ý
            </button>
            <button
              onClick={() =>
                setFlaggedTasks({ ...flaggedTasks, [activeTaskIdx]: !flaggedTasks[activeTaskIdx] })
              }
              className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                flaggedTasks[activeTaskIdx]
                  ? 'border-amber-400 bg-amber-100 text-amber-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Flag className="h-3.5 w-3.5" /> Đánh dấu
            </button>

            {practiceMode === 'studio' ? (
              <>
                <button
                  onClick={() => handleGrade(true)}
                  disabled={busy}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
                >
                  <FlaskConical className="h-3.5 w-3.5 text-[#185ABD]" /> Chạy kiểm tra thử
                </button>
                <button
                  onClick={() => handleGrade(false)}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B74B8] px-4 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-[#085D94] disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" /> Nộp bài &amp; Chấm điểm
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => handleCollectAndGradeDesktop(true)}
                  disabled={busy || !pollInfo?.exists}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-40"
                >
                  <FlaskConical className="h-3.5 w-3.5 text-[#185ABD]" /> Kiểm tra thử file trên máy
                </button>
                <button
                  onClick={() => handleCollectAndGradeDesktop(false)}
                  disabled={busy || !pollInfo?.exists}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-4 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" /> Thu bài từ Office &amp; Chấm điểm ngay
                </button>
              </>
            )}
          </div>
        </div>

        {/* Notices */}
        {error && (
          <div className="border-t border-red-200 bg-red-50 px-4 py-2 text-xs font-bold text-[#DC2626]">
            {error}
          </div>
        )}
        {xpToast && (
          <div className="flex items-center gap-1.5 border-t border-amber-200 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-800">
            <Sparkles className="h-4 w-4 text-[#FFAB19]" /> {xpToast}
          </div>
        )}
      </section>

      {/* Auto-Grader Detailed Report Banner (collapsible) */}
      {report && showReport && (
        <section
          className={`rounded-2xl border-2 bg-white p-4 shadow-md ${
            report.passed ? 'border-[#16A34A]' : 'border-[#DC2626]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`rounded-xl px-3.5 py-1 text-sm font-extrabold text-white ${
                  report.passed ? 'bg-[#16A34A]' : 'bg-[#DC2626]'
                }`}
              >
                Kết quả Chấm 2 lớp: {report.totalScore} / 10
              </span>
              <span className="text-xs font-bold text-slate-700">{report.summary}</span>
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-[#185ABD]">
                Lớp 1 (Cấu trúc 30%): {report.layer1Score}/3
              </span>
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-[#107C41]">
                Lớp 2 (Kết quả 70%): {report.layer2Score}/7
              </span>
            </div>
            <button
              onClick={() => setShowReport(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              title="Thu gọn bảng điểm"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {report.criteria.map((c) => (
              <div
                key={c.id}
                className={`rounded-xl border p-2.5 text-xs ${
                  c.passed ? 'border-emerald-200 bg-emerald-50/50' : 'border-red-200 bg-red-50/60'
                }`}
              >
                <div className="flex items-start gap-1.5 font-bold">
                  {c.passed ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                  ) : (
                    <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
                  )}
                  <span className={c.passed ? 'text-emerald-900' : 'text-red-900'}>
                    [Lớp {c.layer}] {c.title}
                  </span>
                </div>
                <p className="mt-1 pl-5 text-[11px] text-slate-600">{c.hint}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* =================================================================
          PHẦN DƯỚI (FULL-WIDTH WORKSPACE): THỰC HÀNH WORD / EXCEL / POWERPOINT
         ================================================================= */}
      <main className="w-full">
        {practiceMode === 'studio' ? (
          <>
            {exercise.app === 'word' && <WordStudio state={workState} onChange={setWorkState} />}
            {exercise.app === 'excel' && <ExcelStudio state={workState} onChange={setWorkState} />}
            {exercise.app === 'powerpoint' && <PowerPointStudio state={workState} onChange={setWorkState} />}
          </>
        ) : (
          <div className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            {/* Skillsbox System Requirements Check Header */}
            <div className="overflow-hidden rounded-2xl border border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0B74B8] px-5 py-3 text-white">
                <div className="flex items-center gap-2.5">
                  <MonitorCheck className="h-5 w-5" />
                  <div>
                    <div className="font-display text-base font-bold">
                      OfficeEdu | Skillsbox — Kiểm tra Hệ thống Thi ICDL / MOS
                    </div>
                    <div className="text-[11px] text-sky-100">
                      Chia đôi màn hình tự động: Thanh đề thi Skillsbox ở trên + Cửa sổ {installedAppName} thật ở dưới
                    </div>
                  </div>
                </div>
                <span
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                    agentStatus?.available ? 'bg-emerald-500 text-white' : 'bg-amber-400 text-slate-900'
                  }`}
                >
                  {agentStatus?.available ? 'Sẵn sàng thi thật' : 'Chế độ Web tĩnh'}
                </span>
              </div>

              <div className="divide-y divide-slate-100 bg-white px-5 py-2 text-xs">
                {[
                  {
                    label: 'Hệ điều hành (Operating System)',
                    val: agentStatus?.isWindows || navigator.userAgent.includes('Windows') ? 'Windows' : navigator.platform || 'Web',
                    ok: Boolean(agentStatus?.isWindows || navigator.userAgent.includes('Windows')),
                  },
                  {
                    label: 'Độ phân giải màn hình (Resolution)',
                    val: `${window.screen.width} × ${window.screen.height}`,
                    ok: true,
                  },
                  {
                    label: 'Trình duyệt (Browser)',
                    val: navigator.userAgent.includes('Edg') ? 'Microsoft Edge' : 'Google Chrome / Modern Browser',
                    ok: true,
                  },
                  {
                    label: 'Thanh Đề thi ghim nổi (Local Agent & WinForms HUD)',
                    val: agentStatus?.hudSupported
                      ? 'Đã kết nối Local Agent (Always-on-Top + Win32 Snap)'
                      : 'Chưa bật Local Agent trên máy (cổng 3001)',
                    ok: Boolean(agentStatus?.hudSupported),
                  },
                  {
                    label: `Ứng dụng Microsoft Office (${appTheme.short})`,
                    val: agentStatus?.apps?.[exercise.app]
                      ? `${installedAppName} (1/1)`
                      : agentStatus?.available
                      ? `Chưa tìm thấy ${appTheme.short} trên máy này (dùng Web Studio hoặc Tải đề)`
                      : 'Cần bật Local Agent (start.bat) để gọi trực tiếp',
                    ok: Boolean(agentStatus?.apps?.[exercise.app]),
                  },
                ].map((row, idx) => (
                  <div key={idx} className="flex items-center justify-between py-2">
                    <span className="font-semibold text-slate-700">{row.label}</span>
                    <div className="flex items-center gap-4">
                      <span className="text-slate-500">{row.val}</span>
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-bold text-white ${
                          row.ok ? 'bg-[#047857]' : 'bg-amber-500'
                        }`}
                      >
                        {row.ok ? 'OK' : agentStatus?.available ? 'KHÔNG CÓ' : 'CHỜ AGENT'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {!agentStatus?.available && (
                <div className="border-t border-amber-200 bg-amber-50/80 px-5 py-3 text-xs text-amber-950">
                  <div className="font-bold">
                    Bạn đang mở từ web công khai ({window.location.hostname}) — Để web mở được Microsoft Office trên máy tính bất kỳ:
                  </div>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[11px]">
                    <li>
                      <strong>Cách 1 (Thi gọi Word/Excel/PowerPoint thật trên mọi máy Windows — không cần cài Node.js):</strong> Tải bộ công cụ gọn nhẹ <strong>OfficeEdu-Local-Agent.zip</strong> bên dưới, giải nén và nháy đúp <code className="rounded bg-white px-1 font-mono font-bold">Chay-OfficeEdu-Agent.bat</code>, sau đó bấm <strong>Kiểm tra lại kết nối</strong> (nếu Chrome hỏi quyền truy cập mạng cục bộ, bấm <strong>Allow</strong>).
                    </li>
                    <li>
                      <strong>Cách 2 (Không cần chạy Agent):</strong> Bấm <strong>Tải đề {ext}</strong> ở thanh trên để làm trên Office máy bạn rồi bấm <strong>Nộp file {ext}</strong>, hoặc bấm <strong>Mở Web Studio</strong> để làm trực tiếp trên trình duyệt!
                    </li>
                  </ul>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <a
                      href="./OfficeEdu-Local-Agent.zip"
                      download="OfficeEdu-Local-Agent.zip"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Tải OfficeEdu-Local-Agent.zip (Cho mọi máy Windows)
                    </a>
                    <button
                      onClick={handleRecheckAgent}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B74B8] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#085D94]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Kiểm tra lại kết nối Local Agent
                    </button>
                    <button
                      onClick={() => setPracticeMode('studio')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#185ABD] bg-white px-3.5 py-1.5 text-xs font-bold text-[#185ABD] hover:bg-blue-50"
                    >
                      <Laptop className="h-3.5 w-3.5" />
                      Mở Web Studio làm luôn trên trình duyệt
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => handleLaunchDesktopOffice(false)}
                    disabled={busy || !agentStatus?.available}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0B74B8] px-5 py-2.5 text-xs font-bold text-white shadow transition hover:bg-[#085D94] disabled:opacity-50"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Tiếp tục &amp; Mở {appTheme.short} + Thanh Skillsbox (Continue)
                  </button>
                  <button
                    onClick={() => handleLaunchDesktopOffice(true)}
                    disabled={busy || !agentStatus?.available}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Tạo lại đề gốc
                  </button>
                  {pollInfo?.exists && agentStatus?.hudSupported && (
                    <button
                      onClick={handleOpenHudOnly}
                      className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-bold text-[#0B74B8] hover:bg-sky-100"
                    >
                      <MonitorCheck className="h-3.5 w-3.5" />
                      Bật lại Thanh Skillsbox ở trên
                    </button>
                  )}
                </div>

                {pollInfo?.exists && (
                  <div className="text-xs font-semibold text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#0B74B8]" />
                      {hasDesktopSavedUpdate
                        ? `✓ Đã lưu lúc ${new Date(pollInfo.lastModifiedMs).toLocaleTimeString('vi-VN')}`
                        : `Đang theo dõi ${pollInfo.fileName}`}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {desktopSession?.filePath && (
              <div className="rounded-2xl border border-blue-100 bg-blue-50/50 px-4 py-3 text-xs text-slate-600">
                <strong>Tệp bài thi đang mở:</strong>{' '}
                <code className="font-mono text-[#185ABD]">{desktopSession.filePath}</code>
                <span className="ml-2 text-slate-500">
                  — Thanh đề thi Skillsbox ở cạnh trên màn hình đã tự động căn chỉnh cửa sổ {appTheme.short} ngay bên dưới! Hãy bấm <strong>Answer (Chấm)</strong> hoặc <strong>Kết thúc thi</strong> ngay trên thanh đó.
                </span>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
