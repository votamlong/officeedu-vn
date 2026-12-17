import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  HelpCircle,
  Keyboard,
  Layers,
  ListChecks,
  Sparkles,
  Target,
  XCircle,
} from 'lucide-react';
import { APP_COLORS, GRADES, ICDL_PPCT_MODULES, LEVELS } from '@shared/constants.js';
import { PPCT_MODULES_DETAIL } from '@shared/ppctPeriods.js';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function TheoryPage() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [lessons, setLessons] = useState([]);
  const [selectedLesson, setSelectedLesson] = useState(null);
  const [appFilter, setAppFilter] = useState(searchParams.get('app') || 'all');
  const [gradeFilter, setGradeFilter] = useState(searchParams.get('grade') || 'all');
  const [levelFilter, setLevelFilter] = useState(searchParams.get('level') || 'all');

  const [activeRibbonIdx, setActiveRibbonIdx] = useState(0);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [xpNotice, setXpNotice] = useState('');
  const [showPpctTable, setShowPpctTable] = useState(false);
  const [activePpctId, setActivePpctId] = useState(PPCT_MODULES_DETAIL[0].id);

  useEffect(() => {
    api.getLessons().then((data) => {
      setLessons(data.lessons || []);
      const paramId = searchParams.get('lesson');
      const initial =
        (paramId && data.lessons.find((l) => l.id === paramId)) || data.lessons[0] || null;
      setSelectedLesson(initial);
    });
  }, [searchParams]);

  const filtered = lessons.filter((l) => {
    if (appFilter !== 'all' && l.app !== appFilter) return false;
    if (gradeFilter !== 'all' && Number(l.grade) !== Number(gradeFilter)) return false;
    if (levelFilter !== 'all' && l.level !== levelFilter) return false;
    return true;
  });

  const selectLesson = (lesson) => {
    setSelectedLesson(lesson);
    setActiveRibbonIdx(0);
    setQuizAnswers({});
    setQuizSubmitted(false);
    setXpNotice('');
  };

  const handleSubmitQuiz = async () => {
    if (!selectedLesson) return;
    setQuizSubmitted(true);
    let correct = 0;
    selectedLesson.quiz.forEach((q, idx) => {
      if (quizAnswers[idx] === q.correctIndex) correct++;
    });

    if (user) {
      try {
        const res = await api.completeLesson(selectedLesson.id, {
          quizScore: correct,
          quizTotal: selectedLesson.quiz.length,
        });
        if (res.user) setUser(res.user);
        setXpNotice(
          res.xpAwarded > 0
            ? `Hoàn thành bài học! Bạn nhận được +${res.xpAwarded} XP.`
            : 'Đã lưu kết quả trắc nghiệm!'
        );
        setLessons((prev) =>
          prev.map((l) =>
            l.id === selectedLesson.id
              ? { ...l, completion: { quizScore: correct, quizTotal: selectedLesson.quiz.length } }
              : l
          )
        );
      } catch (err) {
        setXpNotice(err.message);
      }
    } else {
      setXpNotice('Hãy đăng nhập để lưu tiến độ và nhận điểm XP!');
    }
  };

  const appTheme = selectedLesson ? (APP_COLORS[selectedLesson.app] || APP_COLORS.essentials) : APP_COLORS.word;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      {/* Header & Filters */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Khu vực Học Lý thuyết từ A–Z (Chuẩn PPCT ICDL K6–K9)</h1>
          <p className="text-xs text-slate-500">
            {lessons.length} chuyên đề bám sát PPCT ICDL Digital Student (Lớp 6: CE &amp; OE; Lớp 7: Word &amp; PPT; Lớp 8: Excel 70 tiết; Lớp 9: IC3/MOS)
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={appFilter}
            onChange={(e) => setAppFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
          >
            <option value="all">Tất cả mô-đun</option>
            <option value="essentials">K6: CNTT &amp; Mạng trực tuyến (ICDL)</option>
            <option value="word">Microsoft Word (Documents)</option>
            <option value="excel">Microsoft Excel (Spreadsheets)</option>
            <option value="powerpoint">Microsoft PowerPoint (Presentations)</option>
          </select>
          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
          >
            <option value="all">Tất cả khối lớp</option>
            {GRADES.map((g) => (
              <option key={g} value={g}>
                Khối lớp {g}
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
        </div>
      </div>

      {/* PPCT Quick Module Strip */}
      <div className="mb-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
        {ICDL_PPCT_MODULES.map((m) => (
          <button
            key={m.code}
            onClick={() => {
              setGradeFilter(String(m.grade));
              setAppFilter(m.app);
              const modMatch = PPCT_MODULES_DETAIL.find(
                (pm) => pm.grade === m.grade && pm.app === m.app && pm.title.includes(m.code === 'CE' ? 'CNTT&TT' : m.code === 'OE' ? 'Mạng' : m.code === 'DOC' ? 'Văn bản' : m.code === 'PPT' ? 'Trình chiếu' : 'Bảng tính')
              );
              if (modMatch) setActivePpctId(modMatch.id);
            }}
            className="rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-sm transition hover:border-[#0B74B8]"
          >
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="rounded bg-[#0B74B8]/10 px-2 py-0.5 text-[#0B74B8]">Lớp {m.grade} • {m.code}</span>
              <span className="text-slate-400">{m.totalPeriods} tiết</span>
            </div>
            <div className="mt-1.5 line-clamp-1 font-display text-xs font-bold text-slate-900">{m.name}</div>
            <div className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">{m.topics}</div>
          </button>
        ))}
      </div>

      {/* Expandable Tiết-by-Tiết PPCT Schedule */}
      <div className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <button
          onClick={() => setShowPpctTable(!showPpctTable)}
          className="flex w-full items-center justify-between bg-sky-50/70 px-4 py-2.5 text-left text-xs font-bold text-[#0B74B8] hover:bg-sky-50"
        >
          <span>
            📅 Tra cứu Phân phối Chương trình chi tiết theo từng Tiết (K6: CE &amp; OE • K7: Documents &amp; Presentations • K8: Spreadsheets 70 tiết)
          </span>
          <span>{showPpctTable ? 'Thu gọn ▲' : 'Mở bảng từng Tiết ▼'}</span>
        </button>

        {showPpctTable && (
          <div className="border-t border-slate-200 p-4">
            <div className="mb-3 flex flex-wrap gap-1.5">
              {PPCT_MODULES_DETAIL.map((pm) => (
                <button
                  key={pm.id}
                  onClick={() => setActivePpctId(pm.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    activePpctId === pm.id ? 'bg-[#0B74B8] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {pm.title}
                </button>
              ))}
            </div>

            {(() => {
              const activeMod = PPCT_MODULES_DETAIL.find((pm) => pm.id === activePpctId) || PPCT_MODULES_DETAIL[0];
              return (
                <div className="max-h-80 overflow-y-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-100 font-bold text-slate-700">
                      <tr>
                        <th className="px-3 py-2 w-24">Tiết</th>
                        <th className="px-3 py-2">Nội dung PPCT</th>
                        <th className="px-3 py-2">Kiến thức – Kỹ năng đầu ra</th>
                        <th className="px-3 py-2 w-44 text-right">Học &amp; Thực hành</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeMod.periods.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-bold text-[#0B74B8]">{row.period}</td>
                          <td className="px-3 py-2 font-semibold text-slate-900">{row.topic}</td>
                          <td className="px-3 py-2 text-slate-600">{row.outcome}</td>
                          <td className="px-3 py-2 text-right">
                            <div className="inline-flex gap-1.5">
                              {row.lessonId && (
                                <button
                                  onClick={() => {
                                    const found = lessons.find((l) => l.id === row.lessonId);
                                    if (found) {
                                      selectLesson(found);
                                      setShowPpctTable(false);
                                    }
                                  }}
                                  className="rounded-lg bg-blue-50 px-2 py-1 text-[11px] font-bold text-[#185ABD] hover:bg-blue-100"
                                >
                                  Lý thuyết &amp; Quiz
                                </button>
                              )}
                              {row.exerciseId && (
                                <button
                                  onClick={() => navigate(`/studio/${row.exerciseId}`)}
                                  className="rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-bold text-[#107C41] hover:bg-emerald-100"
                                >
                                  Thực hành
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })()}
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left lesson list */}
        <aside className="space-y-2.5 lg:col-span-4">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
              Không có bài học nào khớp bộ lọc hiện tại.
            </div>
          ) : (
            filtered.map((lesson) => {
              const c = APP_COLORS[lesson.app] || APP_COLORS.essentials;
              const active = selectedLesson?.id === lesson.id;
              return (
                <button
                  key={lesson.id}
                  onClick={() => selectLesson(lesson)}
                  className={`w-full rounded-2xl border p-3.5 text-left transition ${
                    active
                      ? 'border-[#185ABD] bg-white shadow-md ring-2 ring-[#185ABD]/15'
                      : 'border-slate-200 bg-white/80 hover:border-slate-300 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="rounded-lg px-2 py-0.5 text-[10px] font-bold text-white"
                      style={{ backgroundColor: c.primary }}
                    >
                      {c.short} • Lớp {lesson.grade}
                    </span>
                    {lesson.completion ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#16A34A]">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Đã học
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-amber-600">+{lesson.xpReward} XP</span>
                    )}
                  </div>
                  <h3 className="mt-2 font-display text-sm font-bold text-slate-900">{lesson.title}</h3>
                  {lesson.ppctRef && (
                    <div className="mt-1 text-[10px] font-semibold text-[#0B74B8]">{lesson.ppctRef}</div>
                  )}
                  <div className="mt-1.5 flex items-center gap-3 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" /> {lesson.durationMinutes} phút
                    </span>
                    <span>{LEVELS.find((lv) => lv.id === lesson.level)?.label}</span>
                  </div>
                </button>
              );
            })
          )}
        </aside>

        {/* Right lesson content */}
        <main className="lg:col-span-8">
          {selectedLesson ? (
            <div className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              {/* Banner */}
              <div
                className="rounded-2xl p-5 text-white"
                style={{ backgroundColor: appTheme.primary }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-white/90">
                  <span>
                    {appTheme.name} • Lớp {selectedLesson.grade} •{' '}
                    {LEVELS.find((lv) => lv.id === selectedLesson.level)?.label}
                  </span>
                  <span className="rounded-full bg-white/20 px-2.5 py-0.5 font-mono text-[11px]">
                    {selectedLesson.folderId}
                  </span>
                </div>
                <h2 className="mt-2 font-display text-2xl font-bold">{selectedLesson.title}</h2>
              </div>

              {/* 1. Objectives */}
              <section className="space-y-2.5">
                <h3 className="flex items-center gap-2 font-display text-lg font-bold text-slate-900">
                  <Target className="h-5 w-5 text-[#185ABD]" />
                  1. Mục tiêu bài học
                </h3>
                <ul className="space-y-1.5 rounded-2xl bg-slate-50 p-4 text-sm text-slate-700">
                  {selectedLesson.objectives.map((obj, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
                      <span>{obj}</span>
                    </li>
                  ))}
                </ul>
              </section>

              {/* 2. Interactive Ribbon Visualizer */}
              <section className="space-y-3">
                <h3 className="flex items-center gap-2 font-display text-lg font-bold text-slate-900">
                  <Layers className="h-5 w-5 text-[#C43E1C]" />
                  2. Minh họa Thanh công cụ Ribbon &amp; Nút lệnh trực quan
                </h3>
                <div className="overflow-hidden rounded-2xl border border-slate-200">
                  <div className="flex flex-wrap gap-1 border-b border-slate-200 bg-slate-100 px-3 pt-2">
                    {selectedLesson.ribbonVisual.map((rb, idx) => (
                      <button
                        key={idx}
                        onClick={() => setActiveRibbonIdx(idx)}
                        className={`rounded-t-xl px-4 py-2 text-xs font-bold transition ${
                          activeRibbonIdx === idx
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:bg-white/60'
                        }`}
                      >
                        Tab {rb.tab} ({rb.group})
                      </button>
                    ))}
                  </div>
                  {selectedLesson.ribbonVisual[activeRibbonIdx] && (
                    <div className="bg-white p-4">
                      <div className="mb-2 text-xs font-semibold text-slate-500">
                        Nhóm lệnh: {selectedLesson.ribbonVisual[activeRibbonIdx].group}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {selectedLesson.ribbonVisual[activeRibbonIdx].commands.map((cmd, cIdx) => (
                          <span
                            key={cIdx}
                            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold shadow-sm"
                            style={{
                              borderColor: appTheme.border,
                              backgroundColor: appTheme.light,
                              color: appTheme.dark,
                            }}
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            {cmd}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* 3. Shortcuts / Formulas table */}
              <section className="space-y-3">
                <h3 className="flex items-center gap-2 font-display text-lg font-bold text-slate-900">
                  <Keyboard className="h-5 w-5 text-[#107C41]" />
                  3. Bảng Phím tắt &amp; Cú pháp hàm trọng tâm
                </h3>
                <div className="overflow-hidden rounded-2xl border border-slate-200">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-bold text-slate-600">
                      <tr>
                        <th className="px-4 py-2.5">Phím tắt / Cú pháp</th>
                        <th className="px-4 py-2.5">Ý nghĩa &amp; Công dụng</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedLesson.shortcuts.map((sc, idx) => (
                        <tr key={idx}>
                          <td className="px-4 py-2.5 font-mono text-xs font-bold text-[#185ABD]">
                            <span className="rounded-lg bg-blue-50 px-2 py-1">{sc.key}</span>
                          </td>
                          <td className="px-4 py-2.5 text-slate-700">{sc.desc}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* 4. Step-by-step */}
              <section className="space-y-3">
                <h3 className="flex items-center gap-2 font-display text-lg font-bold text-slate-900">
                  <ListChecks className="h-5 w-5 text-[#185ABD]" />
                  4. Hướng dẫn thực hiện từng bước (Step-by-step)
                </h3>
                <div className="space-y-2">
                  {selectedLesson.steps.map((st, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-3.5 text-sm text-slate-700"
                    >
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                        style={{ backgroundColor: appTheme.primary }}
                      >
                        {idx + 1}
                      </span>
                      <span>{st}</span>
                    </div>
                  ))}
                </div>
              </section>

              {/* 5. Quick Quiz */}
              <section className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50/40 p-5">
                <h3 className="flex items-center gap-2 font-display text-lg font-bold text-slate-900">
                  <HelpCircle className="h-5 w-5 text-[#FFAB19]" />
                  5. Trắc nghiệm nhanh cuối bài
                </h3>
                <div className="space-y-4">
                  {selectedLesson.quiz.map((q, qIdx) => (
                    <div key={qIdx} className="rounded-2xl bg-white p-4 shadow-sm">
                      <p className="text-sm font-bold text-slate-900">
                        Câu {qIdx + 1}: {q.question}
                      </p>
                      <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                        {q.options.map((opt, oIdx) => {
                          const selected = quizAnswers[qIdx] === oIdx;
                          const isCorrect = oIdx === q.correctIndex;
                          let cls = 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100';
                          if (quizSubmitted) {
                            if (isCorrect) cls = 'border-[#16A34A] bg-emerald-50 text-emerald-900 font-bold';
                            else if (selected && !isCorrect) cls = 'border-[#DC2626] bg-red-50 text-red-900';
                          } else if (selected) {
                            cls = 'border-[#185ABD] bg-blue-50 text-[#185ABD] font-bold';
                          }
                          return (
                            <button
                              key={oIdx}
                              onClick={() => !quizSubmitted && setQuizAnswers({ ...quizAnswers, [qIdx]: oIdx })}
                              className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${cls}`}
                            >
                              <span>{opt}</span>
                              {quizSubmitted && isCorrect && <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />}
                              {quizSubmitted && selected && !isCorrect && <XCircle className="h-4 w-4 text-[#DC2626]" />}
                            </button>
                          );
                        })}
                      </div>
                      {quizSubmitted && (
                        <p className="mt-2.5 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                          <span className="font-bold text-slate-800">Giải thích:</span> {q.explanation}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                {xpNotice && (
                  <div className="rounded-xl bg-emerald-50 px-4 py-2.5 text-xs font-bold text-[#16A34A]">
                    {xpNotice}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    onClick={handleSubmitQuiz}
                    className="rounded-xl bg-[#FFAB19] px-5 py-2.5 text-sm font-bold text-slate-900 shadow-sm hover:bg-amber-400"
                  >
                    Kiểm tra đáp án &amp; Lưu tiến độ
                  </button>
                  {selectedLesson.relatedExerciseId && (
                    <button
                      onClick={() => navigate(`/studio/${selectedLesson.relatedExerciseId}`)}
                      className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white shadow transition hover:opacity-95"
                      style={{ backgroundColor: appTheme.primary }}
                    >
                      Chuyển sang Bài tập Thực hành ngay
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </section>
            </div>
          ) : (
            <div className="rounded-2xl bg-white p-10 text-center text-slate-500">Chọn một bài học bên trái để bắt đầu.</div>
          )}
        </main>
      </div>
    </div>
  );
}
