import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Link2,
  Palette,
  Play,
  Plus,
  Shapes,
  Sparkles,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { PPT_THEMES, exportPowerPointPptxBuffer, parsePowerPointPptx } from '@shared/officeParsers.js';
import { triggerBlobDownload } from '../../services/api.js';

export default function PowerPointStudio({ state, onChange }) {
  const [ribbonTab, setRibbonTab] = useState('Home');
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [selectedElId, setSelectedElId] = useState(null);
  const [showSlideshow, setShowSlideshow] = useState(false);
  const [showSlideIdx, setShowSlideIdx] = useState(0);

  const canvasRef = useRef(null);
  const dragStateRef = useRef(null);

  const slides = state?.slides || [];
  const theme = PPT_THEMES[state?.theme || 'default'] || PPT_THEMES.default;
  const activeSlide = slides[activeSlideIdx] || slides[0];
  const selectedEl = activeSlide?.elements?.find((e) => e.id === selectedElId) || null;

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'F5') {
        e.preventDefault();
        setShowSlideIdx(0);
        setShowSlideshow(true);
      } else if (e.key === 'Escape' && showSlideshow) {
        setShowSlideshow(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showSlideshow]);

  const updateSlide = (idx, patch) => {
    const nextSlides = slides.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    onChange({ ...state, slides: nextSlides });
  };

  const updateElement = (elId, patch) => {
    if (!activeSlide) return;
    const nextEls = (activeSlide.elements || []).map((el) =>
      el.id === elId ? { ...el, ...patch } : el
    );
    updateSlide(activeSlideIdx, { elements: nextEls });
  };

  const addSlide = () => {
    const n = slides.length + 1;
    const newSlide = {
      id: `slide-${Date.now()}`,
      layout: 'title-content',
      transition: 'fade',
      elements: [
        {
          id: `el-${Date.now()}-1`,
          type: 'text',
          text: `Tiêu đề Slide ${n}`,
          x: 60,
          y: 50,
          w: 840,
          h: 70,
          fontSize: 32,
          bold: true,
          align: 'left',
          animation: 'none',
        },
        {
          id: `el-${Date.now()}-2`,
          type: 'text',
          text: '• Nội dung chính thứ nhất\n• Nội dung chính thứ hai',
          x: 60,
          y: 150,
          w: 820,
          h: 200,
          fontSize: 22,
          bold: false,
          align: 'left',
          animation: 'none',
        },
      ],
    };
    const next = [...slides, newSlide];
    onChange({ ...state, slides: next });
    setActiveSlideIdx(next.length - 1);
    setSelectedElId(null);
  };

  const deleteSlide = (idx) => {
    if (slides.length <= 1) return;
    const next = slides.filter((_, i) => i !== idx);
    onChange({ ...state, slides: next });
    setActiveSlideIdx(Math.max(0, idx - 1));
    setSelectedElId(null);
  };

  const addElement = (type) => {
    if (!activeSlide) return;
    const newEl =
      type === 'shape'
        ? {
            id: `el-${Date.now()}`,
            type: 'shape',
            shapeType: 'roundRect',
            text: 'Nút minh họa',
            x: 280,
            y: 340,
            w: 320,
            h: 70,
            fontSize: 18,
            bold: true,
            bg: theme.accent,
            color: '#FFFFFF',
            align: 'center',
            animation: 'none',
            hyperlinkSlide: '',
          }
        : {
            id: `el-${Date.now()}`,
            type: 'text',
            text: 'Khung văn bản mới',
            x: 100,
            y: 220,
            w: 500,
            h: 80,
            fontSize: 22,
            bold: false,
            align: 'left',
            animation: 'none',
          };
    updateSlide(activeSlideIdx, { elements: [...(activeSlide.elements || []), newEl] });
    setSelectedElId(newEl.id);
  };

  const deleteSelectedEl = () => {
    if (!activeSlide || !selectedElId) return;
    updateSlide(activeSlideIdx, {
      elements: activeSlide.elements.filter((el) => el.id !== selectedElId),
    });
    setSelectedElId(null);
  };

  // Drag / Resize handlers on 960x540 virtual space
  const startPointerAction = (e, el, mode) => {
    e.stopPropagation();
    setSelectedElId(el.id);
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const scaleX = 960 / rect.width;
    const scaleY = 540 / rect.height;
    dragStateRef.current = {
      elId: el.id,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origX: el.x,
      origY: el.y,
      origW: el.w,
      origH: el.h,
      scaleX,
      scaleY,
    };

    const onMove = (ev) => {
      const ds = dragStateRef.current;
      if (!ds) return;
      const dx = (ev.clientX - ds.startX) * ds.scaleX;
      const dy = (ev.clientY - ds.startY) * ds.scaleY;
      if (ds.mode === 'move') {
        updateElement(ds.elId, {
          x: Math.round(Math.max(0, Math.min(960 - ds.origW, ds.origX + dx))),
          y: Math.round(Math.max(0, Math.min(540 - ds.origH, ds.origY + dy))),
        });
      } else {
        updateElement(ds.elId, {
          w: Math.round(Math.max(80, Math.min(960 - ds.origX, ds.origW + dx))),
          h: Math.round(Math.max(40, Math.min(540 - ds.origY, ds.origH + dy))),
        });
      }
    };

    const onUp = () => {
      dragStateRef.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleExportPptx = async () => {
    const bytes = await exportPowerPointPptxBuffer(state);
    triggerBlobDownload(
      new Blob([bytes], {
        type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      }),
      'Bai-lam-PowerPoint-OfficeEdu.pptx'
    );
  };

  const handleImportPptx = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const ab = await file.arrayBuffer();
      const parsed = await parsePowerPointPptx(new Uint8Array(ab));
      onChange(parsed);
      setActiveSlideIdx(0);
      setSelectedElId(null);
    } catch (err) {
      alert('Không đọc được file .pptx: ' + err.message);
    }
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Ribbon Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#C43E1C] px-3 py-1.5 text-white">
        <div className="flex flex-wrap items-center gap-1">
          {['Home', 'Insert', 'Design', 'Transitions', 'Animations'].map((tab) => (
            <button
              key={tab}
              onClick={() => setRibbonTab(tab)}
              className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                ribbonTab === tab ? 'bg-white text-[#C43E1C]' : 'text-orange-100 hover:bg-white/15'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => {
              setShowSlideIdx(0);
              setShowSlideshow(true);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-[#FFAB19] px-3 py-1 text-[11px] font-bold text-slate-900 shadow hover:bg-amber-400"
          >
            <Play className="h-3.5 w-3.5" /> Trình chiếu (F5)
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-bold hover:bg-white/25">
            <Upload className="h-3.5 w-3.5" />
            Nhập .pptx
            <input type="file" accept=".pptx" onChange={handleImportPptx} className="hidden" />
          </label>
          <button
            onClick={handleExportPptx}
            className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-[#C43E1C] hover:bg-orange-50"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất .pptx
          </button>
        </div>
      </div>

      {/* Ribbon Toolbar */}
      <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs">
        {ribbonTab === 'Home' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={addSlide}
              className="inline-flex items-center gap-1 rounded-lg bg-[#C43E1C] px-3 py-1.5 font-bold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Thêm Slide mới
            </button>
            {selectedEl && (
              <>
                <button
                  onClick={() => updateElement(selectedEl.id, { bold: !selectedEl.bold })}
                  className={`rounded-lg border px-2.5 py-1 font-bold ${
                    selectedEl.bold ? 'border-[#C43E1C] bg-orange-50 text-[#C43E1C]' : 'border-slate-200 bg-white'
                  }`}
                >
                  B Đậm
                </button>
                <select
                  value={selectedEl.fontSize || 20}
                  onChange={(e) => updateElement(selectedEl.id, { fontSize: Number(e.target.value) })}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1 font-bold"
                >
                  {[14, 16, 18, 20, 22, 26, 30, 34, 40].map((sz) => (
                    <option key={sz} value={sz}>{sz} pt</option>
                  ))}
                </select>
                <button
                  onClick={deleteSelectedEl}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 font-bold text-[#DC2626]"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Xóa đối tượng
                </button>
              </>
            )}
          </div>
        )}

        {ribbonTab === 'Insert' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => addElement('text')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-100"
            >
              <Type className="h-4 w-4 text-[#185ABD]" /> Chèn Hộp văn bản (Text Box)
            </button>
            <button
              onClick={() => addElement('shape')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-100"
            >
              <Shapes className="h-4 w-4 text-[#C43E1C]" /> Chèn Hình khối / Nút bấm (Shape)
            </button>
          </div>
        )}

        {ribbonTab === 'Design' && (
          <div className="flex flex-wrap items-center gap-2">
            <Palette className="h-4 w-4 text-[#C43E1C]" />
            <span className="font-bold text-slate-600">Chọn Theme màu:</span>
            {Object.entries(PPT_THEMES).map(([id, t]) => (
              <button
                key={id}
                onClick={() => onChange({ ...state, theme: id })}
                className={`flex items-center gap-1.5 rounded-xl border px-3 py-1 font-bold transition ${
                  (state.theme || 'default') === id
                    ? 'border-[#C43E1C] ring-2 ring-[#C43E1C]/20'
                    : 'border-slate-200'
                }`}
                style={{ backgroundColor: t.bg, color: t.titleColor }}
              >
                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: t.accent }} />
                {t.name}
              </button>
            ))}
          </div>
        )}

        {ribbonTab === 'Transitions' && activeSlide && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-slate-600">Chuyển trang cho Slide {activeSlideIdx + 1}:</span>
            {[
              { id: 'none', label: 'Không có' },
              { id: 'fade', label: 'Fade (Mờ dần)' },
              { id: 'slide', label: 'Slide (Trượt)' },
              { id: 'wipe', label: 'Wipe (Quét)' },
            ].map((tr) => (
              <button
                key={tr.id}
                onClick={() => updateSlide(activeSlideIdx, { transition: tr.id })}
                className={`rounded-lg border px-3 py-1 font-bold ${
                  (activeSlide.transition || 'none') === tr.id
                    ? 'border-[#C43E1C] bg-[#C43E1C] text-white'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                {tr.label}
              </button>
            ))}
          </div>
        )}

        {ribbonTab === 'Animations' && (
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#C43E1C]" />
            {selectedEl ? (
              <>
                <span className="font-bold text-slate-600">Hoạt ảnh cho đối tượng đang chọn:</span>
                {[
                  { id: 'none', label: 'Không có' },
                  { id: 'fadeIn', label: 'Fade In' },
                  { id: 'flyIn', label: 'Fly In' },
                  { id: 'zoom', label: 'Zoom' },
                ].map((an) => (
                  <button
                    key={an.id}
                    onClick={() => updateElement(selectedEl.id, { animation: an.id })}
                    className={`rounded-lg border px-3 py-1 font-bold ${
                      (selectedEl.animation || 'none') === an.id
                        ? 'border-[#C43E1C] bg-[#C43E1C] text-white'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {an.label}
                  </button>
                ))}
              </>
            ) : (
              <span className="text-slate-500">Nhấp chọn một khung chữ hoặc hình khối trên Slide để gắn hoạt ảnh.</span>
            )}
          </div>
        )}
      </div>

      {/* Main 3-column Workspace */}
      <div className="grid min-h-[450px] bg-slate-100 lg:grid-cols-12">
        {/* Left: Slide Thumbnails */}
        <div className="studio-scrollbar max-h-[480px] space-y-2 overflow-y-auto border-r border-slate-200 bg-slate-50 p-2.5 lg:col-span-2">
          {slides.map((s, idx) => (
            <div
              key={s.id || idx}
              onClick={() => {
                setActiveSlideIdx(idx);
                setSelectedElId(null);
              }}
              className={`group relative cursor-pointer rounded-xl border p-2 transition ${
                idx === activeSlideIdx
                  ? 'border-[#C43E1C] bg-white ring-2 ring-[#C43E1C]/20'
                  : 'border-slate-200 bg-white/70 hover:bg-white'
              }`}
            >
              <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-slate-500">
                <span>Slide {idx + 1}</span>
                {s.transition && s.transition !== 'none' && (
                  <span className="rounded bg-orange-100 px-1 text-[#C43E1C]">{s.transition}</span>
                )}
              </div>
              <div
                className="flex aspect-video items-center justify-center overflow-hidden rounded-lg border border-slate-200 px-2 text-center text-[9px] font-bold"
                style={{ backgroundColor: s.bg || theme.bg, color: theme.titleColor }}
              >
                <span className="line-clamp-2">{s.elements?.[0]?.text || '(Trống)'}</span>
              </div>
              {slides.length > 1 && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteSlide(idx);
                  }}
                  className="absolute -right-1 -top-1 hidden rounded-full bg-white p-1 text-slate-400 shadow group-hover:block hover:text-[#DC2626]"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Center: 16:9 Slide Canvas */}
        <div className="flex items-center justify-center p-4 lg:col-span-7">
          {activeSlide && (
            <div
              ref={canvasRef}
              onClick={() => setSelectedElId(null)}
              style={{ backgroundColor: activeSlide.bg || theme.bg }}
              className="relative aspect-video w-full max-w-[740px] overflow-hidden rounded-xl border border-slate-300 shadow-lg"
            >
              {(activeSlide.elements || []).map((el) => {
                const isSel = el.id === selectedElId;
                const leftPct = (el.x / 960) * 100;
                const topPct = (el.y / 540) * 100;
                const widthPct = (el.w / 960) * 100;
                const heightPct = (el.h / 540) * 100;

                return (
                  <div
                    key={el.id}
                    onMouseDown={(e) => startPointerAction(e, el, 'move')}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedElId(el.id);
                    }}
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      width: `${widthPct}%`,
                      height: `${heightPct}%`,
                      backgroundColor: el.type === 'shape' ? el.bg || theme.accent : 'transparent',
                      color: el.color || (el.type === 'shape' ? '#FFFFFF' : theme.bodyColor),
                      fontSize: `${Math.max(10, Math.round((el.fontSize || 20) * 0.72))}px`,
                      fontWeight: el.bold ? 'bold' : 'normal',
                      textAlign: el.align || 'left',
                    }}
                    className={`absolute flex cursor-move select-none items-center justify-center overflow-hidden p-2 transition-shadow ${
                      el.type === 'shape' ? 'rounded-xl shadow-sm' : 'rounded-lg'
                    } ${
                      isSel
                        ? 'ring-2 ring-[#C43E1C] ring-offset-1'
                        : 'hover:ring-1 hover:ring-slate-400/60'
                    }`}
                  >
                    <div className="w-full whitespace-pre-wrap break-words leading-snug">{el.text}</div>

                    {el.hyperlinkSlide && (
                      <span className="absolute right-1 top-1 rounded bg-black/50 px-1 py-0.5 text-[9px] font-bold text-white">
                        → S{el.hyperlinkSlide}
                      </span>
                    )}

                    {isSel && (
                      <div
                        onMouseDown={(e) => startPointerAction(e, el, 'resize')}
                        title="Kéo để đổi kích thước"
                        className="absolute bottom-0 right-0 h-3.5 w-3.5 cursor-nwse-resize rounded-tl bg-[#C43E1C]"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Element Inspector (Text, Hyperlink, Position) */}
        <div className="border-l border-slate-200 bg-white p-3.5 lg:col-span-3">
          {selectedEl ? (
            <div className="space-y-3 text-xs">
              <div className="font-display text-sm font-bold text-slate-900">Thuộc tính đối tượng</div>
              <div>
                <label className="font-bold text-slate-600">Nội dung chữ</label>
                <textarea
                  rows={3}
                  value={selectedEl.text}
                  onChange={(e) => updateElement(selectedEl.id, { text: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2 text-xs outline-none focus:border-[#C43E1C]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-600">Căn lề</label>
                  <select
                    value={selectedEl.align || 'left'}
                    onChange={(e) => updateElement(selectedEl.id, { align: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5"
                  >
                    <option value="left">Trái</option>
                    <option value="center">Giữa</option>
                    <option value="right">Phải</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-600">Hoạt ảnh</label>
                  <select
                    value={selectedEl.animation || 'none'}
                    onChange={(e) => updateElement(selectedEl.id, { animation: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5"
                  >
                    <option value="none">Không</option>
                    <option value="fadeIn">Fade In</option>
                    <option value="flyIn">Fly In</option>
                    <option value="zoom">Zoom</option>
                  </select>
                </div>
              </div>

              {selectedEl.type === 'shape' && (
                <div>
                  <label className="font-bold text-slate-600">Màu nền khối (Shape Fill)</label>
                  <div className="mt-1 flex gap-1.5">
                    {['#185ABD', '#107C41', '#C43E1C', '#16A34A', '#DC2626', '#FFAB19'].map((clr) => (
                      <button
                        key={clr}
                        onClick={() => updateElement(selectedEl.id, { bg: clr })}
                        className="h-6 w-6 rounded-full border border-slate-300"
                        style={{ backgroundColor: clr }}
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-orange-200 bg-orange-50/50 p-2.5">
                <label className="flex items-center gap-1 font-bold text-[#C43E1C]">
                  <Link2 className="h-3.5 w-3.5" /> Liên kết Hyperlink chuyển Slide:
                </label>
                <select
                  value={selectedEl.hyperlinkSlide || ''}
                  onChange={(e) =>
                    updateElement(selectedEl.id, {
                      hyperlinkSlide: e.target.value ? Number(e.target.value) : '',
                    })
                  }
                  className="mt-1.5 w-full rounded-lg border border-orange-200 bg-white px-2 py-1.5 text-xs font-semibold"
                >
                  <option value="">-- Không liên kết --</option>
                  {slides.map((_, idx) => (
                    <option key={idx} value={idx + 1}>
                      Chuyển tới Slide {idx + 1}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-400">
              <p>Nhấp chọn một hộp chữ hoặc hình khối trên slide để sửa nội dung, kéo di chuyển hoặc gắn Hyperlink.</p>
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen F5 Slide Show Modal */}
      {showSlideshow && slides[showSlideIdx] && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950 p-4">
          <div className="mb-3 flex w-full max-w-5xl items-center justify-between text-white">
            <span className="text-xs font-bold text-slate-300">
              Chế độ Trình chiếu F5 — Slide {showSlideIdx + 1} / {slides.length} (Nhấn vào nút có Hyperlink để nhảy Slide)
            </span>
            <button
              onClick={() => setShowSlideshow(false)}
              className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
            >
              <X className="h-4 w-4" /> Thoát (Esc)
            </button>
          </div>

          <div
            key={slides[showSlideIdx].id}
            style={{ backgroundColor: slides[showSlideIdx].bg || theme.bg }}
            className="relative aspect-video w-full max-w-5xl overflow-hidden rounded-2xl shadow-2xl anim-fadeIn"
          >
            {(slides[showSlideIdx].elements || []).map((el) => {
              const animClass =
                el.animation === 'fadeIn'
                  ? 'anim-fadeIn'
                  : el.animation === 'flyIn'
                  ? 'anim-flyIn'
                  : el.animation === 'zoom'
                  ? 'anim-zoom'
                  : '';
              const hasLink = Boolean(el.hyperlinkSlide);
              return (
                <div
                  key={el.id}
                  onClick={() => {
                    if (hasLink) {
                      const target = Number(el.hyperlinkSlide) - 1;
                      if (target >= 0 && target < slides.length) setShowSlideIdx(target);
                    }
                  }}
                  style={{
                    left: `${(el.x / 960) * 100}%`,
                    top: `${(el.y / 540) * 100}%`,
                    width: `${(el.w / 960) * 100}%`,
                    height: `${(el.h / 540) * 100}%`,
                    backgroundColor: el.type === 'shape' ? el.bg || theme.accent : 'transparent',
                    color: el.color || (el.type === 'shape' ? '#FFFFFF' : theme.bodyColor),
                    fontSize: `${el.fontSize || 22}px`,
                    fontWeight: el.bold ? 'bold' : 'normal',
                    textAlign: el.align || 'left',
                  }}
                  className={`absolute flex items-center justify-center p-3 ${
                    el.type === 'shape' ? 'rounded-2xl shadow-md' : ''
                  } ${hasLink ? 'cursor-pointer transition hover:scale-105 hover:brightness-110' : ''} ${animClass}`}
                >
                  <div className="w-full whitespace-pre-wrap break-words">{el.text}</div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex items-center gap-3">
            <button
              onClick={() => setShowSlideIdx((i) => Math.max(0, i - 1))}
              disabled={showSlideIdx === 0}
              className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" /> Slide trước
            </button>
            <button
              onClick={() => setShowSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
              disabled={showSlideIdx === slides.length - 1}
              className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
            >
              Slide tiếp <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
