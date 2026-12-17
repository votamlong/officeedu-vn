import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Award,
  BarChart3,
  BookOpen,
  Calculator,
  CheckCircle2,
  Compass,
  FileText,
  FolderOpen,
  Laptop,
  PlayCircle,
  Presentation,
  Sparkles,
  Trophy,
  UploadCloud,
} from 'lucide-react';
import { APP_COLORS, DRIVE_FOLDERS, GRADES, LEVELS } from '@shared/constants.js';
import { useAuth } from '../context/AuthContext.jsx';

const FOLDER_ICONS = {
  Compass,
  FileText,
  Calculator,
  BarChart3,
  Presentation,
  Sparkles,
  Trophy,
  FolderOpen,
};

export default function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [selectedGrade, setSelectedGrade] = useState(user?.grade || 7);

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#185ABD] via-[#134B9E] to-[#0F2F66] p-6 text-white shadow-xl sm:p-10">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1 text-xs font-semibold backdrop-blur">
              <Sparkles className="h-3.5 w-3.5 text-[#FFAB19]" />
              Chuẩn Chương trình Tin học THCS & Ôn thi IC3 • MOS • ICDL
            </div>
            <h1 className="font-display text-3xl font-bold leading-tight sm:text-4xl lg:text-[42px]">
              Học Lý thuyết A–Z &amp; Thực hành Word, Excel, PowerPoint tự chấm điểm
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-blue-100 sm:text-base">
              Luyện tập trực tiếp trên 3 Workspace mô phỏng chuẩn Ribbon ngay trên trình duyệt, hoặc tải đề thi{' '}
              <span className="font-semibold text-white">.docx / .xlsx / .pptx</span> về máy tính làm trên Microsoft
              Office rồi nộp lại cho hệ thống chấm điểm 2 lớp (giống mô hình Skillsbox / ICDL).
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                to="/ly-thuyet"
                className="inline-flex items-center gap-2 rounded-xl bg-[#FFAB19] px-5 py-3 text-sm font-bold text-slate-900 shadow-lg transition hover:bg-amber-400"
              >
                <BookOpen className="h-4 w-4" />
                Học Lý thuyết A–Z
              </Link>
              <Link
                to="/thuc-hanh"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-[#185ABD] shadow-lg transition hover:bg-blue-50"
              >
                <PlayCircle className="h-4 w-4" />
                Vào Sân chơi Thực hành &amp; Thi thử
              </Link>
              <Link
                to="/hoc-lieu"
                className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
              >
                <FolderOpen className="h-4 w-4" />
                Kho Học liệu PDF
              </Link>
            </div>
          </div>

          {/* 3 Office App Quick Cards */}
          <div className="grid gap-3 sm:grid-cols-3 lg:col-span-5 lg:grid-cols-1">
            {[
              {
                key: 'word',
                color: APP_COLORS.word.primary,
                title: 'Word Studio',
                sub: 'Soạn thảo chuẩn NĐ 30/2020, Bảng biểu, Header/Footer, Chia cột, Xuất .docx',
                exId: 'ex-word-1',
                icon: FileText,
              },
              {
                key: 'excel',
                color: APP_COLORS.excel.primary,
                title: 'Excel Studio',
                sub: 'Bảng tính A–Z50, SUM/IF/COUNTIF/VLOOKUP, Kiểm thử ẩn công thức, Biểu đồ, Xuất .xlsx',
                exId: 'ex-excel-1',
                icon: Calculator,
              },
              {
                key: 'powerpoint',
                color: APP_COLORS.powerpoint.primary,
                title: 'PowerPoint Studio',
                sub: 'Slide 16:9, Theme, Transition, Animation, Hyperlink trò chơi F5, Xuất .pptx',
                exId: 'ex-ppt-1',
                icon: Presentation,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  onClick={() => navigate(`/studio/${item.exId}`)}
                  className="group flex items-center gap-3.5 rounded-2xl bg-white/95 p-3.5 text-left text-slate-800 shadow-md transition hover:-translate-y-0.5 hover:bg-white"
                >
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white"
                    style={{ backgroundColor: item.color }}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm font-bold text-slate-900">{item.title}</span>
                      <span className="text-[11px] font-semibold text-[#185ABD] group-hover:underline">Mở ngay →</span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{item.sub}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Skillsbox / ICDL Dual Mode Highlight */}
      <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#185ABD]">
            <Laptop className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">1. Thực hành trên Trình duyệt</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Không cần cài sẵn Office: học sinh thao tác ngay trên Word Studio, Excel Studio, PowerPoint Studio với thanh Ribbon trực quan.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#107C41]">
            <UploadCloud className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">2. Thi lấy Đề &amp; Nộp File từ Máy tính</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Học hỏi mô hình Skillsbox / ICDL: Tải file mẫu (.docx, .xlsx, .pptx) về làm trên Microsoft Office thật, rồi tải lên để máy tự đọc &amp; chấm điểm.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">3. Tự động chấm 2 lớp (Thang 10)</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Lớp 1 (30%) kiểm tra kỹ thuật &amp; công thức ($); Lớp 2 (70%) kiểm tra kết quả, thử nghiệm đổi dữ liệu ẩn Excel và chỉ ra lỗi cần sửa.
            </p>
          </div>
        </div>
      </section>

      {/* Grade & Level Learning Path Filter */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900">Lộ trình học theo Khối lớp (6 – 9)</h2>
            <p className="text-sm text-slate-500">Chọn khối lớp của em để xem các chuyên đề lý thuyết và bài tập phù hợp</p>
          </div>
          <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
            {GRADES.map((g) => (
              <button
                key={g}
                onClick={() => setSelectedGrade(g)}
                className={`rounded-xl px-4 py-1.5 text-sm font-bold transition ${
                  selectedGrade === g
                    ? 'bg-[#185ABD] text-white shadow'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Lớp {g}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {LEVELS.map((lvl) => (
            <div
              key={lvl.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300"
            >
              <div>
                <span
                  className="inline-block rounded-full px-3 py-1 text-xs font-bold text-white"
                  style={{ backgroundColor: lvl.badgeColor }}
                >
                  Cấp độ: {lvl.label}
                </span>
                <h3 className="mt-3 font-display text-lg font-bold text-slate-900">
                  Lộ trình Lớp {selectedGrade} — {lvl.label}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {lvl.id === 'co-ban'
                    ? 'Nắm vững giao diện Ribbon, soạn thảo Word chuẩn, công thức Excel cơ bản và thiết kế Slide 16:9.'
                    : lvl.id === 'kha'
                    ? 'Thành thạo Bảng biểu, Header/Footer, hàm điều kiện IF/COUNTIF và hiệu ứng Transition/Animation.'
                    : 'Dự án tổng hợp trường học, chia cột báo, VLOOKUP, biểu đồ phân tích và trò chơi tương tác chuẩn IC3/MOS.'}
                </p>
              </div>
              <div className="mt-4 flex gap-2">
                <Link
                  to={`/ly-thuyet?grade=${selectedGrade}&level=${lvl.id}`}
                  className="flex-1 rounded-xl bg-slate-100 py-2 text-center text-xs font-bold text-slate-700 hover:bg-slate-200"
                >
                  Xem Lý thuyết
                </Link>
                <Link
                  to={`/thuc-hanh?grade=${selectedGrade}&level=${lvl.id}`}
                  className="flex-1 rounded-xl bg-[#185ABD] py-2 text-center text-xs font-bold text-white hover:bg-[#103E85]"
                >
                  Làm Thực hành
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 8 Drive Folders Roadmap */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900">
              8 Thư mục Học liệu đồng bộ Google Drive
            </h2>
            <p className="text-sm text-slate-500">
              Kho kiến thức chuẩn từ làm quen cơ bản đến dự án thực hành &amp; file mẫu đọc trực tiếp
            </p>
          </div>
          <Link to="/hoc-lieu" className="text-sm font-bold text-[#185ABD] hover:underline">
            Mở toàn bộ Kho Học liệu →
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {DRIVE_FOLDERS.map((folder) => {
            const Icon = FOLDER_ICONS[folder.icon] || FolderOpen;
            return (
              <Link
                key={folder.id}
                to={`/hoc-lieu?folder=${folder.id}`}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-[#185ABD]/40 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
                      style={{ backgroundColor: folder.color }}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                      Thư mục 0{folder.order}
                    </span>
                  </div>
                  <div className="mt-3 text-[11px] font-mono font-semibold text-slate-400">{folder.name}</div>
                  <h3 className="mt-0.5 font-display text-base font-bold text-slate-900 group-hover:text-[#185ABD]">
                    {folder.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">{folder.description}</p>
                </div>
                <div className="mt-3 flex flex-wrap gap-1">
                  {folder.grades.map((g) => (
                    <span key={g} className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      Lớp {g}
                    </span>
                  ))}
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
