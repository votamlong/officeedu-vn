import { evaluateSheet } from './excelEngine.js';

function normalizeText(str = '') {
  return String(str)
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function approxEqual(a, b, tol = 0.05) {
  const na = Number(a);
  const nb = Number(b);
  if (Number.isNaN(na) || Number.isNaN(nb)) {
    return normalizeText(a) === normalizeText(b);
  }
  return Math.abs(na - nb) <= tol;
}

// =========================================================================
// WORD AUTO-GRADER (Layer 1: 30% | Layer 2: 70%)
// =========================================================================
export function gradeWord(state, rubric) {
  const l1 = [];
  const l2 = [];

  const paragraphs = state?.paragraphs || [];
  const tables = state?.tables || [];
  const pageSetup = state?.pageSetup || {};
  const headerText = state?.header || '';
  const footerText = state?.footer || '';

  // Layer 1 checks (30%)
  if (rubric.requiredFont) {
    const fontsUsed = new Set(paragraphs.filter((p) => (p.text || '').trim()).map((p) => p.fontFamily || state.defaultFont || 'Times New Roman'));
    const ok = fontsUsed.size > 0 && [...fontsUsed].some((f) => normalizeText(f).includes(normalizeText(rubric.requiredFont)));
    l1.push({
      id: 'word-font',
      layer: 1,
      title: `Phông chữ chuẩn (${rubric.requiredFont})`,
      passed: ok,
      hint: ok
        ? `Đã dùng đúng phông chữ ${rubric.requiredFont}.`
        : `Hãy chọn toàn bộ văn bản (Ctrl+A) và đặt phông chữ ${rubric.requiredFont} trên tab Home.`,
    });
  }

  if (rubric.requiredFontSize) {
    const sizes = paragraphs.filter((p) => (p.text || '').trim()).map((p) => Number(p.fontSize || 13));
    const ok = sizes.some((s) => s >= rubric.requiredFontSize.min && s <= rubric.requiredFontSize.max);
    l1.push({
      id: 'word-size',
      layer: 1,
      title: `Cỡ chữ hợp lệ (${rubric.requiredFontSize.min}–${rubric.requiredFontSize.max}pt)`,
      passed: ok,
      hint: ok
        ? 'Cỡ chữ đạt yêu cầu.'
        : `Chỉnh cỡ chữ đoạn văn nội dung trong khoảng ${rubric.requiredFontSize.min}–${rubric.requiredFontSize.max}pt.`,
    });
  }

  if (rubric.requiredMargins) {
    const m = pageSetup.margins || {};
    const tol = 0.25;
    const ok =
      approxEqual(m.top ?? 2, rubric.requiredMargins.top, tol) &&
      approxEqual(m.bottom ?? 2, rubric.requiredMargins.bottom, tol) &&
      approxEqual(m.left ?? 3, rubric.requiredMargins.left, tol) &&
      approxEqual(m.right ?? 1.5, rubric.requiredMargins.right, tol);
    l1.push({
      id: 'word-margins',
      layer: 1,
      title: `Lề trang A4 chuẩn (${rubric.requiredMargins.top}/${rubric.requiredMargins.bottom}/${rubric.requiredMargins.left}/${rubric.requiredMargins.right} cm)`,
      passed: ok,
      hint: ok
        ? 'Căn lề trang chuẩn xác.'
        : `Vào tab Layout → Lề trang (Margins) và thiết lập Trên ${rubric.requiredMargins.top}cm, Dưới ${rubric.requiredMargins.bottom}cm, Trái ${rubric.requiredMargins.left}cm, Phải ${rubric.requiredMargins.right}cm.`,
    });
  }

  if (rubric.requiredColumns) {
    const cols = Number(pageSetup.columns || 1);
    const ok = cols >= rubric.requiredColumns;
    l1.push({
      id: 'word-columns',
      layer: 1,
      title: `Chia cột văn bản (>= ${rubric.requiredColumns} cột)`,
      passed: ok,
      hint: ok
        ? `Đã chia ${cols} cột.`
        : `Vào tab Layout → Chia cột (Columns) và chọn ${rubric.requiredColumns} cột.`,
    });
  }

  if (rubric.requireBoldHeading) {
    const hasBold = paragraphs.some((p) => p.bold && (p.text || '').trim().length > 3);
    l1.push({
      id: 'word-bold',
      layer: 1,
      title: 'Định dạng In đậm (Bold) cho tiêu đề/mục nhấn mạnh',
      passed: hasBold,
      hint: hasBold ? 'Đã áp dụng in đậm.' : 'Hãy bôi đen tiêu đề và nhấn nút B (In đậm) trên tab Home.',
    });
  }

  if (rubric.requireLineSpacing) {
    const ok = paragraphs.some((p) => Number(p.lineSpacing || 1.15) >= rubric.requireLineSpacing);
    l1.push({
      id: 'word-spacing',
      layer: 1,
      title: `Giãn dòng (>= ${rubric.requireLineSpacing})`,
      passed: ok,
      hint: ok ? 'Đã thiết lập giãn dòng chuẩn.' : `Chỉnh giãn dòng (Line Spacing) tối thiểu ${rubric.requireLineSpacing} trên tab Home.`,
    });
  }

  // Layer 2 checks (70%)
  const allText = normalizeText([
    ...paragraphs.map((p) => p.text || ''),
    ...tables.flatMap((t) => (t.rows || []).flatMap((r) => r.map((c) => (typeof c === 'string' ? c : c?.text || '')))),
    headerText,
    footerText,
  ].join(' '));

  if (Array.isArray(rubric.requiredKeywords)) {
    for (const kw of rubric.requiredKeywords) {
      const ok = allText.includes(normalizeText(kw));
      l2.push({
        id: `word-kw-${kw}`,
        layer: 2,
        title: `Có nội dung bắt buộc: "${kw}"`,
        passed: ok,
        hint: ok ? `Tìm thấy "${kw}".` : `Văn bản còn thiếu cụm từ "${kw}". Hãy kiểm tra chính tả và bổ sung đầy đủ.`,
      });
    }
  }

  if (Array.isArray(rubric.paragraphAlignments)) {
    for (const rule of rubric.paragraphAlignments) {
      const matchP = paragraphs.find((p) => normalizeText(p.text || '').includes(normalizeText(rule.matchText)));
      const ok = Boolean(matchP && (matchP.align || 'left') === rule.align);
      const alignLabel = { left: 'Trái', center: 'Giữa', right: 'Phải', justify: 'Đều 2 bên' }[rule.align] || rule.align;
      l2.push({
        id: `word-align-${rule.matchText}`,
        layer: 2,
        title: `Đoạn chứa "${rule.matchText}" căn lề ${alignLabel}`,
        passed: ok,
        hint: ok
          ? `Đã căn lề ${alignLabel} chính xác.`
          : `Tìm đoạn văn có "${rule.matchText}" và chọn Căn lề ${alignLabel} trên thanh công cụ.`,
      });
    }
  }

  if (rubric.requiredTable) {
    const t = tables[0];
    const minRows = rubric.requiredTable.minRows || 1;
    const minCols = rubric.requiredTable.minCols || 1;
    const rowCount = t?.rows?.length || 0;
    const colCount = t?.rows?.[0]?.length || 0;
    const ok = Boolean(t && rowCount >= minRows && colCount >= minCols);
    l2.push({
      id: 'word-table-dim',
      layer: 2,
      title: `Chèn bảng biểu tối thiểu ${minRows} dòng × ${minCols} cột`,
      passed: ok,
      hint: ok
        ? `Bảng hiện có ${rowCount} dòng × ${colCount} cột.`
        : `Vào tab Insert → Bảng (Table) để tạo bảng ít nhất ${minRows} dòng và ${minCols} cột.`,
    });

    if (rubric.requiredTable.minFilledCells) {
      const filled = (t?.rows || [])
        .flat()
        .filter((c) => normalizeText(typeof c === 'string' ? c : c?.text || '').length > 0).length;
      const okFill = filled >= rubric.requiredTable.minFilledCells;
      l2.push({
        id: 'word-table-fill',
        layer: 2,
        title: `Điền đầy đủ dữ liệu vào bảng (>= ${rubric.requiredTable.minFilledCells} ô)`,
        passed: okFill,
        hint: okFill
          ? `Đã điền ${filled} ô dữ liệu.`
          : `Mới điền ${filled} ô; cần điền tối thiểu ${rubric.requiredTable.minFilledCells} ô trong bảng.`,
      });
    }
  }

  if (rubric.requireHeader) {
    const ok = normalizeText(headerText).includes(normalizeText(rubric.requireHeader === true ? '' : rubric.requireHeader)) && normalizeText(headerText).length >= 3;
    l2.push({
      id: 'word-header',
      layer: 2,
      title: typeof rubric.requireHeader === 'string' ? `Tiêu đề đầu trang (Header) chứa "${rubric.requireHeader}"` : 'Có Tiêu đề đầu trang (Header)',
      passed: ok,
      hint: ok
        ? 'Header hợp lệ.'
        : 'Vào tab Insert → Đầu trang (Header) và nhập nội dung theo yêu cầu.',
    });
  }

  if (rubric.requireFooterOrPageNum) {
    const ok = normalizeText(footerText).length >= 1 || Boolean(pageSetup.pageNumber);
    l2.push({
      id: 'word-footer',
      layer: 2,
      title: 'Có Chân trang (Footer) hoặc Đánh số trang',
      passed: ok,
      hint: ok
        ? 'Đã thiết lập Footer / Số trang.'
        : 'Vào tab Insert → Chân trang / Số trang (Footer / Page Number) để bật đánh số trang.',
    });
  }

  if (rubric.requireImage) {
    const hasImg = (state?.images?.length || 0) > 0 || paragraphs.some((p) => p.hasImage);
    l2.push({
      id: 'word-image',
      layer: 2,
      title: 'Chèn hình ảnh minh họa vào bài',
      passed: hasImg,
      hint: hasImg ? 'Đã chèn hình ảnh.' : 'Vào tab Insert → Hình ảnh (Pictures) để chèn ít nhất 1 ảnh minh họa.',
    });
  }

  return buildScoreReport(l1, l2);
}

// =========================================================================
// EXCEL AUTO-GRADER (Layer 1: 30% | Layer 2: 70% with hidden perturbation)
// =========================================================================
export function gradeExcel(state, rubric) {
  const l1 = [];
  const l2 = [];
  const cells = state?.cells || {};
  const charts = state?.charts || [];

  const evalResult = evaluateSheet(cells);

  // Layer 1 checks (30%)
  if (Array.isArray(rubric.formulaChecks)) {
    for (const fc of rubric.formulaChecks) {
      const cell = cells[fc.cell];
      const formula = String(cell?.formula || '').toUpperCase().trim();
      const usesFormula = formula.startsWith('=');
      const hasRequiredFn = fc.requiredFn ? formula.includes(fc.requiredFn.toUpperCase()) : true;
      const hasAbsRef = fc.requireAbsolute ? formula.includes('$') : true;

      const passed = usesFormula && hasRequiredFn && hasAbsRef;
      l1.push({
        id: `excel-fn-${fc.cell}`,
        layer: 1,
        title: `Ô ${fc.cell}: Dùng công thức${fc.requiredFn ? ` hàm ${fc.requiredFn}` : ''}${fc.requireAbsolute ? ' (có địa chỉ tuyệt đối $)' : ''}`,
        passed,
        hint: passed
          ? `Ô ${fc.cell} dùng công thức ${formula} hợp lệ.`
          : !usesFormula
          ? `Ô ${fc.cell} đang nhập giá trị tĩnh hoặc bỏ trống! Phải bắt đầu bằng dấu =.`
          : !hasRequiredFn
          ? `Ô ${fc.cell} cần sử dụng hàm ${fc.requiredFn} (ví dụ: =${fc.requiredFn}(...)).`
          : `Ô ${fc.cell} cần khóa vùng tham chiếu bằng dấu $ (nhấn F4, ví dụ $C$3:$C$8).`,
      });
    }
  }

  if (Array.isArray(rubric.formatChecks)) {
    for (const fmt of rubric.formatChecks) {
      const cell = cells[fmt.cell];
      const ok = cell?.format === fmt.format;
      const label = fmt.format === 'vnd' ? 'Tiền tệ VNĐ' : fmt.format === 'percent' ? 'Phần trăm (%)' : fmt.format;
      l1.push({
        id: `excel-fmt-${fmt.cell}`,
        layer: 1,
        title: `Ô ${fmt.cell}: Định dạng số ${label}`,
        passed: ok,
        hint: ok ? `Định dạng ${label} chuẩn.` : `Chọn ô ${fmt.cell} → tab Home → Định dạng số: ${label}.`,
      });
    }
  }

  if (rubric.requireChart) {
    const ok = charts.length > 0 && (!rubric.requireChart.type || charts.some((c) => c.type === rubric.requireChart.type));
    l1.push({
      id: 'excel-chart-exist',
      layer: 1,
      title: `Có biểu đồ${rubric.requireChart.type === 'bar' ? ' cột' : rubric.requireChart.type === 'pie' ? ' tròn' : ''}`,
      passed: ok,
      hint: ok
        ? 'Đã tạo biểu đồ theo đúng loại.'
        : 'Bôi đen vùng dữ liệu và vào tab Insert → Biểu đồ (Chart) để tạo biểu đồ.',
    });
  }

  // Layer 2 checks (70%): Accuracy + Dynamic Hidden Perturbation Test
  if (Array.isArray(rubric.formulaChecks)) {
    for (const fc of rubric.formulaChecks) {
      const actual = evalResult.values[fc.cell];
      const matchInitial = approxEqual(actual, fc.expectedValue, 0.05);

      // Dynamic Perturbation Test: clone cells, change hidden test input, recompute
      let dynamicPass = matchInitial;
      if (matchInitial && rubric.perturbation) {
        const cloned = JSON.parse(JSON.stringify(cells));
        for (const [k, v] of Object.entries(rubric.perturbation.inputs || {})) {
          cloned[k] = { ...(cloned[k] || {}), value: v, formula: '' };
        }
        const perturbedEval = evaluateSheet(cloned);
        const perturbedActual = perturbedEval.values[fc.cell];
        const perturbedExpected = rubric.perturbation.expected?.[fc.cell];
        if (perturbedExpected !== undefined) {
          dynamicPass = approxEqual(perturbedActual, perturbedExpected, 0.05);
        }
      }

      l2.push({
        id: `excel-val-${fc.cell}`,
        layer: 2,
        title: `Ô ${fc.cell}: Kết quả chính xác & Tự động cập nhật (${fc.expectedValue})`,
        passed: matchInitial && dynamicPass,
        hint:
          matchInitial && dynamicPass
            ? `Giá trị ${actual} chính xác và vượt qua bài kiểm thử thay đổi dữ liệu ẩn!`
            : !matchInitial
            ? `Ô ${fc.cell} hiện ra "${actual ?? '(trống)'}", kết quả đúng cần là "${fc.expectedValue}". Hãy kiểm tra lại vùng tham chiếu.`
            : `Ô ${fc.cell} ra kết quả đúng ban đầu nhưng KHÔNG tự cập nhật khi đổi dữ liệu đầu vào (nghi ngờ gõ cứng số thay vì tham chiếu ô).`,
      });
    }
  }

  if (rubric.requireChart) {
    const ch = charts[0];
    const hasTitle = Boolean(ch && normalizeText(ch.title || '').length >= 3);
    const hasData = Boolean(ch && ch.dataRange && ch.labelRange);
    l2.push({
      id: 'excel-chart-data',
      layer: 2,
      title: 'Biểu đồ có nguồn dữ liệu & tiêu đề rõ ràng',
      passed: hasTitle && hasData,
      hint:
        hasTitle && hasData
          ? `Biểu đồ "${ch.title}" liên kết vùng ${ch.dataRange} chính xác.`
          : 'Đảm bảo biểu đồ chọn đúng vùng nhãn, vùng số liệu và có đặt tên tiêu đề biểu đồ.',
    });
  }

  return buildScoreReport(l1, l2);
}

// =========================================================================
// POWERPOINT AUTO-GRADER (Layer 1: 30% | Layer 2: 70%)
// =========================================================================
export function gradePowerPoint(state, rubric) {
  const l1 = [];
  const l2 = [];
  const slides = state?.slides || [];

  // Layer 1 checks (30%)
  if (rubric.minSlides) {
    const ok = slides.length >= rubric.minSlides;
    l1.push({
      id: 'ppt-slide-count',
      layer: 1,
      title: `Số lượng Slide tối thiểu (${rubric.minSlides} slide)`,
      passed: ok,
      hint: ok
        ? `Hiện có ${slides.length} slide.`
        : `Bài trình chiếu hiện mới có ${slides.length} slide, cần ít nhất ${rubric.minSlides} slide.`,
    });
  }

  if (rubric.requireNonDefaultTheme) {
    const ok = Boolean(state?.theme && state.theme !== 'default');
    l1.push({
      id: 'ppt-theme',
      layer: 1,
      title: 'Áp dụng giao diện Theme màu đồng bộ',
      passed: ok,
      hint: ok
        ? `Đã áp dụng Theme "${state.theme}".`
        : 'Vào tab Design → chọn một Theme màu hài hòa cho toàn bộ bài trình chiếu.',
    });
  }

  if (rubric.requireTransitions) {
    const count = slides.filter((s) => s.transition && s.transition !== 'none').length;
    const minT = rubric.minTransitions || 2;
    const ok = count >= minT;
    l1.push({
      id: 'ppt-transition',
      layer: 1,
      title: `Hiệu ứng chuyển trang Transition (>= ${minT} slide)`,
      passed: ok,
      hint: ok
        ? `Đã gắn Transition cho ${count} slide.`
        : `Vào tab Transitions và chọn hiệu ứng chuyển trang cho ít nhất ${minT} slide.`,
    });
  }

  if (rubric.requireAnimations) {
    const animCount = slides.reduce(
      (acc, s) => acc + (s.elements || []).filter((el) => el.animation && el.animation !== 'none').length,
      0
    );
    const minA = rubric.minAnimations || 2;
    const ok = animCount >= minA;
    l1.push({
      id: 'ppt-animation',
      layer: 1,
      title: `Hiệu ứng hoạt ảnh đối tượng Animation (>= ${minA} đối tượng)`,
      passed: ok,
      hint: ok
        ? `Đã gắn Animation cho ${animCount} đối tượng.`
        : `Chọn khung chữ/hình trên slide → vào tab Animations để thêm hiệu ứng cho ít nhất ${minA} đối tượng.`,
    });
  }

  // Layer 2 checks (70%)
  if (Array.isArray(rubric.requiredSlideTexts)) {
    const allSlideText = normalizeText(
      slides.flatMap((s) => (s.elements || []).map((el) => el.text || '')).join(' ')
    );
    for (const kw of rubric.requiredSlideTexts) {
      const ok = allSlideText.includes(normalizeText(kw));
      l2.push({
        id: `ppt-kw-${kw}`,
        layer: 2,
        title: `Slide có nội dung: "${kw}"`,
        passed: ok,
        hint: ok ? `Tìm thấy nội dung "${kw}".` : `Hãy bổ sung nội dung "${kw}" vào slide theo yêu cầu đề bài.`,
      });
    }
  }

  if (rubric.checkNoOverflow) {
    // Slide virtual space: 960 x 540
    let overflowed = false;
    for (const s of slides) {
      for (const el of s.elements || []) {
        if (el.x < -10 || el.y < -10 || el.x + el.w > 980 || el.y + el.h > 560) {
          overflowed = true;
        }
      }
    }
    l2.push({
      id: 'ppt-overflow',
      layer: 2,
      title: 'Bố cục gọn gàng, không tràn khung slide 16:9',
      passed: !overflowed,
      hint: !overflowed
        ? 'Các khung đối tượng nằm gọn trong vùng hiển thị 16:9.'
        : 'Có đối tượng bị đặt lệch ra ngoài khung slide 16:9. Hãy kéo và thu gọn kích thước lại.',
    });
  }

  if (rubric.minShapes) {
    const shapeCount = slides.reduce(
      (acc, s) => acc + (s.elements || []).filter((el) => el.type === 'shape').length,
      0
    );
    const ok = shapeCount >= rubric.minShapes;
    l2.push({
      id: 'ppt-shapes',
      layer: 2,
      title: `Sử dụng hình khối minh họa / nút bấm (>= ${rubric.minShapes} shape)`,
      passed: ok,
      hint: ok
        ? `Đã chèn ${shapeCount} hình khối.`
        : `Vào tab Insert → Hình khối (Shapes) để chèn tối thiểu ${rubric.minShapes} hình khối.`,
    });
  }

  if (Array.isArray(rubric.requiredHyperlinks)) {
    const allLinks = slides.flatMap((s, idx) =>
      (s.elements || [])
        .filter((el) => el.hyperlinkSlide !== undefined && el.hyperlinkSlide !== null && el.hyperlinkSlide !== '')
        .map((el) => ({ fromSlide: idx + 1, toSlide: Number(el.hyperlinkSlide), text: el.text || '' }))
    );
    for (const req of rubric.requiredHyperlinks) {
      const ok = allLinks.some(
        (lnk) =>
          lnk.fromSlide === req.fromSlide &&
          lnk.toSlide === req.toSlide &&
          (!req.labelContains || normalizeText(lnk.text).includes(normalizeText(req.labelContains)))
      );
      l2.push({
        id: `ppt-link-${req.fromSlide}-${req.toSlide}`,
        layer: 2,
        title: `Slide ${req.fromSlide}: Liên kết (Hyperlink)${req.labelContains ? ` từ "${req.labelContains}"` : ''} nhảy tới Slide ${req.toSlide}`,
        passed: ok,
        hint: ok
          ? `Liên kết từ Slide ${req.fromSlide} → Slide ${req.toSlide} hoạt động chuẩn.`
          : `Trên Slide ${req.fromSlide}, chọn đối tượng${req.labelContains ? ` chứa "${req.labelContains}"` : ''} và gắn Hyperlink chuyển tới Slide ${req.toSlide}.`,
      });
    }
  }

  return buildScoreReport(l1, l2);
}

function buildScoreReport(l1, l2) {
  const l1Passed = l1.filter((c) => c.passed).length;
  const l2Passed = l2.filter((c) => c.passed).length;
  const l1Ratio = l1.length > 0 ? l1Passed / l1.length : 1;
  const l2Ratio = l2.length > 0 ? l2Passed / l2.length : 1;

  const layer1Score = Number((l1Ratio * 3).toFixed(2));
  const layer2Score = Number((l2Ratio * 7).toFixed(2));
  const totalScore = Number(Math.min(10, layer1Score + layer2Score).toFixed(1));
  const passed = totalScore >= 7.5; // Skillsbox / ICDL standard 75% pass threshold

  return {
    totalScore,
    maxScore: 10,
    layer1Score,
    layer1Max: 3,
    layer2Score,
    layer2Max: 7,
    passed,
    criteria: [...l1, ...l2],
    summary: passed
      ? `Xuất sắc! Bạn đạt ${totalScore}/10 điểm (Đạt chuẩn >= 7.5/10).`
      : `Bạn đạt ${totalScore}/10 điểm (Cần >= 7.5/10 để đạt). Hãy xem các tiêu chí màu đỏ bên dưới để sửa nhé!`,
  };
}

export function gradeSubmission(app, state, rubric) {
  if (app === 'word') return gradeWord(state, rubric);
  if (app === 'excel') return gradeExcel(state, rubric);
  if (app === 'powerpoint') return gradePowerPoint(state, rubric);
  throw new Error(`Ứng dụng không hợp lệ: ${app}`);
}
