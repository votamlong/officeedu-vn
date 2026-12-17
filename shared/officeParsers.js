import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  Header,
  Footer,
  AlignmentType,
  WidthType,
  ImageRun,
  BorderStyle,
} from 'docx';
import PptxGenJS from 'pptxgenjs';
import { evaluateSheet } from './excelEngine.js';

// Tiny valid 1x1 PNG (blue accent pixel) for embedding placeholder images in exported docx
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFklEQVR42mNk+M9Qz0AEYBxVSF+FAP5FD6H1kU0UAAAAAElFTkSuQmCC';

function decodeXmlEntities(str = '') {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function twipsToCm(twips) {
  return Number(((Number(twips) || 0) / 566.929).toFixed(2));
}

function cmToTwips(cm) {
  return Math.round((Number(cm) || 0) * 566.929);
}

// =========================================================================
// WORD: Export & Parse (.docx)
// =========================================================================
export async function exportWordDocxBuffer(wordState) {
  const margins = wordState?.pageSetup?.margins || { top: 2, bottom: 2, left: 3, right: 1.5 };
  const columns = Number(wordState?.pageSetup?.columns || 1);
  const defaultFont = wordState?.defaultFont || 'Times New Roman';

  const alignMap = {
    left: AlignmentType.LEFT,
    center: AlignmentType.CENTER,
    right: AlignmentType.RIGHT,
    justify: AlignmentType.BOTH,
  };

  const children = [];

  for (const p of wordState?.paragraphs || []) {
    const runs = [
      new TextRun({
        text: p.text || '',
        font: p.fontFamily || defaultFont,
        size: Math.round((Number(p.fontSize || 13)) * 2),
        bold: Boolean(p.bold),
        italics: Boolean(p.italic),
        underline: p.underline ? {} : undefined,
        color: p.color ? p.color.replace('#', '') : '1E293B',
      }),
    ];

    if (p.hasImage) {
      const imgBytes = Uint8Array.from(atob(TINY_PNG_BASE64), (c) => c.charCodeAt(0));
      runs.push(
        new ImageRun({
          data: imgBytes,
          transformation: { width: 120, height: 80 },
          type: 'png',
        })
      );
    }

    children.push(
      new Paragraph({
        alignment: alignMap[p.align || 'left'] || AlignmentType.LEFT,
        spacing: {
          line: Math.round((Number(p.lineSpacing || 1.15)) * 240),
          after: 120,
        },
        indent: p.firstLineIndent ? { firstLine: cmToTwips(p.firstLineIndent) } : undefined,
        children: runs,
      })
    );
  }

  for (const tbl of wordState?.tables || []) {
    const rows = (tbl.rows || []).map(
      (r, rIdx) =>
        new TableRow({
          children: r.map((cell) => {
            const cellText = typeof cell === 'string' ? cell : cell?.text || '';
            return new TableCell({
              borders: {
                top: { style: BorderStyle.SINGLE, size: 4, color: '64748B' },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: '64748B' },
                left: { style: BorderStyle.SINGLE, size: 4, color: '64748B' },
                right: { style: BorderStyle.SINGLE, size: 4, color: '64748B' },
              },
              children: [
                new Paragraph({
                  alignment: rIdx === 0 ? AlignmentType.CENTER : AlignmentType.LEFT,
                  children: [
                    new TextRun({
                      text: cellText,
                      font: defaultFont,
                      size: 24,
                      bold: rIdx === 0,
                    }),
                  ],
                }),
              ],
            });
          }),
        })
    );
    if (rows.length > 0) {
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows,
        })
      );
    }
  }

  if ((wordState?.images || []).length > 0 && !(wordState?.paragraphs || []).some((p) => p.hasImage)) {
    const imgBytes = Uint8Array.from(atob(TINY_PNG_BASE64), (c) => c.charCodeAt(0));
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new ImageRun({
            data: imgBytes,
            transformation: { width: 160, height: 100 },
            type: 'png',
          }),
        ],
      })
    );
  }

  const sectionProps = {
    page: {
      margin: {
        top: cmToTwips(margins.top),
        bottom: cmToTwips(margins.bottom),
        left: cmToTwips(margins.left),
        right: cmToTwips(margins.right),
      },
    },
  };
  if (columns > 1) {
    sectionProps.column = { count: columns, space: 420 };
  }

  const headers = wordState?.header
    ? {
        default: new Header({
          children: [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [new TextRun({ text: wordState.header, font: defaultFont, size: 20, italics: true })],
            }),
          ],
        }),
      }
    : undefined;

  const footerText = wordState?.footer || (wordState?.pageSetup?.pageNumber ? 'Trang 1' : '');
  const footers = footerText
    ? {
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ text: footerText, font: defaultFont, size: 20 })],
            }),
          ],
        }),
      }
    : undefined;

  const doc = new Document({
    sections: [
      {
        properties: sectionProps,
        headers,
        footers,
        children,
      },
    ],
  });

  const ab = await Packer.toArrayBuffer(doc);
  return new Uint8Array(ab);
}

export async function parseWordDocx(inputBuffer) {
  const zip = await JSZip.loadAsync(inputBuffer);
  const docXml = await zip.file('word/document.xml')?.async('string');
  if (!docXml) throw new Error('Tệp .docx không hợp lệ (thiếu word/document.xml)');

  // Check styles.xml for document-level default font & size
  const stylesXml = (await zip.file('word/styles.xml')?.async('string')) || '';
  const styleDefaultFontMatch = stylesXml.match(/<w:rFonts[^>]*w:(?:ascii|hAnsi|cs)="([^"]+)"/);
  const styleDefaultSzMatch = stylesXml.match(/<w:sz\s+w:val="(\d+)"/);
  const fallbackFont = styleDefaultFontMatch ? styleDefaultFontMatch[1] : 'Times New Roman';
  const fallbackSize = styleDefaultSzMatch ? Number(styleDefaultSzMatch[1]) / 2 : 13;

  // Extract header & footer XML
  let header = '';
  let footer = '';
  for (const fname of Object.keys(zip.files)) {
    if (/^word\/header\d*\.xml$/i.test(fname)) {
      const hXml = await zip.file(fname).async('string');
      const texts = [...hXml.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)].map((m) => decodeXmlEntities(m[1]));
      header += texts.join('');
    }
    if (/^word\/footer\d*\.xml$/i.test(fname)) {
      const fXml = await zip.file(fname).async('string');
      const texts = [...fXml.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)].map((m) => decodeXmlEntities(m[1]));
      footer += texts.join('');
    }
  }

  // Extract page setup (margins & columns)
  const marMatch = docXml.match(/<w:pgMar\b([^>]*)\/>/);
  const margins = { top: 2, bottom: 2, left: 3, right: 1.5 };
  if (marMatch) {
    const attrs = marMatch[1];
    const getAttr = (name) => {
      const m = attrs.match(new RegExp(`w:${name}="(\\d+)"`));
      return m ? twipsToCm(m[1]) : null;
    };
    margins.top = getAttr('top') ?? 2;
    margins.bottom = getAttr('bottom') ?? 2;
    margins.left = getAttr('left') ?? 3;
    margins.right = getAttr('right') ?? 1.5;
  }

  const colMatch = docXml.match(/<w:cols\b[^>]*w:num="(\d+)"/);
  const columns = colMatch ? Number(colMatch[1]) : 1;

  // Extract tables separately and remove table blocks before scanning top-level paragraphs
  const tables = [];
  const tblRegex = /<w:tbl\b[\s\S]*?<\/w:tbl>/g;
  const tblBlocks = docXml.match(tblRegex) || [];
  for (const tblXml of tblBlocks) {
    const rows = [];
    const trRegex = /<w:tr\b[\s\S]*?<\/w:tr>/g;
    for (const trXml of tblXml.match(trRegex) || []) {
      const cells = [];
      const tcRegex = /<w:tc\b[\s\S]*?<\/w:tc>/g;
      for (const tcXml of trXml.match(tcRegex) || []) {
        const text = [...tcXml.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)]
          .map((m) => decodeXmlEntities(m[1]))
          .join('');
        cells.push(text);
      }
      if (cells.length > 0) rows.push(cells);
    }
    if (rows.length > 0) tables.push({ rows });
  }

  const docWithoutTables = docXml.replace(tblRegex, '');
  const paragraphs = [];
  const images = [];
  const pRegex = /<w:p\b[\s\S]*?<\/w:p>/g;

  for (const pXml of docWithoutTables.match(pRegex) || []) {
    const text = [...pXml.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)]
      .map((m) => decodeXmlEntities(m[1]))
      .join('');

    const hasDrawing = /<w:drawing\b|<w:pict\b/.test(pXml);
    if (hasDrawing) {
      images.push({ id: `img-${images.length + 1}`, name: `Hình ${images.length + 1}` });
    }
    if (!text.trim() && !hasDrawing) continue;

    const jcMatch = pXml.match(/<w:jc\s+w:val="([^"]+)"/);
    let align = 'left';
    if (jcMatch) {
      if (jcMatch[1] === 'both') align = 'justify';
      else if (['center', 'right', 'left'].includes(jcMatch[1])) align = jcMatch[1];
    }

    const fontMatch = pXml.match(/<w:rFonts[^>]*w:(?:ascii|hAnsi|cs)="([^"]+)"/);
    const szMatch = pXml.match(/<w:sz\s+w:val="(\d+)"/);
    const bold = /<w:b(?:\s+w:val="(?:true|1)")?\s*\/>/.test(pXml) && !/<w:b\s+w:val="(?:false|0)"\s*\/>/.test(pXml);
    const italic = /<w:i(?:\s+w:val="(?:true|1)")?\s*\/>/.test(pXml) && !/<w:i\s+w:val="(?:false|0)"\s*\/>/.test(pXml);
    const underline = /<w:u\s+w:val="(?!none)[^"]+"/.test(pXml);
    const spacingMatch = pXml.match(/<w:spacing[^>]*w:line="(\d+)"/);
    const indentMatch = pXml.match(/<w:ind[^>]*w:firstLine="(\d+)"/);

    paragraphs.push({
      id: `p-${paragraphs.length + 1}`,
      text,
      fontFamily: fontMatch ? fontMatch[1] : fallbackFont,
      fontSize: szMatch ? Number(szMatch[1]) / 2 : fallbackSize,
      bold,
      italic,
      underline,
      align,
      lineSpacing: spacingMatch ? Number((Number(spacingMatch[1]) / 240).toFixed(2)) : 1.15,
      firstLineIndent: indentMatch ? twipsToCm(indentMatch[1]) : 0,
      hasImage: hasDrawing,
    });
  }

  return {
    defaultFont: paragraphs[0]?.fontFamily || 'Times New Roman',
    header: header.trim(),
    footer: footer.trim(),
    pageSetup: {
      margins,
      columns,
      pageNumber: footer.trim().length > 0 || /PAGE/.test(docXml),
    },
    paragraphs,
    tables,
    images,
  };
}

// =========================================================================
// EXCEL: Export & Parse (.xlsx)
// =========================================================================
export function exportExcelXlsxBuffer(excelState) {
  const wb = XLSX.utils.book_new();
  const cells = excelState?.cells || {};
  const evalRes = evaluateSheet(cells);
  const ws = {};

  let maxR = 0;
  let maxC = 0;

  for (const [key, cellObj] of Object.entries(cells)) {
    const pos = XLSX.utils.decode_cell(key);
    if (pos.r > maxR) maxR = pos.r;
    if (pos.c > maxC) maxC = pos.c;

    const computed = evalRes.values[key];
    const hasFormula = cellObj?.formula && String(cellObj.formula).startsWith('=');
    const rawVal = hasFormula ? computed : cellObj?.value ?? '';
    const isNum = typeof rawVal === 'number' || (typeof rawVal === 'string' && /^-?\d+(\.\d+)?$/.test(rawVal.trim()));

    const sheetCell = {
      t: isNum ? 'n' : 's',
      v: isNum ? Number(rawVal) : String(rawVal ?? ''),
    };
    if (hasFormula) {
      sheetCell.f = String(cellObj.formula).slice(1);
    }
    if (cellObj?.format === 'vnd') {
      sheetCell.z = '#,##0" ₫"';
    } else if (cellObj?.format === 'percent') {
      sheetCell.z = '0.0%';
    } else if (cellObj?.format === 'number') {
      sheetCell.z = '#,##0.##';
    }

    ws[key] = sheetCell;
  }

  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(maxR, 10), c: Math.max(maxC, 8) } });
  XLSX.utils.book_append_sheet(wb, ws, excelState?.sheetName || 'BangTinh');

  // Preserve chart & style metadata in hidden helper sheet so uploaded files retain full chart config
  const metaWs = XLSX.utils.aoa_to_sheet([
    ['meta_json'],
    [JSON.stringify({ charts: excelState?.charts || [], cellStyles: extractCellStyles(cells) })],
  ]);
  XLSX.utils.book_append_sheet(wb, metaWs, '_OfficeEduMeta');
  wb.Workbook = { Sheets: [{ name: excelState?.sheetName || 'BangTinh' }, { name: '_OfficeEduMeta', Hidden: 1 }] };

  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
}

function extractCellStyles(cells) {
  const styles = {};
  for (const [k, v] of Object.entries(cells)) {
    if (v?.bold || v?.bg || v?.color || v?.border || v?.format || v?.align) {
      styles[k] = {
        bold: v.bold,
        bg: v.bg,
        color: v.color,
        border: v.border,
        format: v.format,
        align: v.align,
      };
    }
  }
  return styles;
}

export async function parseExcelXlsx(inputBuffer) {
  const wb = XLSX.read(inputBuffer, { type: 'array', cellFormula: true, cellNF: true, cellStyles: true });
  const mainSheetName = wb.SheetNames.find((n) => n !== '_OfficeEduMeta') || wb.SheetNames[0];
  const ws = wb.Sheets[mainSheetName];
  const cells = {};

  let meta = { charts: [], cellStyles: {} };
  if (wb.Sheets._OfficeEduMeta?.A2?.v) {
    try {
      meta = JSON.parse(wb.Sheets._OfficeEduMeta.A2.v);
    } catch {
      // ignore invalid meta
    }
  }

  // Also detect native Excel charts (xl/charts/chart*.xml) created in desktop Microsoft Excel
  let detectedCharts = [...(meta.charts || [])];
  if (detectedCharts.length === 0) {
    try {
      const zip = await JSZip.loadAsync(inputBuffer);
      const chartFiles = Object.keys(zip.files).filter((f) => /^xl\/charts\/chart\d+\.xml$/i.test(f));
      for (const cf of chartFiles) {
        const cXml = await zip.file(cf).async('string');
        let type = 'bar';
        if (/<c:pieChart\b|<c:pie3DChart\b/i.test(cXml)) type = 'pie';
        else if (/<c:lineChart\b/i.test(cXml)) type = 'line';
        const titleTexts = [...cXml.matchAll(/<c:title>[\s\S]*?<a:t[^>]*>([\s\S]*?)<\/a:t>[\s\S]*?<\/c:title>/g)].map((m) =>
          decodeXmlEntities(m[1])
        );
        const fMatches = [...cXml.matchAll(/<c:f>([^<]+)<\/c:f>/g)].map((m) => m[1]);
        const cleanRange = (r) => (r ? r.split('!').pop().replace(/\$/g, '') : '');
        detectedCharts.push({
          id: `native-${detectedCharts.length + 1}`,
          type,
          title: titleTexts.join(' ').trim() || 'Biểu đồ Excel',
          labelRange: cleanRange(fMatches[0]) || 'A3:A6',
          dataRange: cleanRange(fMatches[1] || fMatches[0]) || 'D3:D6',
        });
      }
    } catch {
      // ignore zip chart scan errors
    }
  }

  for (const key of Object.keys(ws || {})) {
    if (key.startsWith('!')) continue;
    const c = ws[key];
    let format = meta.cellStyles?.[key]?.format || 'general';
    if (format === 'general' && c.z) {
      if (String(c.z).includes('₫') || String(c.z).includes('VND') || String(c.z).includes('42A')) format = 'vnd';
      else if (String(c.z).includes('%')) format = 'percent';
    }
    cells[key] = {
      value: c.v ?? '',
      formula: c.f ? `=${c.f}` : '',
      format,
      ...(meta.cellStyles?.[key] || {}),
    };
  }

  return {
    sheetName: mainSheetName || 'Sheet1',
    cells,
    charts: detectedCharts,
  };
}

// =========================================================================
// POWERPOINT: Export & Parse (.pptx)
// =========================================================================
export const PPT_THEMES = {
  default: { name: 'Cơ bản Trắng', bg: '#FFFFFF', titleColor: '#1E293B', bodyColor: '#334155', accent: '#C43E1C' },
  ocean: { name: 'Đại dương Xanh', bg: '#EEF6FF', titleColor: '#0F3D7A', bodyColor: '#1E293B', accent: '#185ABD' },
  emerald: { name: 'Rừng xanh Năng động', bg: '#ECFDF5', titleColor: '#065F46', bodyColor: '#1F2937', accent: '#107C41' },
  sunset: { name: 'Hoàng hôn Sáng tạo', bg: '#FFF7ED', titleColor: '#9A3412', bodyColor: '#292524', accent: '#C43E1C' },
  midnight: { name: 'Công nghệ Tối', bg: '#0F172A', titleColor: '#F8FAFC', bodyColor: '#CBD5E1', accent: '#38BDF8' },
};

export async function exportPowerPointPptxBuffer(pptxState) {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  const theme = PPT_THEMES[pptxState?.theme || 'default'] || PPT_THEMES.default;

  for (const slideData of pptxState?.slides || []) {
    const slide = pptx.addSlide();
    slide.background = { color: (slideData.bg || theme.bg).replace('#', '') };

    for (const el of slideData.elements || []) {
      const xIn = Number(((el.x / 960) * 10).toFixed(2));
      const yIn = Number(((el.y / 540) * 5.625).toFixed(2));
      const wIn = Number(((el.w / 960) * 10).toFixed(2));
      const hIn = Number(((el.h / 540) * 5.625).toFixed(2));

      if (el.type === 'shape') {
        const shapeMap = {
          rect: pptx.ShapeType.rect,
          roundRect: pptx.ShapeType.roundRect,
          ellipse: pptx.ShapeType.ellipse,
          arrow: pptx.ShapeType.rightArrow,
        };
        slide.addText(el.text || '', {
          shape: shapeMap[el.shapeType || 'roundRect'] || pptx.ShapeType.roundRect,
          x: xIn,
          y: yIn,
          w: wIn,
          h: hIn,
          fill: { color: (el.bg || theme.accent).replace('#', '') },
          color: (el.color || '#FFFFFF').replace('#', ''),
          fontSize: el.fontSize || 16,
          bold: Boolean(el.bold),
          align: el.align || 'center',
          valign: 'middle',
          hyperlink: el.hyperlinkSlide ? { slide: Number(el.hyperlinkSlide) } : undefined,
        });
      } else {
        slide.addText(el.text || '', {
          x: xIn,
          y: yIn,
          w: wIn,
          h: hIn,
          fontSize: el.fontSize || 18,
          bold: Boolean(el.bold),
          color: (el.color || theme.bodyColor).replace('#', ''),
          align: el.align || 'left',
          hyperlink: el.hyperlinkSlide ? { slide: Number(el.hyperlinkSlide) } : undefined,
        });
      }
    }
  }

  const rawBuf = await pptx.write({ outputType: 'arraybuffer' });
  // Embed OfficeEdu metadata JSON inside pptx zip so transitions, animations, theme id, & links round-trip cleanly
  const zip = await JSZip.loadAsync(rawBuf);
  zip.file('_officeedu_meta.json', JSON.stringify(pptxState));
  return zip.generateAsync({ type: 'uint8array' });
}

export async function parsePowerPointPptx(inputBuffer) {
  const zip = await JSZip.loadAsync(inputBuffer);
  // 1. Check embedded metadata first (from Studio export or sample starter)
  const metaFile = zip.file('_officeedu_meta.json');
  if (metaFile) {
    const jsonStr = await metaFile.async('string');
    return JSON.parse(jsonStr);
  }

  // 2. Fallback: parse native PowerPoint XML slides (desktop PowerPoint compatible)
  const presXml = (await zip.file('ppt/presentation.xml')?.async('string')) || '';
  const sldSzMatch = presXml.match(/<p:sldSz[^>]*cx="(\d+)"[^>]*cy="(\d+)"/);
  const slideW_EMU = sldSzMatch ? Number(sldSzMatch[1]) : 9144000;
  const slideH_EMU = sldSzMatch ? Number(sldSzMatch[2]) : 5143500;

  const themeXml = (await zip.file('ppt/theme/theme1.xml')?.async('string')) || '';
  const themeNameMatch = themeXml.match(/<a:theme[^>]*name="([^"]+)"/);
  const themeName = themeNameMatch ? themeNameMatch[1] : '';

  const slideFiles = Object.keys(zip.files)
    .filter((f) => /^ppt\/slides\/slide\d+\.xml$/i.test(f))
    .sort((a, b) => {
      const na = parseInt(a.match(/\d+/)[0], 10);
      const nb = parseInt(b.match(/\d+/)[0], 10);
      return na - nb;
    });

  let hasCustomBg = false;
  const slides = [];
  for (const sFile of slideFiles) {
    const xml = await zip.file(sFile).async('string');
    const relsFile = sFile.replace('ppt/slides/', 'ppt/slides/_rels/') + '.rels';
    const relsXml = (await zip.file(relsFile)?.async('string')) || '';

    const relMap = {};
    for (const m of relsXml.matchAll(/Id="([^"]+)"[^>]*Target="([^"]+)"/g)) {
      relMap[m[1]] = m[2];
    }

    const bgClrMatch = xml.match(/<p:bg>[\s\S]*?<a:srgbClr\s+val="([^"]+)"/);
    if (bgClrMatch && bgClrMatch[1].toUpperCase() !== 'FFFFFF') {
      hasCustomBg = true;
    }

    const transition = /<p:transition\b/.test(xml) ? 'fade' : 'none';
    // Count targeted shapes in p:timing for animation detection
    const animatedSpIds = new Set(
      [...xml.matchAll(/<p:spTgt\s+spid="(\d+)"/g)].map((m) => m[1])
    );
    const elements = [];

    for (const spMatch of xml.matchAll(/<p:sp\b[\s\S]*?<\/p:sp>/g)) {
      const spXml = spMatch[0];
      const spIdMatch = spXml.match(/<p:cNvPr[^>]*id="(\d+)"/);
      const spId = spIdMatch ? spIdMatch[1] : '';
      const isTxBox = /txBox="1"/.test(spXml) || /<p:ph\b/.test(spXml);
      const texts = [...spXml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)].map((m) => decodeXmlEntities(m[1]));
      const text = texts.join(' ').trim();
      const prstMatch = spXml.match(/<a:prstGeom\s+prst="([^"]+)"/);
      const hasSolidFill = /<p:spPr>[\s\S]*?<a:solidFill>/.test(spXml);
      const isShape = Boolean((!isTxBox && prstMatch) || (hasSolidFill && prstMatch));

      const offMatch = spXml.match(/<a:off\s+x="(-?\d+)"\s+y="(-?\d+)"/);
      const extMatch = spXml.match(/<a:ext\s+cx="(\d+)"\s+cy="(\d+)"/);
      const x = offMatch ? Math.round((Number(offMatch[1]) / slideW_EMU) * 960) : 60;
      const y = offMatch ? Math.round((Number(offMatch[2]) / slideH_EMU) * 540) : 60 + elements.length * 90;
      const w = extMatch ? Math.round((Number(extMatch[1]) / slideW_EMU) * 960) : 800;
      const h = extMatch ? Math.round((Number(extMatch[2]) / slideH_EMU) * 540) : 80;

      const linkMatch = spXml.match(/<a:hlinkClick[^>]*r:id="([^"]+)"/);
      let hyperlinkSlide = '';
      if (linkMatch && relMap[linkMatch[1]]) {
        const sm = relMap[linkMatch[1]].match(/slide(\d+)\.xml/i);
        if (sm) hyperlinkSlide = Number(sm[1]);
      }

      if (text || isShape) {
        elements.push({
          id: `el-${elements.length + 1}`,
          type: isShape ? 'shape' : 'text',
          shapeType: prstMatch ? prstMatch[1] : 'roundRect',
          text: text || 'Hình khối',
          x,
          y,
          w,
          h,
          fontSize: elements.length === 0 ? 28 : 18,
          bold: elements.length === 0,
          animation: animatedSpIds.has(spId) ? 'fadeIn' : 'none',
          hyperlinkSlide,
        });
      }
    }

    slides.push({
      id: `slide-${slides.length + 1}`,
      layout: 'title-content',
      transition,
      elements,
    });
  }

  const isCustomTheme = hasCustomBg || (themeName && themeName !== 'Office Theme');

  return {
    theme: isCustomTheme ? 'ocean' : 'default',
    slides,
  };
}
