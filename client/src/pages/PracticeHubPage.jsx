import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Award,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Play,
  Presentation,
  Timer,
  UploadCloud,
} from 'lucide-react';
import { APP_COLORS, GRADES, LEVELS } from '@shared/constants.js';
import { api } from '../services/api.js';
import { isOfficeCustomExercise } from '../utils/exerciseLinks.js';

export default function PracticeHubPage() {
  const [searchParams] = useSearchParams();
  const [exercises, setExercises] = useState([]);
  const [appFilter, setAppFilter] = useState(searchParams.get('app') || 'all');
  const [gradeFilter, setGradeFilter] = useState(searchParams.get('grade') || 'all');
  const [levelFilter, setLevelFilter] = useState(searchParams.get('level') || 'all');
  const [aiOnly, setAiOnly] = useState(false);
  const [examMode, setExamMode] = useState(false);

  useEffect(() => {
    api.getExercises().then((data) => setExercises(data.exercises || []));
  }, []);

  const filtered = [...exercises]
    .filter((ex) => {
      if (appFilter !== 'all' && ex.app !== appFilter) return false;
      if (gradeFilter !== 'all' && Number(ex.grade) !== Number(gradeFilter)) return false;
      if (levelFilter !== 'all' && ex.level !== levelFilter) return false;
      if (aiOnly && !isOfficeCustomExercise(ex)) return false;
      return true;
    })
    .sort((a, b) => {
      const aC = isOfficeCustomExercise(a) ? 1 : 0;
      const bC = isOfficeCustomExercise(b) ? 1 : 0;
      if (aC !== bC) return bC - aC;
      return 0;
    });

  const AppIcon = ({ app }) => {
    if (app === 'word') return <FileText className="h-5 w-5" />;
    if (app === 'excel') return <FileSpreadsheet className="h-5 w-5" />;
    return <Presentation className="h-5 w-5" />;
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      {/* Header + Skillsbox Exam toggle */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Sân chơi Thực hành &amp; Thi thử chuẩn IC3 / MOS / ICDL
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Thực hành trực tiếp trên trình duyệt hoặc tải tệp mẫu (.docx, .xlsx, .pptx) về làm trên máy tính và nộp bài để hệ thống tự chấm 2 lớp!
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-1.5">
            <button
              onClick={() => setExamMode(false)}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                !examMode ? 'bg-[#185ABD] text-white shadow' : 'text-slate-600'
              }`}
            >
              Chế độ Luyện tập
            </button>
            <button
              onClick={() => setExamMode(true)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                examMode ? 'bg-[#C43E1C] text-white shadow' : 'text-slate-600'
              }`}
            >
              <Timer className="h-4 w-4" />
              Chế độ Thi thử (Skillsbox)
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="mt-5 flex flex-wrap gap-2.5 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: 'Tất cả' },
              { id: 'word', label: 'Word' },
              { id: 'excel', label: 'Excel' },
              { id: 'powerpoint', label: 'PowerPoint' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setAppFilter(t.id)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                  appFilter === t.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
          >
            <option value="all">Tất cả khối (6–9)</option>
            {GRADES.map((g) => (
              <option key={g} value={g}>
                Khối {g}
              </option>
            ))}
          </select>

          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
          >
              <option value="all">Mọi cấp độ</option>
            {LEVELS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setAiOnly((v) => !v)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
              aiOnly ? 'bg-[#185ABD] text-white shadow-sm' : 'bg-indigo-50 text-[#185ABD] hover:bg-indigo-100'
            }`}
          >
            {aiOnly ? '✓ Đang lọc Bài GV / AI' : '🤖 Bài GV / AI giao'}
          </button>
        </div>
      </div>

      {/* Exercise Cards Grid */}
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {filtered.map((ex) => {
          const c = APP_COLORS[ex.app];
          const lvlLabel = LEVELS.find((l) => l.id === ex.level)?.label || ex.level;
          const ext = ex.app === 'word' ? '.docx' : ex.app === 'excel' ? '.xlsx' : '.pptx';
          return (
            <div
              key={ex.id}
              className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-bold text-white"
                    style={{ backgroundColor: c.primary }}
                  >
                    <AppIcon app={ex.app} />
                    {c.short} • Lớp {ex.grade}
                  </span>
                  {ex.userStatus ? (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        ex.userStatus.passed ? 'bg-emerald-50 text-[#16A34A]' : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {ex.userStatus.bestScore}/10
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600">
                      <Award className="h-3.5 w-3.5" /> +{ex.xpReward} XP
                    </span>
                  )}
                </div>

                <h3 className="mt-3 font-display text-lg font-bold text-slate-900">{ex.title}</h3>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {ex.ppctRef && (
                    <span className="inline-block rounded-md bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-[#0B74B8]">
                      {ex.ppctRef}
                    </span>
                  )}
                  {isOfficeCustomExercise(ex) && (
                    <span className="inline-block rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-[#185ABD]">
                      🤖 GV / AI giao
                    </span>
                  )}
                </div>
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">{ex.description}</p>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500">
                  <span className="rounded-lg bg-slate-100 px-2 py-0.5">{lvlLabel}</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" /> {ex.durationMinutes} phút
                  </span>
                  <span>{ex.tasks?.length || 0} yêu cầu chấm</span>
                </div>
              </div>

              <div className="mt-5 space-y-2 border-t border-slate-100 pt-4">
                <Link
                  to={`/studio/${ex.id}${examMode ? '?exam=1' : ''}`}
                  className="flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-95"
                  style={{ backgroundColor: examMode ? '#C43E1C' : c.primary }}
                >
                  {examMode ? <Timer className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {examMode ? 'Bắt đầu Thi thử (Có đồng hồ)' : 'Mở Studio Thực hành'}
                </Link>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to={`/studio/${ex.id}?desktop=1&exam=1`}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-orange-200 bg-orange-50 py-2 text-[11px] font-bold text-[#C43E1C] hover:bg-orange-100"
                  >
                    <UploadCloud className="h-3.5 w-3.5" />
                    Mở Office máy tính
                  </Link>
                  <button
                    onClick={() => api.downloadStarterFile(ex.id, 'starter')}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 py-2 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Tải đề {ext}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
