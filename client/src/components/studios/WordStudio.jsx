import React, { useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  BookMarked,
  Columns,
  Download,
  FileText,
  ImagePlus,
  Indent,
  Italic,
  Plus,
  Table2,
  Trash2,
  Underline,
  Upload,
} from 'lucide-react';
import { exportWordDocxBuffer, parseWordDocx } from '@shared/officeParsers.js';
import { triggerBlobDownload } from '../../services/api.js';

const FONTS = ['Times New Roman', 'Arial', 'Calibri', 'Be Vietnam Pro'];
const SIZES = [11, 12, 13, 14, 16, 18, 20, 24];

export default function WordStudio({ state, onChange }) {
  const [ribbonTab, setRibbonTab] = useState('Home');
  const [selectedPIdx, setSelectedPIdx] = useState(0);
  const [tableRowsInput, setTableRowsInput] = useState(5);
  const [tableColsInput, setTableColsInput] = useState(6);
  const [showToc, setShowToc] = useState(false);

  const paragraphs = state?.paragraphs || [];
  const tables = state?.tables || [];
  const margins = state?.pageSetup?.margins || { top: 2, bottom: 2, left: 3, right: 1.5 };
  const columns = Number(state?.pageSetup?.columns || 1);
  const activeP = paragraphs[selectedPIdx] || paragraphs[0];

  const updateParagraph = (idx, patch) => {
    const next = paragraphs.map((p, i) => (i === idx ? { ...p, ...patch } : p));
    onChange({ ...state, paragraphs: next });
  };

  const applyFontAll = (fontFamily) => {
    const next = paragraphs.map((p) => ({ ...p, fontFamily }));
    onChange({ ...state, defaultFont: fontFamily, paragraphs: next });
  };

  const addParagraph = () => {
    const newP = {
      id: `p-${Date.now()}`,
      text: 'Đoạn văn mới...',
      fontFamily: activeP?.fontFamily || state.defaultFont || 'Times New Roman',
      fontSize: activeP?.fontSize || 13,
      bold: false,
      italic: false,
      underline: false,
      align: 'left',
      lineSpacing: 1.3,
    };
    const next = [...paragraphs, newP];
    onChange({ ...state, paragraphs: next });
    setSelectedPIdx(next.length - 1);
  };

  const removeParagraph = (idx) => {
    if (paragraphs.length <= 1) return;
    const next = paragraphs.filter((_, i) => i !== idx);
    onChange({ ...state, paragraphs: next });
    setSelectedPIdx(Math.max(0, idx - 1));
  };

  const insertTable = () => {
    const rCount = Math.max(2, Math.min(12, Number(tableRowsInput) || 5));
    const cCount = Math.max(2, Math.min(8, Number(tableColsInput) || 6));
    const rows = Array.from({ length: rCount }, (_, r) =>
      Array.from({ length: cCount }, (__, c) => (r === 0 ? `Cột ${c + 1}` : ''))
    );
    onChange({ ...state, tables: [...tables, { rows }] });
  };

  const updateTableCell = (tIdx, rIdx, cIdx, val) => {
    const nextTables = tables.map((t, ti) => {
      if (ti !== tIdx) return t;
      const nextRows = t.rows.map((r, ri) =>
        ri === rIdx ? r.map((c, ci) => (ci === cIdx ? val : c)) : r
      );
      return { ...t, rows: nextRows };
    });
    onChange({ ...state, tables: nextTables });
  };

  const addTableRow = (tIdx) => {
    const nextTables = tables.map((t, ti) => {
      if (ti !== tIdx) return t;
      const colLen = t.rows[0]?.length || 3;
      return { ...t, rows: [...t.rows, Array(colLen).fill('')] };
    });
    onChange({ ...state, tables: nextTables });
  };

  const insertSampleImage = () => {
    const img = { id: `img-${Date.now()}`, name: 'Hình minh họa (20/11 & THCS)' };
    const nextImages = [...(state.images || []), img];
    const nextP = paragraphs.map((p, idx) =>
      idx === selectedPIdx ? { ...p, hasImage: true } : p
    );
    onChange({ ...state, images: nextImages, paragraphs: nextP });
  };

  const setMargins = (nextMargins) => {
    onChange({
      ...state,
      pageSetup: { ...(state.pageSetup || {}), margins: nextMargins },
    });
  };

  const handleExportDocx = async () => {
    const bytes = await exportWordDocxBuffer(state);
    triggerBlobDownload(
      new Blob([bytes], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }),
      'Bai-lam-Word-OfficeEdu.docx'
    );
  };

  const handleImportDocx = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const ab = await file.arrayBuffer();
      const parsed = await parseWordDocx(new Uint8Array(ab));
      onChange(parsed);
      setSelectedPIdx(0);
    } catch (err) {
      alert('Không đọc được file .docx: ' + err.message);
    }
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Ribbon Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#185ABD] px-3 py-1.5 text-white">
        <div className="flex items-center gap-1">
          {['Home', 'Insert', 'Layout', 'References'].map((tab) => (
            <button
              key={tab}
              onClick={() => setRibbonTab(tab)}
              className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                ribbonTab === tab ? 'bg-white text-[#185ABD]' : 'text-blue-100 hover:bg-white/15'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-bold hover:bg-white/25">
            <Upload className="h-3.5 w-3.5" />
            Nhập .docx
            <input type="file" accept=".docx" onChange={handleImportDocx} className="hidden" />
          </label>
          <button
            onClick={handleExportDocx}
            className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-[#185ABD] hover:bg-blue-50"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất .docx
          </button>
        </div>
      </div>

      {/* Ribbon Toolbar */}
      <div className="border-b border-slate-200 bg-slate-50 px-3 py-2">
        {ribbonTab === 'Home' && activeP && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeP.fontFamily || state.defaultFont || 'Times New Roman'}
              onChange={(e) => updateParagraph(selectedPIdx, { fontFamily: e.target.value })}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
            >
              {FONTS.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
            <button
              onClick={() => applyFontAll(activeP.fontFamily || 'Times New Roman')}
              title="Áp dụng phông chữ này cho toàn văn bản"
              className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-bold text-[#185ABD] hover:bg-blue-100"
            >
              Áp dụng toàn bài
            </button>

            <select
              value={activeP.fontSize || 13}
              onChange={(e) => updateParagraph(selectedPIdx, { fontSize: Number(e.target.value) })}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
            >
              {SIZES.map((s) => (
                <option key={s} value={s}>{s} pt</option>
              ))}
            </select>

            <div className="flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5">
              <button
                onClick={() => updateParagraph(selectedPIdx, { bold: !activeP.bold })}
                className={`rounded p-1.5 ${activeP.bold ? 'bg-blue-100 text-[#185ABD]' : 'text-slate-600 hover:bg-slate-100'}`}
                title="In đậm (Ctrl+B)"
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => updateParagraph(selectedPIdx, { italic: !activeP.italic })}
                className={`rounded p-1.5 ${activeP.italic ? 'bg-blue-100 text-[#185ABD]' : 'text-slate-600 hover:bg-slate-100'}`}
                title="In nghiêng (Ctrl+I)"
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => updateParagraph(selectedPIdx, { underline: !activeP.underline })}
                className={`rounded p-1.5 ${activeP.underline ? 'bg-blue-100 text-[#185ABD]' : 'text-slate-600 hover:bg-slate-100'}`}
                title="Gạch chân (Ctrl+U)"
              >
                <Underline className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5">
              {[
                { id: 'left', icon: AlignLeft, label: 'Căn trái' },
                { id: 'center', icon: AlignCenter, label: 'Căn giữa' },
                { id: 'right', icon: AlignRight, label: 'Căn phải' },
                { id: 'justify', icon: AlignJustify, label: 'Căn đều 2 bên' },
              ].map((a) => {
                const Icon = a.icon;
                return (
                  <button
                    key={a.id}
                    onClick={() => updateParagraph(selectedPIdx, { align: a.id })}
                    title={a.label}
                    className={`rounded p-1.5 ${activeP.align === a.id ? 'bg-blue-100 text-[#185ABD]' : 'text-slate-600 hover:bg-slate-100'}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1">
              <span className="text-[11px] font-semibold text-slate-500">Giãn dòng:</span>
              <select
                value={activeP.lineSpacing || 1.15}
                onChange={(e) => updateParagraph(selectedPIdx, { lineSpacing: Number(e.target.value) })}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
              >
                {[1.0, 1.15, 1.3, 1.5, 2.0].map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            </div>

            <button
              onClick={() =>
                updateParagraph(selectedPIdx, {
                  firstLineIndent: activeP.firstLineIndent ? 0 : 1.27,
                })
              }
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold ${
                activeP.firstLineIndent
                  ? 'border-[#185ABD] bg-blue-50 text-[#185ABD]'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
              title="Thụt đầu dòng 1.27cm"
            >
              <Indent className="h-3.5 w-3.5" />
              Thụt đầu dòng
            </button>

            <button
              onClick={addParagraph}
              className="inline-flex items-center gap-1 rounded-lg bg-[#185ABD] px-2.5 py-1 text-xs font-bold text-white hover:bg-[#103E85]"
            >
              <Plus className="h-3.5 w-3.5" /> Thêm đoạn
            </button>
          </div>
        )}

        {ribbonTab === 'Insert' && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1">
              <Table2 className="h-4 w-4 text-[#185ABD]" />
              <span className="text-xs font-bold">Bảng:</span>
              <input
                type="number"
                min={2}
                max={12}
                value={tableRowsInput}
                onChange={(e) => setTableRowsInput(e.target.value)}
                className="w-11 rounded border border-slate-200 px-1 py-0.5 text-center text-xs"
              />
              <span className="text-xs">×</span>
              <input
                type="number"
                min={2}
                max={8}
                value={tableColsInput}
                onChange={(e) => setTableColsInput(e.target.value)}
                className="w-11 rounded border border-slate-200 px-1 py-0.5 text-center text-xs"
              />
              <button
                onClick={insertTable}
                className="rounded-lg bg-[#185ABD] px-2.5 py-1 text-xs font-bold text-white"
              >
                Chèn Bảng
              </button>
            </div>

            <button
              onClick={insertSampleImage}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <ImagePlus className="h-4 w-4 text-[#107C41]" />
              Chèn Ảnh minh họa
            </button>

            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-slate-600">Header:</span>
              <input
                type="text"
                value={state.header || ''}
                onChange={(e) => onChange({ ...state, header: e.target.value })}
                placeholder="Tiêu đề đầu trang..."
                className="w-44 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-slate-600">Footer:</span>
              <input
                type="text"
                value={state.footer || ''}
                onChange={(e) => onChange({ ...state, footer: e.target.value })}
                placeholder="Chân trang..."
                className="w-36 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
              />
              <button
                onClick={() =>
                  onChange({
                    ...state,
                    footer: state.footer || 'Trang 1',
                    pageSetup: { ...(state.pageSetup || {}), pageNumber: !state.pageSetup?.pageNumber },
                  })
                }
                className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${
                  state.pageSetup?.pageNumber
                    ? 'border-[#185ABD] bg-blue-50 text-[#185ABD]'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                # Số trang
              </button>
            </div>
          </div>
        )}

        {ribbonTab === 'Layout' && (
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setMargins({ top: 2, bottom: 2, left: 3, right: 1.5 })}
              className="rounded-xl bg-[#185ABD] px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-[#103E85]"
            >
              Áp dụng Lề chuẩn NĐ 30/2020 (2 / 2 / 3 / 1.5 cm)
            </button>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {[
                { key: 'top', label: 'Trên' },
                { key: 'bottom', label: 'Dưới' },
                { key: 'left', label: 'Trái' },
                { key: 'right', label: 'Phải' },
              ].map((m) => (
                <label key={m.key} className="flex items-center gap-1 font-semibold text-slate-600">
                  {m.label}:
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="5"
                    value={margins[m.key]}
                    onChange={(e) => setMargins({ ...margins, [m.key]: Number(e.target.value) })}
                    className="w-14 rounded-lg border border-slate-300 bg-white px-1.5 py-1 text-center text-xs"
                  />
                  cm
                </label>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <Columns className="h-4 w-4 text-[#185ABD]" />
              <span className="text-xs font-bold text-slate-700">Chia cột:</span>
              {[1, 2, 3].map((c) => (
                <button
                  key={c}
                  onClick={() =>
                    onChange({
                      ...state,
                      pageSetup: { ...(state.pageSetup || {}), columns: c },
                    })
                  }
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                    columns === c ? 'bg-[#185ABD] text-white' : 'border border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {c} cột
                </button>
              ))}
            </div>
          </div>
        )}

        {ribbonTab === 'References' && (
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <BookMarked className="h-4 w-4 text-[#185ABD]" />
              <span>Tạo Mục lục tự động (Table of Contents) từ các đoạn tiêu đề in đậm.</span>
            </div>
            <button
              onClick={() => setShowToc(!showToc)}
              className="rounded-xl bg-[#185ABD] px-3 py-1.5 text-xs font-bold text-white"
            >
              {showToc ? 'Ẩn Mục lục' : 'Chèn / Xem Mục lục tự động'}
            </button>
          </div>
        )}
      </div>

      {/* A4 Page Simulation */}
      <div className="studio-scrollbar max-h-[640px] overflow-auto bg-slate-200/75 p-4 sm:p-6">
        <div
          className="mx-auto min-h-[580px] max-w-[794px] rounded-sm border border-slate-300 bg-white shadow-lg"
          style={{
            paddingTop: `${Math.max(16, margins.top * 14)}px`,
            paddingBottom: `${Math.max(16, margins.bottom * 14)}px`,
            paddingLeft: `${Math.max(20, margins.left * 14)}px`,
            paddingRight: `${Math.max(16, margins.right * 14)}px`,
          }}
        >
          {/* Header Zone */}
          {state.header && (
            <div className="mb-4 border-b border-dashed border-slate-200 pb-1 text-right text-xs italic text-slate-500">
              {state.header}
            </div>
          )}

          {/* Optional Auto TOC */}
          {showToc && (
            <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50/50 p-3">
              <div className="text-xs font-bold uppercase text-[#185ABD]">Mục lục tự động</div>
              <ul className="mt-1 space-y-0.5 text-xs text-slate-700">
                {paragraphs
                  .filter((p) => p.bold)
                  .map((p, i) => (
                    <li key={i} className="flex justify-between">
                      <span>• {p.text}</span>
                      <span>Trang 1</span>
                    </li>
                  ))}
              </ul>
            </div>
          )}

          {/* Paragraphs (supports multi-column layout after title if columns > 1) */}
          <div
            style={
              columns > 1
                ? { columnCount: columns, columnGap: '24px' }
                : undefined
            }
          >
            {paragraphs.map((p, idx) => {
              const isSelected = idx === selectedPIdx;
              return (
                <div
                  key={p.id || idx}
                  onClick={() => setSelectedPIdx(idx)}
                  className={`group relative mb-2 rounded-lg p-1.5 transition ${
                    isSelected ? 'ring-2 ring-[#185ABD]/40 bg-blue-50/20' : 'hover:bg-slate-50'
                  }`}
                >
                  <textarea
                    rows={Math.max(1, Math.ceil((p.text || '').length / 72))}
                    value={p.text}
                    onChange={(e) => updateParagraph(idx, { text: e.target.value })}
                    style={{
                      fontFamily: p.fontFamily || state.defaultFont || 'Times New Roman',
                      fontSize: `${p.fontSize || 13}px`,
                      fontWeight: p.bold ? 'bold' : 'normal',
                      fontStyle: p.italic ? 'italic' : 'normal',
                      textDecoration: p.underline ? 'underline' : 'none',
                      textAlign: p.align || 'left',
                      lineHeight: p.lineSpacing || 1.15,
                      textIndent: p.firstLineIndent ? `${p.firstLineIndent * 16}px` : undefined,
                    }}
                    className="w-full resize-none bg-transparent outline-none"
                  />
                  {p.hasImage && (
                    <div className="my-2 flex items-center justify-center rounded-xl border border-emerald-200 bg-gradient-to-r from-blue-50 to-emerald-50 p-4 text-xs font-bold text-[#107C41]">
                      <FileText className="mr-2 h-5 w-5" /> [Hình ảnh minh họa đã chèn]
                    </div>
                  )}
                  {paragraphs.length > 1 && isSelected && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        removeParagraph(idx);
                      }}
                      title="Xóa đoạn này"
                      className="absolute -right-2 -top-2 rounded-full bg-white p-1 text-slate-400 shadow hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Embedded Tables */}
          {tables.map((tbl, tIdx) => (
            <div key={tIdx} className="my-4 overflow-x-auto">
              <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>Bảng {tIdx + 1} ({tbl.rows.length} dòng × {tbl.rows[0]?.length || 0} cột)</span>
                <div className="flex gap-2">
                  <button onClick={() => addTableRow(tIdx)} className="text-[#185ABD] hover:underline">+ Thêm dòng</button>
                  <button
                    onClick={() => onChange({ ...state, tables: tables.filter((_, i) => i !== tIdx) })}
                    className="text-[#DC2626] hover:underline"
                  >
                    Xóa bảng
                  </button>
                </div>
              </div>
              <table className="w-full border-collapse border border-slate-400 text-xs">
                <tbody>
                  {tbl.rows.map((row, rIdx) => (
                    <tr key={rIdx} className={rIdx === 0 ? 'bg-blue-50 font-bold' : ''}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="border border-slate-400 p-0">
                          <input
                            type="text"
                            value={typeof cell === 'string' ? cell : cell?.text || ''}
                            onChange={(e) => updateTableCell(tIdx, rIdx, cIdx, e.target.value)}
                            className={`w-full bg-transparent px-2 py-1.5 outline-none focus:bg-amber-50 ${
                              rIdx === 0 ? 'text-center font-bold' : ''
                            }`}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

          {/* Standalone images */}
          {(state.images || []).length > 0 && !paragraphs.some((p) => p.hasImage) && (
            <div className="my-3 flex items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-bold text-[#107C41]">
              [Hình ảnh minh họa ({state.images.length} ảnh)]
            </div>
          )}

          {/* Footer Zone */}
          {(state.footer || state.pageSetup?.pageNumber) && (
            <div className="mt-8 border-t border-dashed border-slate-200 pt-2 text-center text-xs text-slate-500">
              {state.footer || 'Trang 1'}
            </div>
          )}
        </div>
      </div>

      {/* Status Bar */}
      <div className="flex flex-wrap items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-1.5 text-[11px] font-medium text-slate-500">
        <span>
          Lề A4: Trên {margins.top}cm • Dưới {margins.bottom}cm • Trái {margins.left}cm • Phải {margins.right}cm | {columns} cột
        </span>
        <span>
          {paragraphs.length} đoạn • {tables.length} bảng • Phông: {activeP?.fontFamily || state.defaultFont}
        </span>
      </div>
    </div>
  );
}
