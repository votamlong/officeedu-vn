import React, { useMemo, useState } from 'react';
import {
  ArrowDownAZ,
  ArrowUpZA,
  BarChart3,
  Bold,
  Download,
  Filter,
  Grid,
  PaintBucket,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import { Bar, Line, Pie } from 'react-chartjs-2';
import { evaluateSheet, expandRange, indexToColLetter } from '@shared/excelEngine.js';
import { exportExcelXlsxBuffer, parseExcelXlsx } from '@shared/officeParsers.js';
import { triggerBlobDownload } from '../../services/api.js';

ChartJS.register(CategoryScale, LinearScale, BarElement, PointElement, LineElement, ArcElement, Title, Tooltip, Legend);

const COLS = Array.from({ length: 26 }, (_, i) => indexToColLetter(i)); // A..Z
const ROWS = Array.from({ length: 50 }, (_, i) => i + 1); // 1..50

export default function ExcelStudio({ state, onChange }) {
  const [ribbonTab, setRibbonTab] = useState('Home');
  const [selectedCell, setSelectedCell] = useState('F3');
  const [editingCell, setEditingCell] = useState(null);
  const [draftInput, setDraftInput] = useState('');
  const [filterText, setFilterText] = useState('');

  // Chart creator inputs
  const [chartType, setChartType] = useState('bar');
  const [chartTitle, setChartTitle] = useState('Doanh thu bán hàng theo tháng');
  const [labelRange, setLabelRange] = useState('A3:A6');
  const [dataRange, setDataRange] = useState('D3:D6');

  const cells = state?.cells || {};
  const charts = state?.charts || [];

  const evalResult = useMemo(() => evaluateSheet(cells), [cells]);

  const activeCellObj = cells[selectedCell] || {};
  const activeRaw = activeCellObj.formula || (activeCellObj.value !== undefined ? String(activeCellObj.value) : '');

  const selectCell = (key) => {
    setSelectedCell(key);
    setEditingCell(null);
  };

  const commitValue = (key, rawText) => {
    const trimmed = String(rawText ?? '');
    const nextCells = { ...cells };
    const existing = nextCells[key] || {};
    if (trimmed.startsWith('=')) {
      nextCells[key] = { ...existing, formula: trimmed, value: '' };
    } else {
      const num = trimmed !== '' && !Number.isNaN(Number(trimmed)) ? Number(trimmed) : trimmed;
      nextCells[key] = { ...existing, formula: '', value: num };
    }
    onChange({ ...state, cells: nextCells });
  };

  const updateCellProp = (key, propPatch) => {
    const nextCells = {
      ...cells,
      [key]: { ...(cells[key] || { value: '' }), ...propPatch },
    };
    onChange({ ...state, cells: nextCells });
  };

  const insertFormulaTemplate = (tpl) => {
    commitValue(selectedCell, tpl);
  };

  const toggleDollarInFormula = () => {
    if (!activeRaw.startsWith('=')) return;
    const toggled = activeRaw.includes('$')
      ? activeRaw.replace(/\$/g, '')
      : activeRaw.replace(/([A-Z]{1,2})(\d+)/g, '$$$1$$$2');
    commitValue(selectedCell, toggled);
  };

  const handleSortCol = (ascending = true) => {
    // Sorts rows 3..6 on the selected column if data rows exist
    const colMatch = selectedCell.match(/^([A-Z]+)(\d+)$/);
    if (!colMatch) return;
    const col = colMatch[1];
    const dataRows = [3, 4, 5, 6];
    const rowData = dataRows.map((r) => {
      const rowObj = {};
      for (const c of COLS.slice(0, 10)) {
        const k = `${c}${r}`;
        if (cells[k]) rowObj[c] = cells[k];
      }
      return {
        sortVal: evalResult.values[`${col}${r}`] ?? '',
        rowObj,
      };
    });

    rowData.sort((a, b) => {
      const na = Number(a.sortVal);
      const nb = Number(b.sortVal);
      if (!Number.isNaN(na) && !Number.isNaN(nb)) {
        return ascending ? na - nb : nb - na;
      }
      return ascending
        ? String(a.sortVal).localeCompare(String(b.sortVal), 'vi')
        : String(b.sortVal).localeCompare(String(a.sortVal), 'vi');
    });

    const nextCells = { ...cells };
    dataRows.forEach((r, idx) => {
      for (const c of COLS.slice(0, 10)) {
        const k = `${c}${r}`;
        if (rowData[idx].rowObj[c]) nextCells[k] = rowData[idx].rowObj[c];
        else delete nextCells[k];
      }
    });
    onChange({ ...state, cells: nextCells });
  };

  const handleAddChart = () => {
    const newChart = {
      id: `chart-${Date.now()}`,
      type: chartType,
      title: chartTitle || 'Biểu đồ số liệu',
      labelRange: labelRange.toUpperCase(),
      dataRange: dataRange.toUpperCase(),
    };
    onChange({ ...state, charts: [newChart] });
  };

  const handleExportXlsx = () => {
    const bytes = exportExcelXlsxBuffer(state);
    triggerBlobDownload(
      new Blob([bytes], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      'Bai-lam-Excel-OfficeEdu.xlsx'
    );
  };

  const handleImportXlsx = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const ab = await file.arrayBuffer();
      const parsed = await parseExcelXlsx(new Uint8Array(ab));
      onChange(parsed);
    } catch (err) {
      alert('Không đọc được file .xlsx: ' + err.message);
    }
  };

  const buildChartData = (ch) => {
    const [lStart, lEnd] = (ch.labelRange || 'A3:A6').split(':');
    const [dStart, dEnd] = (ch.dataRange || 'D3:D6').split(':');
    const lKeys = lStart && lEnd ? expandRange(lStart, lEnd) : [];
    const dKeys = dStart && dEnd ? expandRange(dStart, dEnd) : [];
    const labels = lKeys.map((k) => String(evalResult.values[k] ?? k));
    const values = dKeys.map((k) => Number(evalResult.values[k]) || 0);
    return {
      labels,
      datasets: [
        {
          label: ch.title || 'Giá trị',
          data: values,
          backgroundColor:
            ch.type === 'pie'
              ? ['#185ABD', '#107C41', '#FFAB19', '#C43E1C', '#6366F1']
              : 'rgba(16, 124, 65, 0.8)',
          borderColor: '#107C41',
          borderWidth: 2,
        },
      ],
    };
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Ribbon Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#107C41] px-3 py-1.5 text-white">
        <div className="flex items-center gap-1">
          {['Home', 'Insert', 'Formulas', 'Data'].map((tab) => (
            <button
              key={tab}
              onClick={() => setRibbonTab(tab)}
              className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                ribbonTab === tab ? 'bg-white text-[#107C41]' : 'text-emerald-100 hover:bg-white/15'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-bold hover:bg-white/25">
            <Upload className="h-3.5 w-3.5" />
            Nhập .xlsx
            <input type="file" accept=".xlsx" onChange={handleImportXlsx} className="hidden" />
          </label>
          <button
            onClick={handleExportXlsx}
            className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-[#107C41] hover:bg-emerald-50"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất .xlsx
          </button>
        </div>
      </div>

      {/* Ribbon Toolbar */}
      <div className="border-b border-slate-200 bg-slate-50 px-3 py-2">
        {ribbonTab === 'Home' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => updateCellProp(selectedCell, { bold: !activeCellObj.bold })}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold ${
                activeCellObj.bold ? 'border-[#107C41] bg-emerald-50 text-[#107C41]' : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              <Bold className="h-3.5 w-3.5" /> Đậm
            </button>
            <button
              onClick={() => updateCellProp(selectedCell, { border: !activeCellObj.border })}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold ${
                activeCellObj.border ? 'border-[#107C41] bg-emerald-50 text-[#107C41]' : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              <Grid className="h-3.5 w-3.5" /> Kẻ viền
            </button>
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs">
              <PaintBucket className="h-3.5 w-3.5 text-slate-500" />
              {[
                { label: 'Trắng', val: '' },
                { label: 'Xanh lá', val: '#EAF6EF' },
                { label: 'Vàng', val: '#FEF3C7' },
                { label: 'Xanh dương', val: '#EBF3FC' },
              ].map((bg) => (
                <button
                  key={bg.label}
                  onClick={() => updateCellProp(selectedCell, { bg: bg.val })}
                  className="h-4 w-4 rounded border border-slate-300"
                  style={{ backgroundColor: bg.val || '#FFFFFF' }}
                  title={`Tô nền ${bg.label}`}
                />
              ))}
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[11px] font-bold text-slate-500">Định dạng số:</span>
              {[
                { id: 'general', label: 'Chung' },
                { id: 'vnd', label: 'VNĐ (₫)' },
                { id: 'percent', label: '%' },
                { id: 'number', label: 'Số (0.00)' },
              ].map((fmt) => (
                <button
                  key={fmt.id}
                  onClick={() => updateCellProp(selectedCell, { format: fmt.id })}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${
                    (activeCellObj.format || 'general') === fmt.id
                      ? 'border-[#107C41] bg-[#107C41] text-white'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {ribbonTab === 'Formulas' && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-bold text-slate-600">Chèn nhanh hàm:</span>
            {[
              { label: 'SUM', tpl: '=SUM(C3:E3)' },
              { label: 'AVERAGE', tpl: '=AVERAGE(C3:E3)' },
              { label: 'MAX', tpl: '=MAX(G3:G6)' },
              { label: 'MIN', tpl: '=MIN(G3:G6)' },
              { label: 'IF', tpl: '=IF(D3>=500000,"Đạt","Chưa đạt")' },
              { label: 'COUNTIF ($)', tpl: '=COUNTIF($E$3:$E$6,"Đạt")' },
              { label: 'VLOOKUP', tpl: '=VLOOKUP(A3,$G$3:$H$6,2,0)' },
            ].map((fn) => (
              <button
                key={fn.label}
                onClick={() => insertFormulaTemplate(fn.tpl)}
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono text-xs font-bold text-[#107C41] hover:bg-emerald-100"
              >
                {fn.label}
              </button>
            ))}
            <button
              onClick={toggleDollarInFormula}
              className="rounded-lg bg-[#107C41] px-2.5 py-1 font-mono text-xs font-bold text-white"
              title="Bật/tắt địa chỉ tuyệt đối $ (F4)"
            >
              $ (F4)
            </button>
          </div>
        )}

        {ribbonTab === 'Insert' && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <BarChart3 className="h-4 w-4 text-[#107C41]" />
            <select
              value={chartType}
              onChange={(e) => setChartType(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 font-bold"
            >
              <option value="bar">Biểu đồ Cột (Bar)</option>
              <option value="line">Biểu đồ Đường (Line)</option>
              <option value="pie">Biểu đồ Tròn (Pie)</option>
            </select>
            <input
              type="text"
              value={chartTitle}
              onChange={(e) => setChartTitle(e.target.value)}
              placeholder="Tiêu đề biểu đồ..."
              className="w-44 rounded-lg border border-slate-300 bg-white px-2 py-1"
            />
            <label className="flex items-center gap-1 font-semibold">
              Nhãn:
              <input
                type="text"
                value={labelRange}
                onChange={(e) => setLabelRange(e.target.value)}
                className="w-16 rounded-lg border border-slate-300 bg-white px-1.5 py-1 font-mono uppercase"
              />
            </label>
            <label className="flex items-center gap-1 font-semibold">
              Số liệu:
              <input
                type="text"
                value={dataRange}
                onChange={(e) => setDataRange(e.target.value)}
                className="w-16 rounded-lg border border-slate-300 bg-white px-1.5 py-1 font-mono uppercase"
              />
            </label>
            <button
              onClick={handleAddChart}
              className="rounded-lg bg-[#107C41] px-3 py-1 font-bold text-white hover:bg-[#0A542B]"
            >
              Tạo / Cập nhật Biểu đồ
            </button>
          </div>
        )}

        {ribbonTab === 'Data' && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              onClick={() => handleSortCol(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1 font-bold text-slate-700 hover:bg-slate-100"
            >
              <ArrowDownAZ className="h-4 w-4 text-[#107C41]" /> Sắp xếp Tăng dần
            </button>
            <button
              onClick={() => handleSortCol(false)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1 font-bold text-slate-700 hover:bg-slate-100"
            >
              <ArrowUpZA className="h-4 w-4 text-[#107C41]" /> Sắp xếp Giảm dần
            </button>
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1">
              <Filter className="h-3.5 w-3.5 text-[#107C41]" />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Lọc nhanh dòng chứa chữ..."
                className="w-40 bg-transparent outline-none"
              />
            </div>
          </div>
        )}
      </div>

      {/* Formula Bar */}
      <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-3 py-1.5">
        <div className="w-14 rounded-lg border border-slate-200 bg-slate-100 py-1 text-center font-mono text-xs font-bold text-slate-800">
          {selectedCell}
        </div>
        <span className="font-serif text-sm font-bold italic text-slate-400">fx</span>
        <input
          type="text"
          aria-label="Thanh công thức"
          value={editingCell === selectedCell ? draftInput : activeRaw}
          onFocus={() => {
            setEditingCell(selectedCell);
            setDraftInput(activeRaw);
          }}
          onChange={(e) => {
            setEditingCell(selectedCell);
            setDraftInput(e.target.value);
            commitValue(selectedCell, e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitValue(selectedCell, draftInput);
              setEditingCell(null);
            }
          }}
          placeholder="Nhập giá trị hoặc công thức bắt đầu bằng = (VD: =SUM(C3:E3))"
          className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1 font-mono text-xs text-slate-800 outline-none focus:border-[#107C41]"
        />
        <span className="hidden text-[11px] font-semibold text-slate-500 sm:inline">
          Kết quả: <strong className="text-[#107C41]">{evalResult.formatted[selectedCell] || '—'}</strong>
        </span>
      </div>

      {/* Spreadsheet Grid (A-Z x 1-50) */}
      <div className="studio-scrollbar max-h-[420px] overflow-auto bg-white">
        <table className="border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-slate-100">
            <tr>
              <th className="sticky left-0 z-20 w-10 border border-slate-300 bg-slate-200 py-1 text-center font-bold text-slate-600" />
              {COLS.map((c) => (
                <th
                  key={c}
                  className={`min-w-[96px] border border-slate-300 py-1 text-center font-bold ${
                    selectedCell.startsWith(c) && /^\d+$/.test(selectedCell.slice(c.length))
                      ? 'bg-emerald-100 text-[#107C41]'
                      : 'text-slate-600'
                  }`}
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => {
              if (filterText.trim() && r >= 3) {
                const rowMatches = COLS.slice(0, 10).some((c) =>
                  String(evalResult.values[`${c}${r}`] ?? '')
                    .toLowerCase()
                    .includes(filterText.trim().toLowerCase())
                );
                if (!rowMatches) return null;
              }
              return (
                <tr key={r}>
                  <td className="sticky left-0 z-10 border border-slate-300 bg-slate-100 px-2 py-1 text-center font-bold text-slate-500">
                    {r}
                  </td>
                  {COLS.map((c) => {
                    const key = `${c}${r}`;
                    const cell = cells[key];
                    const isSel = selectedCell === key;
                    const isEd = editingCell === key;
                    const disp = evalResult.formatted[key] ?? '';
                    const isFormula = Boolean(cell?.formula && cell.formula.startsWith('='));
                    const isNumeric = typeof evalResult.values[key] === 'number';
                    return (
                      <td
                        key={key}
                        onClick={() => selectCell(key)}
                        onDoubleClick={() => {
                          setSelectedCell(key);
                          setEditingCell(key);
                          setDraftInput(cell?.formula || (cell?.value !== undefined ? String(cell.value) : ''));
                        }}
                        style={{
                          backgroundColor: cell?.bg || '#FFFFFF',
                          fontWeight: cell?.bold ? 'bold' : 'normal',
                        }}
                        className={`relative h-7 min-w-[96px] max-w-[160px] cursor-cell border px-1.5 py-0.5 ${
                          cell?.border ? 'border-slate-500' : 'border-slate-200'
                        } ${isSel ? 'ring-2 ring-inset ring-[#107C41]' : ''}`}
                      >
                        {isEd ? (
                          <input
                            autoFocus
                            value={draftInput}
                            onChange={(e) => setDraftInput(e.target.value)}
                            onBlur={() => {
                              commitValue(key, draftInput);
                              setEditingCell(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                commitValue(key, draftInput);
                                setEditingCell(null);
                                if (r < 50) setSelectedCell(`${c}${r + 1}`);
                              } else if (e.key === 'Escape') {
                                setEditingCell(null);
                              }
                            }}
                            className="h-full w-full bg-white font-mono text-xs outline-none"
                          />
                        ) : (
                          <div
                            className={`truncate ${isNumeric ? 'text-right' : 'text-left'} ${
                              isFormula ? 'text-[#107C41]' : 'text-slate-800'
                            }`}
                            title={isFormula ? `Công thức: ${cell.formula}` : disp}
                          >
                            {disp}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Embedded Chart Preview */}
      {charts.length > 0 && (
        <div className="border-t border-slate-200 bg-slate-50 p-4">
          <div className="grid gap-4 md:grid-cols-2">
            {charts.map((ch) => {
              const data = buildChartData(ch);
              return (
                <div key={ch.id} className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="mb-2 flex items-center justify-between">
                    <h4 className="font-display text-sm font-bold text-slate-800">{ch.title}</h4>
                    <button
                      onClick={() => onChange({ ...state, charts: charts.filter((x) => x.id !== ch.id) })}
                      className="text-slate-400 hover:text-[#DC2626]"
                      title="Xóa biểu đồ"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="h-52">
                    {ch.type === 'pie' ? (
                      <Pie data={data} options={{ maintainAspectRatio: false }} />
                    ) : ch.type === 'line' ? (
                      <Line data={data} options={{ maintainAspectRatio: false }} />
                    ) : (
                      <Bar data={data} options={{ maintainAspectRatio: false }} />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
