import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Code2,
  FolderOpen,
  GraduationCap,
  Home,
  KeyRound,
  LogIn,
  LogOut,
  Menu,
  ShieldCheck,
  Sparkles,
  Trophy,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import ChangePasswordModal from './ChangePasswordModal.jsx';

export default function Navbar() {
  const { user, logout, backendInfo } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pwModalOpen, setPwModalOpen] = useState(false);

  const navItems = [
    { to: '/', label: 'Trang chủ', icon: Home },
    { to: '/ly-thuyet', label: 'Học Lý thuyết A–Z', icon: BookOpen },
    { to: '/thuc-hanh', label: 'Thực hành & Thi thử', icon: Code2 },
    { to: '/hoc-lieu', label: 'Kho Học liệu (8 thư mục)', icon: FolderOpen },
  ];

  if (user?.role === 'teacher') {
    navItems.push({ to: '/giao-vien', label: 'Quản lý Giáo viên', icon: ShieldCheck });
  } else if (user) {
    navItems.push({ to: '/ho-so', label: 'Thành tích & Hồ sơ', icon: Trophy });
  }

  return (
    <>
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-2.5 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#185ABD] via-[#107C41] to-[#C43E1C] text-white shadow-sm">
            <GraduationCap className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-display text-lg font-bold tracking-tight text-slate-900">OfficeEdu VN</span>
              {backendInfo?.liveDb ? (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-[#16A34A]">
                  {backendInfo.mode === 'github-db'
                    ? 'GitHub Live DB'
                    : backendInfo.mode === 'cloudflare-d1'
                    ? 'Cloud Live DB'
                    : 'Live DB'}
                </span>
              ) : (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                  Cần bật DB / Local
                </span>
              )}
            </div>
            <p className="text-[11px] font-medium text-slate-500">Tin học THCS • IC3 • MOS • ICDL</p>
          </div>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden items-center gap-1 lg:flex">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
                    isActive
                      ? 'bg-[#185ABD]/10 text-[#185ABD]'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        {/* Right user box */}
        <div className="hidden items-center gap-2.5 lg:flex">
          {user ? (
            <>
              {user.role === 'student' && (
                <Link
                  to="/ho-so"
                  className="flex items-center gap-1.5 rounded-full bg-[#FFAB19]/15 px-3 py-1.5 text-xs font-bold text-amber-800 transition hover:bg-[#FFAB19]/25"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#FFAB19]" />
                  <span>{user.xp} XP</span>
                  <span className="text-amber-600">• Cấp {user.levelInfo?.level || 1}</span>
                </Link>
              )}
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
                <User className="h-4 w-4 text-[#185ABD]" />
                <div className="text-left leading-tight">
                  <div className="text-xs font-bold text-slate-800">{user.fullName}</div>
                  <div className="text-[11px] text-slate-500">
                    {user.role === 'teacher' ? 'Giáo viên Tin học' : `Lớp ${user.className} (Khối ${user.grade})`}
                  </div>
                </div>
                <button
                  onClick={() => setPwModalOpen(true)}
                  title="Đổi mật khẩu"
                  className="ml-1 rounded-lg p-1 text-slate-500 hover:bg-blue-50 hover:text-[#185ABD]"
                >
                  <KeyRound className="h-4 w-4" />
                </button>
                <button
                  onClick={() => {
                    logout();
                    navigate('/');
                  }}
                  title="Đăng xuất"
                  className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-[#DC2626]"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </>
          ) : (
            <Link
              to="/dang-nhap"
              className="flex items-center gap-1.5 rounded-xl bg-[#185ABD] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#103E85]"
            >
              <LogIn className="h-4 w-4" />
              Đăng nhập / Đăng ký
            </Link>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
          <div className="flex flex-col gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium ${
                      isActive ? 'bg-[#185ABD]/10 text-[#185ABD]' : 'text-slate-700 hover:bg-slate-100'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </NavLink>
              );
            })}
            <div className="mt-2 border-t border-slate-100 pt-2">
              {user ? (
                <div className="flex items-center justify-between">
                  <div className="text-xs">
                    <div className="font-bold text-slate-800">{user.fullName}</div>
                    <div className="text-slate-500">
                      {user.role === 'teacher' ? 'Giáo viên' : `${user.xp} XP • Lớp ${user.className}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        setMobileOpen(false);
                        setPwModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#185ABD]"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Đổi MK
                    </button>
                    <button
                      onClick={() => {
                        logout();
                        setMobileOpen(false);
                      }}
                      className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-[#DC2626]"
                    >
                      Đăng xuất
                    </button>
                  </div>
                </div>
              ) : (
                <Link
                  to="/dang-nhap"
                  onClick={() => setMobileOpen(false)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#185ABD] py-2.5 text-sm font-semibold text-white"
                >
                  <LogIn className="h-4 w-4" />
                  Đăng nhập / Đăng ký
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
    <ChangePasswordModal open={pwModalOpen} onClose={() => setPwModalOpen(false)} />
    </>
  );
}
