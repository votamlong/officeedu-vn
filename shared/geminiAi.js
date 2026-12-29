import { DRIVE_FOLDERS } from './constants.js';
import { evaluateSheet } from './excelEngine.js';
import { gradeSubmission } from './autoGrader.js';

export const GEMINI_MODELS = [
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Nhanh, cân bằng — Khuyên dùng)' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon (Thông minh vượt trội)' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon (Phân tích & soạn đề chuyên sâu)' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Siêu nhanh, tiết kiệm)' },
];

const ALLOWED_MODELS = new Set(GEMINI_MODELS.map((m) => m.id));

const WORD_EXERCISE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Tên bài tập Word ngắn gọn, chuẩn THCS/IC3/MOS/ICDL' },
    description: { type: 'string', description: 'Mô tả bối cảnh và mục tiêu bài tập' },
    xpReward: { type: 'integer' },
    durationMinutes: { type: 'integer' },
    tasks: { type: 'array', items: { type: 'string' }, description: '3-5 yêu cầu thực hành rõ ràng' },
    hints: { type: 'array', items: { type: 'string' }, description: '3 gợi ý từng bước' },
    starterHeader: { type: 'string' },
    starterFooter: { type: 'string' },
    starterMargins: {
      type: 'object',
      properties: {
        top: { type: 'number' },
        bottom: { type: 'number' },
        left: { type: 'number' },
        right: { type: 'number' },
      },
      required: ['top', 'bottom', 'left', 'right'],
    },
    starterColumns: { type: 'integer' },
    starterParagraphs: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          fontFamily: { type: 'string' },
          fontSize: { type: 'integer' },
          bold: { type: 'boolean' },
          italic: { type: 'boolean' },
          underline: { type: 'boolean' },
          align: { type: 'string', description: 'left | center | right | justify' },
          lineSpacing: { type: 'number' },
        },
        required: ['text', 'fontFamily', 'fontSize', 'bold', 'align', 'lineSpacing'],
      },
    },
    solutionHeader: { type: 'string' },
    solutionFooter: { type: 'string' },
    solutionMargins: {
      type: 'object',
      properties: {
        top: { type: 'number' },
        bottom: { type: 'number' },
        left: { type: 'number' },
        right: { type: 'number' },
      },
      required: ['top', 'bottom', 'left', 'right'],
    },
    solutionColumns: { type: 'integer' },
    solutionPageNumber: { type: 'boolean' },
    solutionParagraphs: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          fontFamily: { type: 'string' },
          fontSize: { type: 'integer' },
          bold: { type: 'boolean' },
          italic: { type: 'boolean' },
          underline: { type: 'boolean' },
          align: { type: 'string', description: 'left | center | right | justify' },
          lineSpacing: { type: 'number' },
        },
        required: ['text', 'fontFamily', 'fontSize', 'bold', 'align', 'lineSpacing'],
      },
    },
    solutionTableRows: {
      type: 'array',
      description: 'Nếu bài có bảng biểu thì điền mảng 2 chiều các dòng/ô, không thì để mảng rỗng []',
      items: { type: 'array', items: { type: 'string' } },
    },
    rubric: {
      type: 'object',
      properties: {
        requiredFont: { type: 'string', description: 'Ví dụ Times New Roman' },
        requiredFontSizeMin: { type: 'integer' },
        requiredFontSizeMax: { type: 'integer' },
        requireMarginsCheck: { type: 'boolean' },
        requireBoldHeading: { type: 'boolean' },
        requireLineSpacing: { type: 'number' },
        requiredColumns: { type: 'integer', description: '1 nếu không chia cột, 2 nếu chia 2 cột' },
        requireHeaderContains: { type: 'string', description: 'Chuỗi cần có trong Header, để rỗng nếu không yêu cầu' },
        requireFooterOrPageNum: { type: 'boolean' },
        requiredKeywords: { type: 'array', items: { type: 'string' } },
        paragraphAlignments: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              matchText: { type: 'string' },
              align: { type: 'string', description: 'left | center | right | justify' },
            },
            required: ['matchText', 'align'],
          },
        },
        requireTableMinRows: { type: 'integer', description: '0 nếu không yêu cầu bảng' },
        requireTableMinCols: { type: 'integer', description: '0 nếu không yêu cầu bảng' },
        requireTableMinFilledCells: { type: 'integer', description: '0 nếu không yêu cầu bảng' },
      },
      required: [
        'requiredFont',
        'requiredFontSizeMin',
        'requiredFontSizeMax',
        'requireMarginsCheck',
        'requireBoldHeading',
        'requireLineSpacing',
        'requiredColumns',
        'requireHeaderContains',
        'requireFooterOrPageNum',
        'requiredKeywords',
        'paragraphAlignments',
        'requireTableMinRows',
        'requireTableMinCols',
        'requireTableMinFilledCells',
      ],
    },
  },
  required: [
    'title',
    'description',
    'xpReward',
    'durationMinutes',
    'tasks',
    'hints',
    'starterHeader',
    'starterFooter',
    'starterMargins',
    'starterColumns',
    'starterParagraphs',
    'solutionHeader',
    'solutionFooter',
    'solutionMargins',
    'solutionColumns',
    'solutionPageNumber',
    'solutionParagraphs',
    'solutionTableRows',
    'rubric',
  ],
};

const EXCEL_EXERCISE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    description: { type: 'string' },
    xpReward: { type: 'integer' },
    durationMinutes: { type: 'integer' },
    sheetName: { type: 'string', description: 'Tên trang tính viết liền không dấu, VD: BangDiem' },
    tasks: { type: 'array', items: { type: 'string' }, description: '3-5 yêu cầu rõ vị trí ô và hàm' },
    hints: { type: 'array', items: { type: 'string' }, description: '3 gợi ý công thức chi tiết' },
    cells: {
      type: 'array',
      description: 'Toàn bộ ô dữ liệu và ô công thức của bảng tính (từ hàng 1 trở đi)',
      items: {
        type: 'object',
        properties: {
          ref: { type: 'string', description: 'Địa chỉ ô dạng A1, B2, F3...' },
          starterValue: { type: 'string', description: 'Giá trị hiển thị ở đề gốc (để rỗng "" nếu là ô học sinh cần viết công thức)' },
          solutionValue: { type: 'string', description: 'Giá trị tĩnh ở lời giải mẫu nếu không dùng công thức' },
          solutionFormula: { type: 'string', description: 'Công thức ở lời giải mẫu bắt đầu bằng = (VD: =SUM(C3:E3)), để rỗng nếu là ô dữ liệu' },
          bold: { type: 'boolean' },
          bg: { type: 'string', description: 'Mã màu nền hex như #EAF6EF hoặc rỗng' },
          border: { type: 'boolean' },
          solutionFormat: { type: 'string', description: 'rỗng | number | vnd | percent' },
        },
        required: ['ref', 'starterValue', 'solutionValue', 'solutionFormula', 'bold', 'bg', 'border', 'solutionFormat'],
      },
    },
    formulaChecks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          cell: { type: 'string' },
          requiredFn: { type: 'string', description: 'Tên hàm chính cần có (SUM, AVERAGE, MIN, MAX, COUNT, IF, COUNTIF, SUMIF, RANK, VLOOKUP hoặc rỗng nếu phép tính thường)' },
          requireAbsolute: { type: 'boolean' },
        },
        required: ['cell', 'requiredFn', 'requireAbsolute'],
      },
    },
    formatChecks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          cell: { type: 'string' },
          format: { type: 'string', description: 'vnd | percent | number' },
        },
        required: ['cell', 'format'],
      },
    },
    perturbationInputs: {
      type: 'array',
      description: '1-2 ô dữ liệu đầu vào dạng số để đổi thử khi kiểm tra chống gõ cứng kết quả',
      items: {
        type: 'object',
        properties: {
          cell: { type: 'string' },
          newNumericValue: { type: 'number' },
        },
        required: ['cell', 'newNumericValue'],
      },
    },
    chartSpec: {
      type: 'object',
      properties: {
        includeChart: { type: 'boolean' },
        type: { type: 'string', description: 'bar | pie | line' },
        title: { type: 'string' },
        labelRange: { type: 'string', description: 'VD: A3:A6' },
        dataRange: { type: 'string', description: 'VD: D3:D6' },
      },
      required: ['includeChart', 'type', 'title', 'labelRange', 'dataRange'],
    },
  },
  required: [
    'title',
    'description',
    'xpReward',
    'durationMinutes',
    'sheetName',
    'tasks',
    'hints',
    'cells',
    'formulaChecks',
    'formatChecks',
    'perturbationInputs',
    'chartSpec',
  ],
};

const PPT_SLIDE_ELEMENT_SCHEMA = {
  type: 'object',
  properties: {
    type: { type: 'string', description: 'text | shape' },
    shapeType: { type: 'string', description: 'roundRect | rect | ellipse (nếu type=shape)' },
    text: { type: 'string' },
    x: { type: 'number', description: 'Trong khoảng 30..700 (khung 960x540)' },
    y: { type: 'number', description: 'Trong khoảng 30..440 (khung 960x540)' },
    w: { type: 'number', description: 'Chiều rộng sao cho x + w <= 940' },
    h: { type: 'number', description: 'Chiều cao sao cho y + h <= 520' },
    fontSize: { type: 'integer' },
    bold: { type: 'boolean' },
    align: { type: 'string', description: 'left | center | right' },
    animation: { type: 'string', description: 'none | fadeIn | flyIn | zoom' },
    bg: { type: 'string', description: 'Mã màu nền hex cho shape hoặc rỗng' },
    color: { type: 'string', description: 'Mã màu chữ hex hoặc rỗng' },
  },
  required: ['type', 'shapeType', 'text', 'x', 'y', 'w', 'h', 'fontSize', 'bold', 'align', 'animation', 'bg', 'color'],
};

const PPT_EXERCISE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    description: { type: 'string' },
    xpReward: { type: 'integer' },
    durationMinutes: { type: 'integer' },
    tasks: { type: 'array', items: { type: 'string' } },
    hints: { type: 'array', items: { type: 'string' } },
    solutionTheme: { type: 'string', description: 'ocean | sunset | forest | midnight' },
    starterSlides: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          layout: { type: 'string', description: 'title | title-content' },
          transition: { type: 'string', description: 'none | fade | slide | wipe | zoom' },
          elements: { type: 'array', items: PPT_SLIDE_ELEMENT_SCHEMA },
        },
        required: ['layout', 'transition', 'elements'],
      },
    },
    solutionSlides: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          layout: { type: 'string', description: 'title | title-content' },
          transition: { type: 'string', description: 'none | fade | slide | wipe | zoom' },
          elements: { type: 'array', items: PPT_SLIDE_ELEMENT_SCHEMA },
        },
        required: ['layout', 'transition', 'elements'],
      },
    },
    rubric: {
      type: 'object',
      properties: {
        minSlides: { type: 'integer' },
        requireNonDefaultTheme: { type: 'boolean' },
        requireTransitions: { type: 'boolean' },
        minTransitions: { type: 'integer' },
        requireAnimations: { type: 'boolean' },
        minAnimations: { type: 'integer' },
        minShapes: { type: 'integer' },
        checkNoOverflow: { type: 'boolean' },
        requiredSlideTexts: { type: 'array', items: { type: 'string' } },
      },
      required: [
        'minSlides',
        'requireNonDefaultTheme',
        'requireTransitions',
        'minTransitions',
        'requireAnimations',
        'minAnimations',
        'minShapes',
        'checkNoOverflow',
        'requiredSlideTexts',
      ],
    },
  },
  required: [
    'title',
    'description',
    'xpReward',
    'durationMinutes',
    'tasks',
    'hints',
    'solutionTheme',
    'starterSlides',
    'solutionSlides',
    'rubric',
  ],
};

export const OFFICE_SELECTION_SCHEMA = {
  type: 'object',
  properties: {
    summaryOverview: { type: 'string', description: 'Nhận xét tổng quan tình hình ôn luyện Word/Excel/PowerPoint của lớp/đội tuyển' },
    officialTeam: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          username: { type: 'string' },
          fullName: { type: 'string' },
          reason: { type: 'string' },
          strengths: { type: 'string' },
          focusAreas: { type: 'string' },
        },
        required: ['username', 'fullName', 'reason', 'strengths', 'focusAreas'],
      },
    },
    reserveTeam: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          username: { type: 'string' },
          fullName: { type: 'string' },
          reason: { type: 'string' },
          potential: { type: 'string' },
        },
        required: ['username', 'fullName', 'reason', 'potential'],
      },
    },
    mostImproved: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          username: { type: 'string' },
          fullName: { type: 'string' },
          progressNote: { type: 'string' },
        },
        required: ['username', 'fullName', 'progressNote'],
      },
    },
    needSupport: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          username: { type: 'string' },
          fullName: { type: 'string' },
          weakTopics: { type: 'string' },
          recommendedAction: { type: 'string' },
        },
        required: ['username', 'fullName', 'weakTopics', 'recommendedAction'],
      },
    },
    recommendedExercisesToAssign: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          app: { type: 'string', description: 'word | excel | powerpoint' },
          level: { type: 'string', description: 'co-ban | kha | nang-cao' },
          topic: { type: 'string' },
          why: { type: 'string' },
        },
        required: ['app', 'level', 'topic', 'why'],
      },
    },
  },
  required: [
    'summaryOverview',
    'officialTeam',
    'reserveTeam',
    'mostImproved',
    'needSupport',
    'recommendedExercisesToAssign',
  ],
};

function extractInteractionText(data) {
  if (typeof data?.output_text === 'string' && data.output_text.trim()) {
    return data.output_text.trim();
  }
  if (Array.isArray(data?.steps)) {
    const chunks = [];
    for (const step of data.steps) {
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        for (const item of step.content) {
          if (item?.type === 'text' && typeof item.text === 'string') {
            chunks.push(item.text);
          }
        }
      }
    }
    if (chunks.length) return chunks.join('').trim();
  }
  if (Array.isArray(data?.outputs)) {
    const chunks = [];
    for (const out of data.outputs) {
      if (typeof out?.text === 'string') chunks.push(out.text);
    }
    if (chunks.length) return chunks.join('').trim();
  }
  return '';
}

function parseJsonSafe(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

export async function callGeminiStructured({ apiKey, model, input, schema, fetchImpl = fetch }) {
  const cleanKey = String(apiKey || '').trim();
  if (!cleanKey) {
    throw new Error('Vui lòng nhập Gemini API Key trước khi gọi AI.');
  }
  const chosenModel = ALLOWED_MODELS.has(model) ? model : 'gemini-4-hydrogen';

  const res = await fetchImpl('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': cleanKey,
    },
    body: JSON.stringify({
      model: chosenModel,
      input,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
    }),
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const firstErr = Array.isArray(payload) ? payload[0] : payload;
    const rawMsg = firstErr?.error?.message || firstErr?.message || `Lỗi Gemini API (${res.status})`;
    if (/location is not supported/i.test(rawMsg)) {
      throw new Error(
        `Google Gemini từ chối khu vực IP đang gọi API ("${rawMsg}"). Hãy cập nhật/tải lại trang để trình duyệt tại Việt Nam gọi thẳng Gemini (không qua máy chủ trung gian Hồng Kông), hoặc kiểm tra tắt VPN nếu đang bật.`
      );
    }
    throw new Error(rawMsg);
  }

  const text = extractInteractionText(payload);
  if (!text) {
    throw new Error('Gemini không trả về nội dung JSON hợp lệ.');
  }
  return { data: parseJsonSafe(text), modelUsed: chosenModel };
}

function defaultFolderForApp(app) {
  if (app === 'word') return '02-WORD-CO-BAN-VA-NANG-CAO';
  if (app === 'excel') return '03-EXCEL-CONG-THUC-HAM';
  return '05-POWERPOINT-THIET-KE-SLIDE';
}

function parseCellScalar(val) {
  if (val === '' || val === null || val === undefined) return '';
  if (typeof val === 'number') return val;
  const trimmed = String(val).trim();
  if (trimmed !== '' && !Number.isNaN(Number(trimmed))) return Number(trimmed);
  return trimmed;
}

function clampSlideBox(el, idx) {
  let w = Math.max(80, Math.min(880, Number(el?.w) || 400));
  let h = Math.max(40, Math.min(400, Number(el?.h) || 70));
  let x = Math.max(20, Math.min(920 - w, Number(el?.x) || 60));
  let y = Math.max(20, Math.min(500 - h, Number(el?.y) || 60 + idx * 80));
  if (x + w > 940) x = Math.max(20, 940 - w);
  if (y + h > 520) y = Math.max(20, 520 - h);
  return {
    id: `el-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`,
    type: el?.type === 'shape' ? 'shape' : 'text',
    shapeType: ['roundRect', 'rect', 'ellipse'].includes(el?.shapeType) ? el.shapeType : 'roundRect',
    text: String(el?.text || 'Nội dung slide'),
    x,
    y,
    w,
    h,
    fontSize: Number(el?.fontSize) || 22,
    bold: Boolean(el?.bold),
    align: ['left', 'center', 'right'].includes(el?.align) ? el.align : 'left',
    animation: ['none', 'fadeIn', 'flyIn', 'zoom'].includes(el?.animation) ? el.animation : 'none',
    ...(el?.bg ? { bg: String(el.bg) } : {}),
    ...(el?.color ? { color: String(el.color) } : {}),
  };
}

/**
 * Normalize raw Gemini schema output into the exact OfficeEdu VN exercise object
 * and run Auto-Grader verification on both solutionState and starterState.
 */
export function normalizeAndVerifyOfficeExercise(raw, opts = {}) {
  const app = ['word', 'excel', 'powerpoint'].includes(opts.app) ? opts.app : 'word';
  const grade = [6, 7, 8, 9].includes(Number(opts.grade)) ? Number(opts.grade) : 8;
  const level = ['co-ban', 'kha', 'nang-cao'].includes(opts.level) ? opts.level : 'kha';
  const folderId = DRIVE_FOLDERS.some((f) => f.id === opts.folderId)
    ? opts.folderId
    : defaultFolderForApp(app);

  const id = String(opts.id || `ex-ai-${app}-${Date.now().toString(36)}`);
  const baseMeta = {
    id,
    app,
    grade,
    level,
    folderId,
    ppctRef: opts.ppctRef || 'Bài tập AI Gemini • Luyện thi IC3/MOS/ICDL',
    title: String(raw?.title || `Bài tập ${app.toUpperCase()} AI`).trim(),
    description: String(raw?.description || '').trim(),
    xpReward: Math.max(40, Math.min(250, Number(raw?.xpReward) || (level === 'nang-cao' ? 120 : 90))),
    durationMinutes: Math.max(10, Math.min(45, Number(raw?.durationMinutes) || 20)),
    tasks: Array.isArray(raw?.tasks) && raw.tasks.length ? raw.tasks.map(String) : ['Hoàn thành yêu cầu bài tập.'],
    hints: Array.isArray(raw?.hints) && raw.hints.length ? raw.hints.map(String) : ['Kiểm tra lại trước khi nộp bài.'],
    createdByAi: true,
  };

  let starterState;
  let solutionState;
  let rubric;

  if (app === 'word') {
    const starterP = (Array.isArray(raw?.starterParagraphs) ? raw.starterParagraphs : []).map((p, idx) => ({
      id: `p${idx + 1}`,
      text: String(p?.text || ''),
      fontFamily: String(p?.fontFamily || 'Arial'),
      fontSize: Number(p?.fontSize) || 12,
      bold: Boolean(p?.bold),
      italic: Boolean(p?.italic),
      underline: Boolean(p?.underline),
      align: ['left', 'center', 'right', 'justify'].includes(p?.align) ? p.align : 'left',
      lineSpacing: Number(p?.lineSpacing) || 1.0,
    }));

    const solutionP = (Array.isArray(raw?.solutionParagraphs) ? raw.solutionParagraphs : []).map((p, idx) => ({
      id: `p${idx + 1}`,
      text: String(p?.text || ''),
      fontFamily: String(p?.fontFamily || 'Times New Roman'),
      fontSize: Number(p?.fontSize) || 13,
      bold: Boolean(p?.bold),
      italic: Boolean(p?.italic),
      underline: Boolean(p?.underline),
      align: ['left', 'center', 'right', 'justify'].includes(p?.align) ? p.align : 'left',
      lineSpacing: Number(p?.lineSpacing) || 1.3,
    }));

    const tableRows = Array.isArray(raw?.solutionTableRows) && raw.solutionTableRows.length >= 2
      ? raw.solutionTableRows.map((row) => (Array.isArray(row) ? row.map((c) => String(c ?? '')) : [String(row ?? '')]))
      : [];

    starterState = {
      defaultFont: starterP[0]?.fontFamily || 'Arial',
      header: String(raw?.starterHeader || ''),
      footer: String(raw?.starterFooter || ''),
      pageSetup: {
        margins: raw?.starterMargins || { top: 2.5, bottom: 2.5, left: 2.5, right: 2.5 },
        columns: Math.max(1, Number(raw?.starterColumns) || 1),
        pageNumber: false,
      },
      paragraphs: starterP.length ? starterP : [{ id: 'p1', text: baseMeta.title, fontFamily: 'Arial', fontSize: 12, bold: false, align: 'left', lineSpacing: 1.0 }],
      tables: [],
      images: [],
    };

    solutionState = {
      defaultFont: raw?.rubric?.requiredFont || solutionP[0]?.fontFamily || 'Times New Roman',
      header: String(raw?.solutionHeader || ''),
      footer: String(raw?.solutionFooter || ''),
      pageSetup: {
        margins: raw?.solutionMargins || { top: 2, bottom: 2, left: 3, right: 1.5 },
        columns: Math.max(1, Number(raw?.solutionColumns) || 1),
        pageNumber: Boolean(raw?.solutionPageNumber),
      },
      paragraphs: solutionP.length ? solutionP : [{ id: 'p1', text: baseMeta.title, fontFamily: 'Times New Roman', fontSize: 14, bold: true, align: 'center', lineSpacing: 1.3 }],
      tables: tableRows.length ? [{ id: 't1', rows: tableRows }] : [],
      images: [],
    };

    const r = raw?.rubric || {};
    rubric = {
      ...(r.requiredFont ? { requiredFont: String(r.requiredFont) } : { requiredFont: 'Times New Roman' }),
      requiredFontSize: {
        min: Number(r.requiredFontSizeMin) || 13,
        max: Number(r.requiredFontSizeMax) || 14,
      },
      ...(r.requireMarginsCheck ? { requiredMargins: solutionState.pageSetup.margins } : {}),
      ...(r.requireBoldHeading ? { requireBoldHeading: true } : {}),
      ...(Number(r.requireLineSpacing) > 1 ? { requireLineSpacing: Number(r.requireLineSpacing) } : {}),
      ...(Number(r.requiredColumns) > 1 && solutionState.pageSetup.columns >= Number(r.requiredColumns)
        ? { requiredColumns: Number(r.requiredColumns) }
        : {}),
      ...(r.requireHeaderContains && String(r.requireHeaderContains).trim()
        ? { requireHeader: String(r.requireHeaderContains).trim() }
        : {}),
      ...(r.requireFooterOrPageNum ? { requireFooterOrPageNum: true } : {}),
      requiredKeywords: Array.isArray(r.requiredKeywords) ? r.requiredKeywords.filter(Boolean).slice(0, 6) : [],
      paragraphAlignments: Array.isArray(r.paragraphAlignments)
        ? r.paragraphAlignments
            .filter((pa) => pa?.matchText && ['left', 'center', 'right', 'justify'].includes(pa.align))
            .slice(0, 4)
        : [],
    };
    if (tableRows.length >= 2 && Number(r.requireTableMinRows) >= 2) {
      rubric.requiredTable = {
        minRows: Math.min(tableRows.length, Number(r.requireTableMinRows) || tableRows.length),
        minCols: Math.min(tableRows[0]?.length || 2, Number(r.requireTableMinCols) || tableRows[0]?.length || 2),
        ...(Number(r.requireTableMinFilledCells) > 0
          ? { minFilledCells: Number(r.requireTableMinFilledCells) }
          : {}),
      };
    }
  } else if (app === 'excel') {
    const starterCells = {};
    const solutionCells = {};
    for (const item of Array.isArray(raw?.cells) ? raw.cells : []) {
      const ref = String(item?.ref || '').trim().toUpperCase().replace(/\$/g, '');
      if (!/^[A-Z]{1,3}\d+$/.test(ref)) continue;

      const commonStyle = {
        ...(item.bold ? { bold: true } : {}),
        ...(item.bg ? { bg: String(item.bg) } : {}),
        ...(item.border ? { border: true } : {}),
      };

      const stVal = parseCellScalar(item.starterValue);
      starterCells[ref] = { value: stVal, ...commonStyle };

      const solFormula = String(item.solutionFormula || '').trim();
      const fmt = ['vnd', 'percent', 'number'].includes(item.solutionFormat) ? item.solutionFormat : undefined;
      if (solFormula.startsWith('=')) {
        solutionCells[ref] = { formula: solFormula, ...(fmt ? { format: fmt } : {}), ...commonStyle };
      } else {
        solutionCells[ref] = {
          value: parseCellScalar(item.solutionValue !== '' && item.solutionValue !== undefined ? item.solutionValue : item.starterValue),
          ...(fmt ? { format: fmt } : {}),
          ...commonStyle,
        };
      }
    }

    const chart = raw?.chartSpec?.includeChart && raw?.chartSpec?.labelRange && raw?.chartSpec?.dataRange
      ? [
          {
            id: 'chart-1',
            type: ['bar', 'pie', 'line'].includes(raw.chartSpec.type) ? raw.chartSpec.type : 'bar',
            title: String(raw.chartSpec.title || 'Biểu đồ phân tích'),
            labelRange: String(raw.chartSpec.labelRange).toUpperCase().replace(/\$/g, ''),
            dataRange: String(raw.chartSpec.dataRange).toUpperCase().replace(/\$/g, ''),
          },
        ]
      : [];

    starterState = {
      sheetName: String(raw?.sheetName || 'BaiTap').replace(/[^A-Za-z0-9_]/g, '') || 'BaiTap',
      cells: starterCells,
      charts: [],
    };
    solutionState = {
      sheetName: starterState.sheetName,
      cells: solutionCells,
      charts: chart,
    };

    // Mathematically evaluate solutionState with OUR excelEngine to compute exact expectedValues & perturbation!
    const evalSol = evaluateSheet(solutionCells);
    const formulaChecks = [];
    for (const fc of Array.isArray(raw?.formulaChecks) ? raw.formulaChecks : []) {
      const ref = String(fc?.cell || '').trim().toUpperCase().replace(/\$/g, '');
      const solCell = solutionCells[ref];
      if (!ref || !solCell?.formula) continue;
      const val = evalSol.values[ref];
      if (val === undefined || String(val).startsWith('#')) continue;

      const reqFn = String(fc.requiredFn || '').trim().toUpperCase();
      const useFn = reqFn && solCell.formula.toUpperCase().includes(reqFn) ? reqFn : undefined;
      const useAbs = Boolean(fc.requireAbsolute) && solCell.formula.includes('$');
      formulaChecks.push({
        cell: ref,
        ...(useFn ? { requiredFn: useFn } : {}),
        ...(useAbs ? { requireAbsolute: true } : {}),
        expectedValue: typeof val === 'number' ? Number(val.toFixed(2)) : val,
      });
    }

    const formatChecks = [];
    for (const fmt of Array.isArray(raw?.formatChecks) ? raw.formatChecks : []) {
      const ref = String(fmt?.cell || '').trim().toUpperCase().replace(/\$/g, '');
      const solCell = solutionCells[ref];
      if (!ref || !solCell?.format) continue;
      formatChecks.push({ cell: ref, format: solCell.format });
    }

    // Build automatic dynamic perturbation check
    const pertInputs = {};
    for (const pi of Array.isArray(raw?.perturbationInputs) ? raw.perturbationInputs : []) {
      const ref = String(pi?.cell || '').trim().toUpperCase().replace(/\$/g, '');
      if (ref && solutionCells[ref] && !solutionCells[ref].formula) {
        pertInputs[ref] = Number(pi.newNumericValue);
      }
    }
    let perturbation = undefined;
    if (Object.keys(pertInputs).length > 0 && formulaChecks.length > 0) {
      const cloned = JSON.parse(JSON.stringify(solutionCells));
      for (const [k, v] of Object.entries(pertInputs)) {
        cloned[k] = { ...(cloned[k] || {}), value: v, formula: '' };
      }
      const evalPert = evaluateSheet(cloned);
      const pertExpected = {};
      for (const fc of formulaChecks) {
        const pv = evalPert.values[fc.cell];
        if (pv !== undefined && !String(pv).startsWith('#')) {
          pertExpected[fc.cell] = typeof pv === 'number' ? Number(pv.toFixed(2)) : pv;
        }
      }
      perturbation = { inputs: pertInputs, expected: pertExpected };
    }

    rubric = {
      formulaChecks,
      ...(formatChecks.length ? { formatChecks } : {}),
      ...(perturbation ? { perturbation } : {}),
      ...(chart.length ? { requireChart: { type: chart[0].type } } : {}),
    };
  } else {
    // PowerPoint
    const mapSlides = (arr) =>
      (Array.isArray(arr) ? arr : []).map((s, sIdx) => ({
        id: `slide-${sIdx + 1}`,
        layout: s?.layout === 'title' ? 'title' : 'title-content',
        transition: ['none', 'fade', 'slide', 'wipe', 'zoom'].includes(s?.transition) ? s.transition : 'none',
        elements: (Array.isArray(s?.elements) ? s.elements : []).map(clampSlideBox),
      }));

    const starterSlides = mapSlides(raw?.starterSlides);
    const solutionSlides = mapSlides(raw?.solutionSlides);

    starterState = {
      theme: 'default',
      slides: starterSlides.length
        ? starterSlides
        : [
            {
              id: 'slide-1',
              layout: 'title',
              transition: 'none',
              elements: [
                { id: 'el-1', type: 'text', text: baseMeta.title, x: 80, y: 170, w: 800, h: 80, fontSize: 34, bold: true, align: 'center', animation: 'none' },
              ],
            },
          ],
    };

    const solTheme = ['ocean', 'sunset', 'forest', 'midnight'].includes(raw?.solutionTheme)
      ? raw.solutionTheme
      : 'ocean';
    solutionState = {
      theme: solTheme,
      slides: solutionSlides.length ? solutionSlides : starterState.slides,
    };

    const r = raw?.rubric || {};
    const actualTransitions = solutionState.slides.filter((s) => s.transition && s.transition !== 'none').length;
    const actualAnims = solutionState.slides.reduce(
      (acc, s) => acc + (s.elements || []).filter((el) => el.animation && el.animation !== 'none').length,
      0
    );
    const actualShapes = solutionState.slides.reduce(
      (acc, s) => acc + (s.elements || []).filter((el) => el.type === 'shape').length,
      0
    );

    rubric = {
      minSlides: Math.min(solutionState.slides.length, Math.max(1, Number(r.minSlides) || solutionState.slides.length)),
      ...(r.requireNonDefaultTheme ? { requireNonDefaultTheme: true } : {}),
      ...(r.requireTransitions && actualTransitions > 0
        ? { requireTransitions: true, minTransitions: Math.min(actualTransitions, Math.max(1, Number(r.minTransitions) || actualTransitions)) }
        : {}),
      ...(r.requireAnimations && actualAnims > 0
        ? { requireAnimations: true, minAnimations: Math.min(actualAnims, Math.max(1, Number(r.minAnimations) || actualAnims)) }
        : {}),
      ...(Number(r.minShapes) > 0 && actualShapes > 0
        ? { minShapes: Math.min(actualShapes, Number(r.minShapes)) }
        : {}),
      checkNoOverflow: true,
      requiredSlideTexts: Array.isArray(r.requiredSlideTexts) ? r.requiredSlideTexts.filter(Boolean).slice(0, 6) : [],
    };
  }

  // Self-verify solutionState and starterState against the Auto-Grader!
  const solutionReport = gradeSubmission(app, solutionState, rubric);
  const starterReport = gradeSubmission(app, starterState, rubric);

  return {
    exercise: {
      ...baseMeta,
      starterState,
      solutionState,
      rubric,
    },
    verification: {
      solutionScore: solutionReport.totalScore,
      solutionPassed: solutionReport.passed,
      starterScore: starterReport.totalScore,
      criteria: solutionReport.criteria,
      summary: solutionReport.summary,
    },
  };
}

export async function generateOfficeExerciseWithGemini({
  apiKey,
  model = 'gemini-4-hydrogen',
  app = 'word',
  grade = 8,
  level = 'kha',
  folderId = '',
  topic = '',
  focusSkills = '',
  customInstructions = '',
  fetchImpl = fetch,
}) {
  const safeApp = ['word', 'excel', 'powerpoint'].includes(app) ? app : 'word';
  const levelLabel = level === 'co-ban' ? 'Cơ bản' : level === 'nang-cao' ? 'Nâng cao – Ôn thi IC3/MOS/ICDL' : 'Khá';

  let appGuidance = '';
  let schema = WORD_EXERCISE_SCHEMA;

  if (safeApp === 'word') {
    schema = WORD_EXERCISE_SCHEMA;
    appGuidance = `YÊU CẦU KỸ THUẬT WORD STUDIO:
- starterParagraphs: dùng font Arial cỡ 12, căn lề trái (left), chưa in đậm, lề 2.5/2.5/2.5/2.5 cm, không Header/Footer để học sinh tự định dạng.
- solutionParagraphs: dùng Times New Roman cỡ 13-14pt, tiêu đề bold=true căn center, đoạn nội dung căn justify hoặc left, giãn dòng >= 1.3, lề chuẩn NĐ 30/2020 (top:2, bottom:2, left:3, right:1.5 cm).
- Mọi từ khóa trong rubric.requiredKeywords và paragraphAlignments[].matchText PHẢI xuất hiện nguyên văn trong solutionParagraphs/solutionHeader/solutionFooter/solutionTableRows để máy chấm đạt 10/10!
- Nếu bài có Bảng (Table), điền solutionTableRows >= 3 dòng x 3 cột và đặt requireTableMinRows/Cols tương ứng.`;
  } else if (safeApp === 'excel') {
    schema = EXCEL_EXERCISE_SCHEMA;
    appGuidance = `YÊU CẦU KỸ THUẬT EXCEL ENGINE:
- Trình tính công thức của hệ thống CHỈ hỗ trợ các hàm sau (dùng dấu phẩy , ngăn cách tham số, TUYỆT ĐỐI KHÔNG dùng dấu chấm phẩy ;): SUM, AVERAGE, MIN, MAX, COUNT, COUNTA, ROUND, INT, ABS, AND, OR, NOT, IF, COUNTIF, SUMIF, RANK, VLOOKUP và phép toán + - * /.
- Hàng 1 (A1) đặt tiêu đề bảng, hàng 2 (A2:...) đặt tiêu đề cột (border=true, bold=true, bg="#EAF6EF"), dữ liệu từ hàng 3 trở đi.
- Các ô yêu cầu học sinh viết công thức: starterValue phải là "" (rỗng), còn solutionFormula ghi công thức chuẩn bắt đầu bằng "=" (ví dụ "=SUM(C3:E3)" hoặc "=COUNTIF($E$3:$E$6,\"Đạt\")").
- perturbationInputs: chọn 1 hoặc 2 ô nhập số (KHÔNG phải ô công thức) để hệ thống tự đổi số kiểm thử chống gõ cứng kết quả.
- Nếu là mức Nâng cao/Khá, nên có hàm điều kiện (IF/COUNTIF/SUMIF/VLOOKUP) hoặc dùng địa chỉ tuyệt đối $ và/hoặc biểu đồ (chartSpec.includeChart=true, type="bar" hoặc "pie").`;
  } else {
    schema = PPT_EXERCISE_SCHEMA;
    appGuidance = `YÊU CẦU KỸ THUẬT POWERPOINT STUDIO:
- Không gian slide tỉ lệ 16:9 kích thước 960 x 540. Mọi phần tử (elements) PHẢI có x >= 30, y >= 30, x + w <= 930, y + h <= 510 để không tràn khung.
- starterSlides: chỉ 1 slide mở đầu thô, transition="none", animation="none".
- solutionSlides: từ 3 đến 5 slide đầy đủ nội dung hay, transition ("fade" | "slide" | "wipe" | "zoom"), animation ("fadeIn" | "flyIn" | "zoom"), có ít nhất 1 phần tử type="shape" nếu rubric.minShapes >= 1, solutionTheme chọn 1 trong: ocean | sunset | forest | midnight.
- Mọi cụm từ trong rubric.requiredSlideTexts PHẢI xuất hiện nguyên văn trong text của solutionSlides để đạt 10/10.`;
  }

  const prompt = `Bạn là Chuyên gia EdTech Tin học THCS & Ôn thi chứng chỉ quốc tế IC3 / MOS / ICDL tại Việt Nam.
Hãy soạn 01 bài tập thực hành ${safeApp.toUpperCase()} hoàn chỉnh kèm đề bài ban đầu, bài giải mẫu và bộ tiêu chí tự động chấm bài.

THÔNG SỐ YÊU CẦU:
- Ứng dụng: ${safeApp.toUpperCase()}
- Khối lớp: Lớp ${grade}
- Cấp độ: ${levelLabel}
- Chủ đề / Bối cảnh mong muốn: ${topic || `Bài tập thực hành ${safeApp.toUpperCase()} sát chương trình THCS lớp ${grade} & chuẩn IC3/MOS/ICDL`}
- Kỹ năng trọng tâm: ${focusSkills || 'Chuẩn kỹ năng thao tác thực tế trong môn Tin học THCS'}
- Ghi chú thêm của Giáo viên: ${customInstructions || 'Thiết kế tình huống thực tế gần gũi với học sinh THCS Việt Nam (câu lạc bộ trường học, điểm thi, kế hoạch ngoại khóa, an toàn mạng...).'}

${appGuidance}

Trả về duy nhất JSON theo đúng Schema.`;

  const { data, modelUsed } = await callGeminiStructured({
    apiKey,
    model,
    input: prompt,
    schema,
    fetchImpl,
  });

  const normalized = normalizeAndVerifyOfficeExercise(data, {
    app: safeApp,
    grade,
    level,
    folderId: folderId || defaultFolderForApp(safeApp),
  });

  return {
    ...normalized,
    modelUsed,
  };
}

export async function analyzeOfficeSelectionWithGemini({
  apiKey,
  model = 'gemini-4-hydrogen',
  analytics,
  targetExam = 'Đội tuyển Tin học trẻ / Ôn thi chứng chỉ IC3 - MOS - ICDL',
  gradeFilter = '',
  fetchImpl = fetch,
}) {
  const roster = (analytics?.students || []).slice(0, 45).map((s) => ({
    username: s.username,
    fullName: s.fullName,
    grade: s.grade,
    className: s.className,
    selectionScore: s.selectionScore,
    tierLabel: s.tierLabel,
    xp: s.xp,
    lessonsCompleted: s.lessonsCompleted,
    wordScore: s.wordScore,
    excelScore: s.excelScore,
    pptScore: s.pptScore,
    avgScore: s.avgScore,
    totalSubmissions: s.totalSubmissions,
    uniqueExercisesPassed: s.uniqueExercisesPassed,
    icdlDesktopPassed: s.icdlDesktopPassed,
    trendDelta: s.trendDelta,
    trendLabel: s.trendLabel,
    strongApps: s.strongApps,
    weakApps: s.weakApps,
  }));

  const prompt = `Bạn là Cố vấn Bồi dưỡng Đội tuyển Tin học THCS & Luyện thi chứng chỉ quốc tế IC3 / MOS / ICDL.
Dựa trên dữ liệu học tập thực tế từ hệ thống OfficeEdu VN dưới đây, hãy phân tích rõ:
1. Em nào nổi bật, điểm cao cả Word/Excel/PowerPoint để tuyển chọn vào Đội tuyển chính thức (${targetExam}).
2. Em nào đang tiến bộ rõ rệt (trendDelta dương) hoặc có tiềm năng dự bị.
3. Em nào còn yếu hoặc lệch kỹ năng (ví dụ giỏi Word nhưng yếu công thức Excel) và cần giao bài tập gì để bồi dưỡng.

BỘ LỌC HIỆN TẠI: ${gradeFilter ? `Khối ${gradeFilter}` : 'Tất cả khối 6–9'}
THỐNG KÊ TỔNG QUAN: ${JSON.stringify(analytics?.summary || {})}
DANH SÁCH HỌC SINH:
${JSON.stringify(roster, null, 2)}

Hãy trả về nhận xét cụ thể bằng tiếng Việt, nêu chính xác username & họ tên học sinh từ danh sách trên, không bịa tên mới. Trả về đúng JSON Schema.`;

  const { data, modelUsed } = await callGeminiStructured({
    apiKey,
    model,
    input: prompt,
    schema: OFFICE_SELECTION_SCHEMA,
    fetchImpl,
  });

  return {
    analysis: {
      source: 'gemini-ai',
      modelUsed,
      ...data,
    },
  };
}
