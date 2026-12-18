import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GraduationCap, LogIn, ShieldCheck, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function AuthPage() {
  const { login, register, backendInfo } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState('login');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Login form
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  // Register form
  const [fullName, setFullName] = useState('');
  const [grade, setGrade] = useState(7);
  const [className, setClassName] = useState('7A1');
  const [regUser, setRegUser] = useState('');
  const [regPass, setRegPass] = useState('');

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const u = await login(username, password);
      navigate(u.role === 'teacher' ? '/giao-vien' : '/');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const quickLogin = async (u, p) => {
    setError('');
    setBusy(true);
    try {
      const logged = await login(u, p);
      navigate(logged.role === 'teacher' ? '/giao-vien' : '/');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await register({
        fullName,
        grade: Number(grade),
        className,
        username: regUser,
        password: regPass,
      });
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-lg sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#185ABD] text-white">
            <GraduationCap className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">Tài khoản OfficeEdu VN</h1>
            <p className="text-xs text-slate-500">Lưu tiến độ bài học, điểm XP, huy hiệu &amp; bảng điểm tự chấm</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="mt-6 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1">
          <button
            onClick={() => { setTab('login'); setError(''); }}
            className={`rounded-xl py-2 text-sm font-bold transition ${
              tab === 'login' ? 'bg-white text-[#185ABD] shadow-sm' : 'text-slate-600'
            }`}
          >
            Đăng nhập
          </button>
          <button
            onClick={() => { setTab('register'); setError(''); }}
            className={`rounded-xl py-2 text-sm font-bold transition ${
              tab === 'register' ? 'bg-white text-[#185ABD] shadow-sm' : 'text-slate-600'
            }`}
          >
            Đăng ký Học sinh
          </button>
        </div>

        {backendInfo?.initialized && !backendInfo?.liveDb && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-[11px] text-amber-900">
            <strong>Lưu ý đồng bộ dữ liệu:</strong> Hiện Worker chưa được gắn Cloudflare D1 Database (<code className="font-mono font-bold">DB</code>), nên tài khoản đăng ký tạm lưu trên trình duyệt này. Để học sinh đăng ký từ mọi nơi và Giáo viên nhận được ngay, hãy gắn D1 Database tên <code className="font-mono font-bold">DB</code> trong Cloudflare Dashboard.
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-[#DC2626]">
            {error}
          </div>
        )}

        {tab === 'login' ? (
          <form onSubmit={handleLogin} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700">Tên đăng nhập</label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="VD: hocsinh hoặc giaovien"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#185ABD] focus:ring-2 focus:ring-[#185ABD]/20"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">Mật khẩu</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#185ABD] focus:ring-2 focus:ring-[#185ABD]/20"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#185ABD] py-2.5 text-sm font-bold text-white shadow transition hover:bg-[#103E85] disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" />
              {busy ? 'Đang đăng nhập...' : 'Đăng nhập'}
            </button>

            <div className="border-t border-slate-100 pt-4">
              <p className="mb-2 text-xs font-bold text-slate-500">Đăng nhập nhanh tài khoản mẫu:</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => quickLogin('hocsinh', '123456')}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-[#185ABD] hover:bg-blue-100"
                >
                  <GraduationCap className="h-4 w-4" />
                  Học sinh (hocsinh / 123456)
                </button>
                <button
                  type="button"
                  onClick={() => quickLogin('giaovien', '123456')}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-[#107C41] hover:bg-emerald-100"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Giáo viên (giaovien / 123456)
                </button>
              </div>
            </div>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="mt-5 space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700">Họ và tên học sinh</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="VD: Nguyễn Thị Mai"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-[#185ABD]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700">Khối lớp</label>
                <select
                  value={grade}
                  onChange={(e) => {
                    const g = Number(e.target.value);
                    setGrade(g);
                    setClassName(`${g}A1`);
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#185ABD]"
                >
                  <option value={6}>Khối 6</option>
                  <option value={7}>Khối 7</option>
                  <option value={8}>Khối 8</option>
                  <option value={9}>Khối 9</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">Tên lớp</label>
                <input
                  type="text"
                  required
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="VD: 7A1"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-[#185ABD]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">Tên đăng nhập</label>
              <input
                type="text"
                required
                value={regUser}
                onChange={(e) => setRegUser(e.target.value)}
                placeholder="VD: mai7a1"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-[#185ABD]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">Mật khẩu (tối thiểu 4 ký tự)</label>
              <input
                type="password"
                required
                value={regPass}
                onChange={(e) => setRegPass(e.target.value)}
                placeholder="••••••"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-[#185ABD]"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#107C41] py-2.5 text-sm font-bold text-white shadow transition hover:bg-[#0A542B] disabled:opacity-60"
            >
              <UserPlus className="h-4 w-4" />
              {busy ? 'Đang tạo tài khoản...' : 'Tạo tài khoản Học sinh'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
