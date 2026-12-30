import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FilePlus2,
  FolderUp,
  KeyRound,
  Link2,
  Pencil,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  Wand2,
} from 'lucide-react';
import { APP_COLORS, DRIVE_FOLDERS, GRADES, LEVELS } from '@shared/constants.js';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import ChangePasswordModal from '../components/ChangePasswordModal.jsx';
import TeacherAiPanel from '../components/TeacherAiPanel.jsx';
import { buildOfficeExerciseLinks, copyTextToClipboard, isOfficeCustomExercise } from '../utils/exerciseLinks.js';

export default function TeacherPage() {
  const { user, backendInfo } = useAuth();
  const [tab, setTab] = useState('students');
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [exercises, setExercises] = useState([]);
  const [folders, setFolders] = useState([]);

  const [gradeFilter, setGradeFilter] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [notice, setNotice] = useState('');
  const [teacherError, setTeacherError] = useState('');
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [resetTargetAccount, setResetTargetAccount] = useState(null);
  const [teacherForm, setTeacherForm] = useState({
    fullName: '',
    department: 'Tổ Tin học THCS',
    username: '',
    password: '',
  });

  // Material upload
  const [uploadFolder, setUploadFolder] = useState(DRIVE_FOLDERS[0].id);
  const [uploadFile, setUploadFile] = useState(null);

  // Exercise modal/form
  const [editingEx, setEditingEx] = useState(null);
  const [exFilter, setExFilter] = useState('all'); // 'all' | 'custom' | 'seed'
  const [exQuery, setExQuery] = useState('');
  const [copiedExKey, setCopiedExKey] = useState('');
  const [lastCreatedExercise, setLastCreatedExercise] = useState(null);
  const [exForm, setExForm] = useState({
    title: '',
    app: 'word',
    grade: 7,
    level: 'co-ban',
    folderId: '02-WORD-CO-BAN-VA-NANG-CAO',
    description: '',
    xpReward: 80,
    durationMinutes: 20,
    tasksText: 'Trình bày văn bản chuẩn phông chữ Times New Roman',
  });

  const loadStudents = async () => {
    const data = await api.getTeacherStudents({ grade: gradeFilter, className: classFilter });
    setStudents(data.students || []);
  };

  const loadExercises = async () => {
    const data = await api.getExercises();
    setExercises(data.exercises || []);
  };

  const loadMaterials = async () => {
    const data = await api.getMaterials();
    setFolders(data.folders || []);
  };

  const loadTeachers = async () => {
    try {
      const data = await api.getTeacherAccounts();
      setTeachers(data.teachers || []);
    } catch {
      // ignore on init
    }
  };

  useEffect(() => {
    if (user?.role === 'teacher') {
      loadStudents();
      loadExercises();
      loadMaterials();
      loadTeachers();
    }
  }, [user, gradeFilter, classFilter]);

  const customExercisesCount = useMemo(
    () => exercises.filter((ex) => isOfficeCustomExercise(ex)).length,
    [exercises]
  );

  const visibleExercises = useMemo(() => {
    const q = exQuery.trim().toLowerCase();
    return [...exercises]
      .sort((a, b) => {
        const aC = isOfficeCustomExercise(a) ? 1 : 0;
        const bC = isOfficeCustomExercise(b) ? 1 : 0;
        if (aC !== bC) return bC - aC;
        if (aC && bC) return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
        return 0;
      })
      .filter((ex) => {
        if (exFilter === 'custom' && !isOfficeCustomExercise(ex)) return false;
        if (exFilter === 'seed' && isOfficeCustomExercise(ex)) return false;
        if (!q) return true;
        return (
          String(ex.title || '').toLowerCase().includes(q) ||
          String(ex.id || '').toLowerCase().includes(q)
        );
      });
  }, [exercises, exFilter, exQuery]);

  if (!user || user.role !== 'teacher') {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="font-display text-lg font-bold text-slate-800">
          Khu vực dành riêng cho tài khoản Giáo viên Tin học.
        </p>
        <p className="mt-1 text-sm text-slate-500">Hãy đăng nhập bằng tài khoản giáo viên (giaovien / 123456).</p>
      </div>
    );
  }

  const handleCopyExLink = async (text, key) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedExKey(key);
      setTimeout(() => setCopiedExKey((prev) => (prev === key ? '' : prev)), 2200);
    }
  };

  const handleSaveExercise = async (e) => {
    e.preventDefault();
    setLastCreatedExercise(null);
    const payload = {
      title: exForm.title,
      app: exForm.app,
      grade: Number(exForm.grade),
      level: exForm.level,
      folderId: exForm.folderId,
      description: exForm.description,
      xpReward: Number(exForm.xpReward),
      durationMinutes: Number(exForm.durationMinutes),
      tasks: exForm.tasksText.split('\n').map((s) => s.trim()).filter(Boolean),
    };
    if (editingEx) {
      await api.updateExercise(editingEx.id, payload);
      setNotice('Đã cập nhật bài tập thành công!');
    } else {
      const res = await api.createExercise(payload);
      if (res?.exercise) setLastCreatedExercise(res.exercise);
      setNotice('Đã thêm bài tập mới thành công!');
    }
    setEditingEx(null);
    setExForm({ ...exForm, title: '', description: '' });
    loadExercises();
  };

  const handleDeleteExercise = async (id) => {
    await api.deleteExercise(id);
    setNotice('Đã xóa bài tập.');
    loadExercises();
  };

  const handleUploadMaterial = async (e) => {
    e.preventDefault();
    if (!uploadFile) return;
    try {
      await api.uploadMaterial(uploadFolder, uploadFile);
      setUploadFile(null);
      setNotice(`Đã tải "${uploadFile.name}" vào thư mục ${uploadFolder}!`);
      loadMaterials();
    } catch (err) {
      setNotice(err.message);
    }
  };

  const handleCreateTeacher = async (e) => {
    e.preventDefault();
    setTeacherError('');
    setNotice('');
    try {
      const res = await api.createTeacherAccount(teacherForm);
      setNotice(res.message || 'Đã tạo tài khoản giáo viên mới thành công!');
      setTeacherForm({ fullName: '', department: 'Tổ Tin học THCS', username: '', password: '' });
      await loadTeachers();
    } catch (err) {
      setTeacherError(err.message);
    }
  };

  const handleDeleteTeacher = async (t) => {
    setTeacherError('');
    setNotice('');
    try {
      const res = await api.deleteTeacherAccount(t.id);
      setNotice(res.message || `Đã xóa tài khoản @${t.username}.`);
      await loadTeachers();
    } catch (err) {
      setTeacherError(err.message);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Bảng điều khiển Giáo viên Tin học</h1>
          <p className="text-xs text-slate-500">
            Theo dõi bảng điểm tự chấm Word / Excel / PowerPoint theo khối lớp, xuất CSV chuẩn Excel và quản lý học liệu
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setResetTargetAccount(null);
              setPwModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-blue-50 hover:text-[#185ABD]"
          >
            <KeyRound className="h-4 w-4" />
            Đổi mật khẩu GV
          </button>
          {[
            { id: 'students', label: 'Danh sách & Bảng điểm', icon: Users },
            { id: 'selection', label: 'Tuyển chọn & Tiến bộ', icon: Trophy },
            { id: 'ai-author', label: 'AI Gemini Soạn Đề', icon: Wand2 },
            { id: 'exercises', label: 'Quản lý Bài tập', icon: FilePlus2 },
            { id: 'materials', label: 'Tải lên Học liệu', icon: FolderUp },
            { id: 'teachers', label: 'Quản lý Giáo viên', icon: ShieldCheck },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                  tab === t.id ? 'bg-[#185ABD] text-white shadow' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {backendInfo?.initialized && (
        backendInfo.liveDb ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
            <div>
              <strong>
                ✓ Đang bật Dữ liệu Sống (
                {backendInfo.mode === 'github-db'
                  ? 'Lưu trực tiếp trên GitHub Repo'
                  : backendInfo.mode === 'cloudflare-d1'
                  ? 'Cloudflare D1 Cloud'
                  : 'SQLite Máy chủ'}
                ):
              </strong>{' '}
              Mọi học sinh đăng ký tài khoản và nộp bài từ bất kỳ thiết bị nào đều đồng bộ trực tiếp về bảng điểm Giáo viên.
            </div>
            <button
              onClick={loadStudents}
              className="rounded-xl bg-[#16A34A] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
            >
              Làm mới danh sách ngay
            </button>
          </div>
        ) : (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
            <div className="font-bold text-sm">
              ⚠ Chế độ Dữ liệu Tạm trên trình duyệt — Bật lưu Database trên GitHub (hoặc D1) để nhận tài khoản học sinh từ mọi nơi!
            </div>
            <p className="mt-1">
              Để Worker <code className="font-mono font-bold">officeedu-vn</code> lưu toàn bộ học sinh &amp; điểm thi trực tiếp lên kho lưu trữ GitHub riêng tư (<code className="font-mono font-bold">votamlong/officeedu-db</code>) mà không lộ mật khẩu ra trình duyệt:
            </p>
            <ol className="mt-1.5 list-decimal space-y-0.5 pl-5">
              <li>Trên GitHub: vào <strong>Settings → Developer settings → Personal access tokens (Classic)</strong> tạo token có quyền <code className="rounded bg-white px-1 font-mono font-bold">repo</code> (hoặc Fine-grained token quyền Read &amp; Write Contents cho <code className="font-mono">officeedu-db</code>).</li>
              <li>Trên <strong>dash.cloudflare.com → Workers &amp; Pages → officeedu-vn → Settings → Variables and Secrets → Add</strong>.</li>
              <li>Chọn <strong>Type: Secret</strong>, điền <strong>Variable name:</strong> <code className="rounded bg-white px-1 font-mono font-bold">GITHUB_TOKEN</code>, dán token vào Value rồi bấm <strong>Deploy / Save</strong>.</li>
            </ol>
          </div>
        )
      )}

      {notice && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-[#16A34A]">
          {notice}
        </div>
      )}

      {/* TAB 1: STUDENT ROSTER & CSV EXPORT */}
      <ChangePasswordModal
        open={pwModalOpen}
        targetAccount={resetTargetAccount}
        onClose={() => {
          setPwModalOpen(false);
          setResetTargetAccount(null);
        }}
        onSuccess={(msg) => setNotice(msg)}
      />
      {tab === 'students' && (
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={gradeFilter}
                onChange={(e) => setGradeFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
              >
                <option value="">Tất cả khối (6–9)</option>
                {GRADES.map((g) => (
                  <option key={g} value={g}>Khối {g}</option>
                ))}
              </select>
              <input
                type="text"
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                placeholder="Lọc theo lớp (VD: 7A1)..."
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              />
            </div>

            <button
              onClick={() => api.exportTeacherCsv({ grade: gradeFilter, className: classFilter })}
              className="inline-flex items-center gap-2 rounded-xl bg-[#107C41] px-4 py-2 text-xs font-bold text-white shadow hover:bg-[#0A542B]"
            >
              <Download className="h-4 w-4" />
              Xuất bảng điểm .CSV (UTF-8 BOM)
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Họ và tên</th>
                  <th className="px-4 py-3">Khối / Lớp</th>
                  <th className="px-4 py-3">XP</th>
                  <th className="px-4 py-3">Lý thuyết</th>
                  <th className="px-4 py-3 text-[#185ABD]">Điểm Word</th>
                  <th className="px-4 py-3 text-[#107C41]">Điểm Excel</th>
                  <th className="px-4 py-3 text-[#C43E1C]">Điểm PowerPoint</th>
                  <th className="px-4 py-3">Trung bình</th>
                  <th className="px-4 py-3 text-right">Tài khoản</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{st.fullName}</div>
                      <div className="text-[11px] text-slate-400">@{st.username}</div>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                      Khối {st.grade} — {st.className}
                    </td>
                    <td className="px-4 py-3 text-xs font-bold text-amber-600">{st.xp} XP</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{st.lessonsCompleted} bài</td>
                    <td className="px-4 py-3 font-bold text-[#185ABD]">{st.wordScore ?? '—'}</td>
                    <td className="px-4 py-3 font-bold text-[#107C41]">{st.excelScore ?? '—'}</td>
                    <td className="px-4 py-3 font-bold text-[#C43E1C]">{st.pptScore ?? '—'}</td>
                    <td className="px-4 py-3 font-bold text-slate-900">{st.avgScore ?? '—'}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setResetTargetAccount({ ...st, role: 'student' });
                          setPwModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-[#185ABD] hover:bg-blue-50 hover:text-[#185ABD]"
                      >
                        <KeyRound className="h-3 w-3" />
                        Đặt lại MK
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 1.5 & 1.6: AI GEMINI AUTHORING & COMPETITION SELECTION */}
      {(tab === 'selection' || tab === 'ai-author') && (
        <TeacherAiPanel
          mode={tab}
          backendInfo={backendInfo}
          gradeFilter={gradeFilter}
          classFilter={classFilter}
          exercises={exercises}
          onSwitchMode={(nextTab) => setTab(nextTab)}
          onExercisePublished={loadExercises}
          onExerciseDeleted={loadExercises}
          onNotice={(msg) => setNotice(msg)}
        />
      )}

      {/* TAB 2: MANAGE EXERCISES */}
      {tab === 'exercises' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleSaveExercise} className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
            <h2 className="font-display text-lg font-bold text-slate-900">
              {editingEx ? 'Sửa bài tập' : 'Thêm bài tập thực hành mới'}
            </h2>
            <input
              required
              value={exForm.title}
              onChange={(e) => setExForm({ ...exForm, title: e.target.value })}
              placeholder="Tên bài tập..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              <select
                value={exForm.app}
                onChange={(e) => setExForm({ ...exForm, app: e.target.value })}
                className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-bold"
              >
                <option value="word">Word</option>
                <option value="excel">Excel</option>
                <option value="powerpoint">PowerPoint</option>
              </select>
              <select
                value={exForm.grade}
                onChange={(e) => setExForm({ ...exForm, grade: Number(e.target.value) })}
                className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-bold"
              >
                {GRADES.map((g) => (
                  <option key={g} value={g}>Lớp {g}</option>
                ))}
              </select>
              <select
                value={exForm.level}
                onChange={(e) => setExForm({ ...exForm, level: e.target.value })}
                className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-bold"
              >
                {LEVELS.map((l) => (
                  <option key={l.id} value={l.id}>{l.label}</option>
                ))}
              </select>
            </div>
            <select
              value={exForm.folderId}
              onChange={(e) => setExForm({ ...exForm, folderId: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
            >
              {DRIVE_FOLDERS.map((f) => (
                <option key={f.id} value={f.id}>{f.name} — {f.title}</option>
              ))}
            </select>
            <textarea
              rows={2}
              value={exForm.description}
              onChange={(e) => setExForm({ ...exForm, description: e.target.value })}
              placeholder="Mô tả ngắn gọn yêu cầu bài tập..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <textarea
              rows={3}
              value={exForm.tasksText}
              onChange={(e) => setExForm({ ...exForm, tasksText: e.target.value })}
              placeholder="Mỗi dòng là một yêu cầu chấm điểm..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#185ABD] py-2.5 text-xs font-bold text-white"
              >
                <Plus className="h-4 w-4" />
                {editingEx ? 'Lưu thay đổi' : 'Thêm bài tập'}
              </button>
              {editingEx && (
                <button
                  type="button"
                  onClick={() => setEditingEx(null)}
                  className="rounded-xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-600"
                >
                  Hủy
                </button>
              )}
            </div>

            {lastCreatedExercise && (() => {
              const links = buildOfficeExerciseLinks(lastCreatedExercise.id);
              return (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs space-y-2">
                  <div className="font-bold text-[#16A34A]">
                    ✓ Đã thêm &ldquo;{lastCreatedExercise.title}&rdquo; — Link giao học sinh:
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopyExLink(links.studioUrl, `new-${lastCreatedExercise.id}`)}
                      className="rounded-lg bg-[#185ABD] px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      {copiedExKey === `new-${lastCreatedExercise.id}` ? '✓ Đã chép Link' : 'Sao chép Link'}
                    </button>
                    <Link
                      to={links.studioRoute}
                      className="rounded-lg bg-[#16A34A] px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      Mở bài ngay
                    </Link>
                  </div>
                </div>
              );
            })()}
          </form>

          <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-1.5">
                <Link2 className="h-4 w-4 text-[#185ABD]" />
                Quản lý Bài tập &amp; Link giao bài ({visibleExercises.length})
              </h2>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {[
                  { id: 'all', label: `Tất cả (${exercises.length})` },
                  { id: 'custom', label: `🤖 Bài AI / GV (${customExercisesCount})` },
                  { id: 'seed', label: 'Bài PPCT mặc định' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setExFilter(f.id)}
                    className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                      exFilter === f.id
                        ? 'bg-[#185ABD] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <input
              type="text"
              value={exQuery}
              onChange={(e) => setExQuery(e.target.value)}
              placeholder="Tìm theo tên bài tập hoặc mã ID..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />

            <div className="max-h-[600px] space-y-2.5 overflow-y-auto pr-1">
              {visibleExercises.map((ex) => {
                const links = buildOfficeExerciseLinks(ex.id);
                const isCustom = isOfficeCustomExercise(ex);
                return (
                  <div
                    key={ex.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="rounded-lg px-2 py-0.5 text-[10px] font-bold text-white"
                            style={{ backgroundColor: APP_COLORS[ex.app]?.primary }}
                          >
                            {APP_COLORS[ex.app]?.short} • Lớp {ex.grade}
                          </span>
                          {isCustom && (
                            <span className="rounded-md bg-indigo-100 text-[#185ABD] px-2 py-0.5 text-[10px] font-bold">
                              {ex.createdByAi || String(ex.id || '').startsWith('ex-ai-') ? '🤖 AI Gemini tạo' : '✏️ GV tự tạo'}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-500">{ex.folderId}</span>
                        </div>
                        <h3 className="mt-1 text-sm font-bold text-slate-900">{ex.title}</h3>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => {
                            setEditingEx(ex);
                            setExForm({
                              title: ex.title,
                              app: ex.app,
                              grade: ex.grade,
                              level: ex.level,
                              folderId: ex.folderId,
                              description: ex.description,
                              xpReward: ex.xpReward,
                              durationMinutes: ex.durationMinutes,
                              tasksText: (ex.tasks || []).join('\n'),
                            });
                          }}
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-blue-50 hover:text-[#185ABD]"
                          title="Sửa bài tập"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            if (window.confirm(`Xóa bài "${ex.title}"?`)) {
                              handleDeleteExercise(ex.id);
                            }
                          }}
                          className="rounded-lg border border-red-200 bg-white p-1.5 text-slate-500 hover:bg-red-50 hover:text-[#DC2626]"
                          title="Xóa bài tập"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        readOnly
                        value={links.studioUrl}
                        onClick={(e) => e.target.select()}
                        className="flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-mono text-slate-700"
                      />
                      <button
                        type="button"
                        onClick={() => handleCopyExLink(links.studioUrl, `list-studio-${ex.id}`)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#185ABD] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#103E85]"
                      >
                        {copiedExKey === `list-studio-${ex.id}` ? (
                          <><Check className="h-3 w-3" /> Đã chép</>
                        ) : (
                          <><Copy className="h-3 w-3" /> Copy Link</>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyExLink(links.examUrl, `list-exam-${ex.id}`)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        {copiedExKey === `list-exam-${ex.id}` ? '✓ Đã chép Thi' : 'Link Thi'}
                      </button>
                      <Link
                        to={links.studioRoute}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#16A34A] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                      >
                        <ExternalLink className="h-3 w-3" /> Mở bài
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: UPLOAD MATERIALS */}
      {tab === 'materials' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleUploadMaterial} className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
            <h2 className="font-display text-lg font-bold text-slate-900">Tải lên Học liệu vào Thư mục</h2>
            <div>
              <label className="block text-xs font-bold text-slate-700">Chọn thư mục Drive đích</label>
              <select
                value={uploadFolder}
                onChange={(e) => setUploadFolder(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
              >
                {DRIVE_FOLDERS.map((f) => (
                  <option key={f.id} value={f.id}>{f.name} — {f.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Chọn tệp (.pdf, .docx, .xlsx, .pptx, .html, .json)
              </label>
              <input
                type="file"
                accept=".pdf,.docx,.xlsx,.pptx,.html,.json"
                onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                className="mt-1.5 block w-full text-xs text-slate-600 file:mr-3 file:rounded-xl file:border-0 file:bg-blue-50 file:px-4 file:py-2 file:text-xs file:font-bold file:text-[#185ABD]"
              />
            </div>
            <button
              type="submit"
              disabled={!uploadFile}
              className="w-full rounded-xl bg-[#185ABD] py-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              Tải lên Học liệu
            </button>
          </form>

          <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
            <h2 className="font-display text-lg font-bold text-slate-900">Học liệu hiện có theo 8 thư mục</h2>
            <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
              {folders.map((f) => (
                <div key={f.id} className="rounded-2xl border border-slate-100 bg-slate-50 p-3">
                  <div className="font-mono text-xs font-bold text-slate-700">{f.name}</div>
                  {f.files?.length ? (
                    <div className="mt-2 space-y-1.5">
                      {f.files.map((file) => (
                        <div key={file.id} className="flex items-center justify-between rounded-xl bg-white px-3 py-1.5 text-xs">
                          <span className="font-medium text-slate-800">{file.fileName}</span>
                          <button
                            onClick={async () => {
                              await api.deleteMaterial(f.id, file.fileName);
                              loadMaterials();
                            }}
                            className="text-slate-400 hover:text-[#DC2626]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-400">Chưa có tệp.</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: MULTI-TEACHER ACCOUNT MANAGEMENT */}
      {tab === 'teachers' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleCreateTeacher} className="space-y-3.5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-5">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-slate-900">
              <UserPlus className="h-5 w-5 text-[#185ABD]" /> Thêm tài khoản Giáo viên quản trị
            </h2>
            <p className="text-xs text-slate-500">
              Giáo viên mới tạo có toàn quyền xem bảng điểm học sinh, xuất CSV, thêm bài tập, tải học liệu và tự đổi mật khẩu sau khi đăng nhập.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700">Họ và tên Giáo viên</label>
              <input
                type="text"
                required
                value={teacherForm.fullName}
                onChange={(e) => setTeacherForm({ ...teacherForm, fullName: e.target.value })}
                placeholder="VD: Thầy Trần Văn Minh"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-[#185ABD]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">Tổ bộ môn / Đơn vị</label>
              <input
                type="text"
                value={teacherForm.department}
                onChange={(e) => setTeacherForm({ ...teacherForm, department: e.target.value })}
                placeholder="Tổ Tin học THCS"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-[#185ABD]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">Tên đăng nhập (viết liền không dấu)</label>
              <input
                type="text"
                required
                minLength={3}
                value={teacherForm.username}
                onChange={(e) => setTeacherForm({ ...teacherForm, username: e.target.value })}
                placeholder="VD: gv_minhtran"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-sm outline-none focus:border-[#185ABD]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">Mật khẩu khởi tạo (tối thiểu 4 ký tự)</label>
              <input
                type="password"
                required
                minLength={4}
                value={teacherForm.password}
                onChange={(e) => setTeacherForm({ ...teacherForm, password: e.target.value })}
                placeholder="••••••••"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-[#185ABD]"
              />
            </div>
            {teacherError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-[#DC2626]">
                {teacherError}
              </div>
            )}
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#185ABD] py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#103E85]"
            >
              <UserPlus className="h-4 w-4" />
              Tạo tài khoản Giáo viên
            </button>
          </form>

          <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Danh sách Giáo viên quản trị ({teachers.length})
              </h2>
              <button
                type="button"
                onClick={loadTeachers}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                Làm mới
              </button>
            </div>
            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-100">
              {teachers.map((t) => {
                const isSelf = t.id === user.id || t.username === user.username;
                const isRoot = t.username === 'giaovien';
                return (
                  <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">{t.fullName}</span>
                        {isSelf && (
                          <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-[#185ABD]">
                            Đang đăng nhập
                          </span>
                        )}
                        {isRoot && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            Quản trị gốc
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        @{t.username} • {t.className}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setResetTargetAccount({ ...t, role: 'teacher' });
                          setPwModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-[#185ABD] hover:bg-blue-50 hover:text-[#185ABD]"
                      >
                        <KeyRound className="h-3 w-3" />
                        Đặt lại MK
                      </button>
                      {!isSelf && !isRoot && (
                        <button
                          type="button"
                          onClick={() => handleDeleteTeacher(t)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#DC2626]"
                          title="Xóa tài khoản giáo viên"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
