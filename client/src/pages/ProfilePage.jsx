import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CheckCircle2, FileText, KeyRound, ShieldCheck, Sparkles, Star, Table, Trophy } from 'lucide-react';
import { BADGE_DEFINITIONS, APP_COLORS } from '@shared/constants.js';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import ChangePasswordModal from '../components/ChangePasswordModal.jsx';

const BADGE_ICONS = { Award, FileText, Table, Presentation: Sparkles, Star, ShieldCheck };

export default function ProfilePage() {
  const { user } = useAuth();
  const [submissions, setSubmissions] = useState([]);
  const [pwModalOpen, setPwModalOpen] = useState(false);

  useEffect(() => {
    if (user) {
      api.getMySubmissions().then((d) => setSubmissions(d.submissions || []));
    }
  }, [user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="text-sm text-slate-600">Hãy đăng nhập để xem hồ sơ thành tích và lịch sử nộp bài.</p>
        <Link to="/dang-nhap" className="mt-4 inline-block rounded-xl bg-[#185ABD] px-5 py-2.5 text-sm font-bold text-white">
          Đăng nhập ngay
        </Link>
      </div>
    );
  }

  const earnedIds = new Set((user.badges || []).map((b) => b.badge_id));
  const lvl = user.levelInfo || { level: 1, currentLevelXp: 0, nextLevelXp: 150, title: 'Tân binh' };
  const pct = Math.min(100, Math.round((lvl.currentLevelXp / lvl.nextLevelXp) * 100));

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      {/* Header Card */}
      <div className="flex flex-wrap items-center justify-between gap-6 rounded-3xl bg-gradient-to-r from-[#185ABD] to-[#107C41] p-6 text-white shadow-lg">
        <div>
          <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold">
            Lớp {user.className} • Khối {user.grade}
          </span>
          <h1 className="mt-2 font-display text-3xl font-bold">{user.fullName}</h1>
          <p className="text-sm text-white/85">Danh hiệu: {lvl.title} (Cấp {lvl.level})</p>
          <button
            type="button"
            onClick={() => setPwModalOpen(true)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-white/20 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-white/30"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Đổi mật khẩu tài khoản
          </button>
        </div>

        <div className="w-full max-w-xs rounded-2xl bg-white/15 p-4 backdrop-blur">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="inline-flex items-center gap-1 text-[#FFAB19]">
              <Sparkles className="h-4 w-4" /> Tổng: {user.xp} XP
            </span>
            <span>{lvl.currentLevelXp}/{lvl.nextLevelXp} XP lên cấp</span>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/25">
            <div className="h-full rounded-full bg-[#FFAB19]" style={{ width: `${pct}%` }} />
          </div>
          <div className="mt-2 text-[11px] text-white/80">
            Đã hoàn thành {user.completedLessons?.length || 0} bài lý thuyết • {submissions.length} lượt nộp bài
          </div>
        </div>
      </div>

      {/* Badges */}
      <ChangePasswordModal open={pwModalOpen} onClose={() => setPwModalOpen(false)} />
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold text-slate-900">
          <Trophy className="h-5 w-5 text-[#FFAB19]" />
          Bộ sưu tập Huy hiệu ({earnedIds.size}/{BADGE_DEFINITIONS.length})
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {BADGE_DEFINITIONS.map((b) => {
            const unlocked = earnedIds.has(b.id);
            const Icon = BADGE_ICONS[b.icon] || Award;
            return (
              <div
                key={b.id}
                className={`flex items-center gap-3 rounded-2xl border p-4 transition ${
                  unlocked
                    ? 'border-amber-200 bg-amber-50/50'
                    : 'border-slate-200 bg-slate-50 opacity-55 grayscale'
                }`}
              >
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                    unlocked ? 'bg-[#FFAB19] text-white shadow' : 'bg-slate-200 text-slate-500'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-display text-sm font-bold text-slate-900">{b.name}</div>
                  <div className="text-xs text-slate-600">{b.desc}</div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Submission History */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="font-display text-xl font-bold text-slate-900">Lịch sử Nộp bài &amp; Tự động chấm điểm</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
              <tr>
                <th className="px-4 py-3">Bài tập</th>
                <th className="px-4 py-3">Ứng dụng</th>
                <th className="px-4 py-3">Hình thức</th>
                <th className="px-4 py-3">Điểm số</th>
                <th className="px-4 py-3">Kết quả</th>
                <th className="px-4 py-3">Thời gian</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {submissions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Chưa có bài nộp nào. Hãy vào mục Thực hành để thử sức nhé!
                  </td>
                </tr>
              ) : (
                submissions.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-800">
                      <Link to={`/studio/${s.exercise_id}`} className="hover:text-[#185ABD] hover:underline">
                        {s.exercise_title || s.exercise_id}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className="rounded-lg px-2 py-0.5 text-xs font-bold text-white"
                        style={{ backgroundColor: APP_COLORS[s.app]?.primary || '#185ABD' }}
                      >
                        {APP_COLORS[s.app]?.short || s.app}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {s.mode === 'icdl-desktop'
                        ? 'ICDL/MOS Desktop'
                        : s.mode === 'upload'
                        ? `Nộp file (${s.file_name})`
                        : s.mode === 'exam'
                        ? 'Thi thử Skillsbox'
                        : 'Studio'}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">{s.score}/10</td>
                    <td className="px-4 py-3">
                      {s.passed ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#16A34A]">
                          <CheckCircle2 className="h-4 w-4" /> Đạt
                        </span>
                      ) : (
                        <span className="text-xs font-bold text-[#DC2626]">Chưa đạt</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {new Date(s.created_at).toLocaleString('vi-VN')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
