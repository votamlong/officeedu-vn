// Shared Excel Formula Engine for OfficeEdu VN
// Supports A1..Z50, $A$1 absolute refs, ranges, and standard THCS / IC3 / ICDL functions

export function colLetterToIndex(col) {
  let idx = 0;
  const upper = col.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    idx = idx * 26 + (upper.charCodeAt(i) - 64);
  }
  return idx - 1;
}

export function indexToColLetter(idx) {
  let n = idx + 1;
  let str = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    str = String.fromCharCode(65 + rem) + str;
    n = Math.floor((n - 1) / 26);
  }
  return str;
}

export function parseCellRef(ref) {
  const m = String(ref).trim().match(/^\$?([A-Z]{1,3})\$?(\d+)$/i);
  if (!m) return null;
  return {
    col: colLetterToIndex(m[1]),
    row: parseInt(m[2], 10) - 1,
    key: `${m[1].toUpperCase()}${m[2]}`,
  };
}

export function expandRange(startRef, endRef) {
  const s = parseCellRef(startRef);
  const e = parseCellRef(endRef);
  if (!s || !e) return [];
  const r1 = Math.min(s.row, e.row);
  const r2 = Math.max(s.row, e.row);
  const c1 = Math.min(s.col, e.col);
  const c2 = Math.max(s.col, e.col);
  const keys = [];
  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) {
      keys.push(`${indexToColLetter(c)}${r + 1}`);
    }
  }
  return keys;
}

export function expandRange2D(startRef, endRef) {
  const s = parseCellRef(startRef);
  const e = parseCellRef(endRef);
  if (!s || !e) return [];
  const r1 = Math.min(s.row, e.row);
  const r2 = Math.max(s.row, e.row);
  const c1 = Math.min(s.col, e.col);
  const c2 = Math.max(s.col, e.col);
  const matrix = [];
  for (let r = r1; r <= r2; r++) {
    const rowKeys = [];
    for (let c = c1; c <= c2; c++) {
      rowKeys.push(`${indexToColLetter(c)}${r + 1}`);
    }
    matrix.push(rowKeys);
  }
  return matrix;
}

function toNumber(val) {
  if (typeof val === 'number') return val;
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (val === null || val === undefined || val === '') return 0;
  const cleaned = String(val).replace(/[₫,\s]/g, '');
  const n = Number(cleaned);
  return Number.isNaN(n) ? NaN : n;
}

function isNumericValue(val) {
  if (typeof val === 'number') return !Number.isNaN(val);
  if (typeof val === 'string' && val.trim() !== '') {
    const cleaned = val.replace(/[₫,\s]/g, '');
    return !Number.isNaN(Number(cleaned));
  }
  return false;
}

function tokenize(expr) {
  const tokens = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '"') {
      let str = '';
      i++;
      while (i < expr.length) {
        if (expr[i] === '"' && expr[i + 1] === '"') {
          str += '"';
          i += 2;
        } else if (expr[i] === '"') {
          i++;
          break;
        } else {
          str += expr[i++];
        }
      }
      tokens.push({ type: 'STRING', value: str });
      continue;
    }
    // Two-char operators
    const two = expr.slice(i, i + 2);
    if (two === '<>' || two === '!=' || two === '<=' || two === '>=') {
      tokens.push({ type: 'OP', value: two });
      i += 2;
      continue;
    }
    if ('+-*/^&=<>(),:;'.includes(ch)) {
      if (ch === '(' || ch === ')') {
        tokens.push({ type: ch === '(' ? 'LPAREN' : 'RPAREN', value: ch });
      } else if (ch === ',' || ch === ';') {
        tokens.push({ type: 'COMMA', value: ',' });
      } else if (ch === ':') {
        tokens.push({ type: 'COLON', value: ':' });
      } else {
        tokens.push({ type: 'OP', value: ch });
      }
      i++;
      continue;
    }
    // Numbers
    if (/\d/.test(ch) || (ch === '.' && /\d/.test(expr[i + 1] || ''))) {
      let numStr = '';
      while (i < expr.length && /[\d.]/.test(expr[i])) {
        numStr += expr[i++];
      }
      if (expr[i] === '%') {
        i++;
        tokens.push({ type: 'NUMBER', value: parseFloat(numStr) / 100 });
      } else {
        tokens.push({ type: 'NUMBER', value: parseFloat(numStr) });
      }
      continue;
    }
    // Identifiers, cell refs ($A$1), or function names
    if (/[A-Za-z_$]/.test(ch)) {
      let ident = '';
      while (i < expr.length && /[A-Za-z0-9_$.]/.test(expr[i])) {
        ident += expr[i++];
      }
      const upper = ident.toUpperCase();
      if (upper === 'TRUE') {
        tokens.push({ type: 'BOOL', value: true });
      } else if (upper === 'FALSE') {
        tokens.push({ type: 'BOOL', value: false });
      } else {
        tokens.push({ type: 'IDENT', value: ident });
      }
      continue;
    }
    // Unknown char skip
    i++;
  }
  return tokens;
}

function matchCriteria(cellVal, criteria) {
  if (criteria === null || criteria === undefined) return false;
  const critStr = String(criteria).trim();
  const opMatch = critStr.match(/^(<>|!=|>=|<=|>|<|=)(.*)$/);
  if (opMatch) {
    const op = opMatch[1];
    const targetRaw = opMatch[2].trim();
    const targetNum = Number(targetRaw);
    const valNum = isNumericValue(cellVal) ? toNumber(cellVal) : NaN;
    if (!Number.isNaN(targetNum) && !Number.isNaN(valNum)) {
      if (op === '>') return valNum > targetNum;
      if (op === '<') return valNum < targetNum;
      if (op === '>=') return valNum >= targetNum;
      if (op === '<=') return valNum <= targetNum;
      if (op === '=') return valNum === targetNum;
      if (op === '<>' || op === '!=') return valNum !== targetNum;
    }
    const a = String(cellVal ?? '').toLowerCase();
    const b = targetRaw.toLowerCase();
    if (op === '=') return a === b;
    if (op === '<>' || op === '!=') return a !== b;
    return false;
  }
  if (typeof criteria === 'number' && isNumericValue(cellVal)) {
    return toNumber(cellVal) === criteria;
  }
  if (critStr.includes('*') || critStr.includes('?')) {
    const regex = new RegExp(
      '^' +
        critStr
          .replace(/[.+^${}()|[\]\\]/g, '\\$&')
          .replace(/\*/g, '.*')
          .replace(/\?/g, '.') +
        '$',
      'i'
    );
    return regex.test(String(cellVal ?? ''));
  }
  if (isNumericValue(critStr) && isNumericValue(cellVal)) {
    return toNumber(cellVal) === toNumber(critStr);
  }
  return String(cellVal ?? '').trim().toLowerCase() === critStr.toLowerCase();
}

export function evaluateSheet(cells = {}) {
  const cache = new Map();
  const visiting = new Set();

  function getCellRaw(key) {
    const norm = key.toUpperCase().replace(/\$/g, '');
    const cell = cells[norm];
    if (!cell) return '';
    return cell.formula !== undefined && cell.formula !== null && cell.formula !== ''
      ? cell.formula
      : cell.value ?? '';
  }

  function evalCell(key) {
    const norm = key.toUpperCase().replace(/\$/g, '');
    if (cache.has(norm)) return cache.get(norm);
    if (visiting.has(norm)) return '#CYCLE!';
    visiting.add(norm);

    const raw = getCellRaw(norm);
    let result = raw;
    if (typeof raw === 'string' && raw.startsWith('=')) {
      try {
        result = evalFormula(raw.slice(1));
      } catch (e) {
        result = '#ERROR!';
      }
    } else if (typeof raw === 'string' && raw.trim() !== '') {
      const cleaned = raw.trim();
      if (/^-?\d+(\.\d+)?$/.test(cleaned)) {
        result = Number(cleaned);
      }
    }

    visiting.delete(norm);
    cache.set(norm, result);
    return result;
  }

  function evalFormula(expr) {
    const tokens = tokenize(expr);
    let pos = 0;

    function peek() {
      return tokens[pos];
    }
    function consume() {
      return tokens[pos++];
    }

    function parseComparison() {
      let left = parseConcat();
      while (peek() && peek().type === 'OP' && ['=', '<>', '!=', '<', '>', '<=', '>='].includes(peek().value)) {
        const op = consume().value;
        const right = parseConcat();
        const lNum = isNumericValue(left) ? toNumber(left) : null;
        const rNum = isNumericValue(right) ? toNumber(right) : null;
        if (lNum !== null && rNum !== null) {
          if (op === '=') left = lNum === rNum;
          else if (op === '<>' || op === '!=') left = lNum !== rNum;
          else if (op === '<') left = lNum < rNum;
          else if (op === '>') left = lNum > rNum;
          else if (op === '<=') left = lNum <= rNum;
          else if (op === '>=') left = lNum >= rNum;
        } else {
          const ls = String(left ?? '').toLowerCase();
          const rs = String(right ?? '').toLowerCase();
          if (op === '=') left = ls === rs;
          else if (op === '<>' || op === '!=') left = ls !== rs;
          else if (op === '<') left = ls < rs;
          else if (op === '>') left = ls > rs;
          else if (op === '<=') left = ls <= rs;
          else if (op === '>=') left = ls >= rs;
        }
      }
      return left;
    }

    function parseConcat() {
      let left = parseAddSub();
      while (peek() && peek().type === 'OP' && peek().value === '&') {
        consume();
        const right = parseAddSub();
        left = String(left ?? '') + String(right ?? '');
      }
      return left;
    }

    function parseAddSub() {
      let left = parseMulDiv();
      while (peek() && peek().type === 'OP' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const right = parseMulDiv();
        const a = toNumber(left);
        const b = toNumber(right);
        if (Number.isNaN(a) || Number.isNaN(b)) return '#VALUE!';
        left = op === '+' ? a + b : a - b;
      }
      return left;
    }

    function parseMulDiv() {
      let left = parsePower();
      while (peek() && peek().type === 'OP' && (peek().value === '*' || peek().value === '/')) {
        const op = consume().value;
        const right = parsePower();
        const a = toNumber(left);
        const b = toNumber(right);
        if (Number.isNaN(a) || Number.isNaN(b)) return '#VALUE!';
        if (op === '/') {
          if (b === 0) return '#DIV/0!';
          left = a / b;
        } else {
          left = a * b;
        }
      }
      return left;
    }

    function parsePower() {
      let left = parseUnary();
      if (peek() && peek().type === 'OP' && peek().value === '^') {
        consume();
        const right = parsePower();
        return Math.pow(toNumber(left), toNumber(right));
      }
      return left;
    }

    function parseUnary() {
      if (peek() && peek().type === 'OP' && (peek().value === '-' || peek().value === '+')) {
        const op = consume().value;
        const val = parseUnary();
        return op === '-' ? -toNumber(val) : toNumber(val);
      }
      return parsePrimary();
    }

    function parseArg(asRef = false) {
      // Check if argument is a range like A1:B5
      if (
        tokens[pos] &&
        tokens[pos].type === 'IDENT' &&
        tokens[pos + 1] &&
        tokens[pos + 1].type === 'COLON' &&
        tokens[pos + 2] &&
        tokens[pos + 2].type === 'IDENT'
      ) {
        const start = consume().value;
        consume(); // colon
        const end = consume().value;
        const keys = expandRange(start, end);
        const matrix = expandRange2D(start, end);
        return {
          isRange: true,
          start,
          end,
          keys,
          matrix,
          values: keys.map((k) => evalCell(k)),
        };
      }
      if (asRef && tokens[pos] && tokens[pos].type === 'IDENT' && parseCellRef(tokens[pos].value)) {
        const refTok = consume();
        return { isRef: true, key: parseCellRef(refTok.value).key, value: evalCell(refTok.value) };
      }
      return parseComparison();
    }

    function flattenArgs(args) {
      const out = [];
      for (const a of args) {
        if (a && a.isRange) out.push(...a.values);
        else out.push(a);
      }
      return out;
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) return '';
      if (tok.type === 'NUMBER' || tok.type === 'STRING' || tok.type === 'BOOL') {
        consume();
        return tok.value;
      }
      if (tok.type === 'LPAREN') {
        consume();
        const val = parseComparison();
        if (peek() && peek().type === 'RPAREN') consume();
        return val;
      }
      if (tok.type === 'IDENT') {
        consume();
        const ident = tok.value;
        // Function call
        if (peek() && peek().type === 'LPAREN') {
          consume(); // '('
          const fnName = ident.toUpperCase();
          // Lazy IF evaluation
          if (fnName === 'IF') {
            const cond = parseComparison();
            if (peek() && peek().type === 'COMMA') consume();
            let trueVal = '';
            let falseVal = false;
            if (peek() && peek().type !== 'RPAREN') {
              trueVal = parseComparison();
            }
            if (peek() && peek().type === 'COMMA') {
              consume();
              if (peek() && peek().type !== 'RPAREN') {
                falseVal = parseComparison();
              }
            }
            if (peek() && peek().type === 'RPAREN') consume();
            return cond ? trueVal : falseVal;
          }

          const args = [];
          while (peek() && peek().type !== 'RPAREN') {
            args.push(parseArg());
            if (peek() && peek().type === 'COMMA') consume();
            else break;
          }
          if (peek() && peek().type === 'RPAREN') consume();
          return callFunction(fnName, args);
        }

        // Range outside function fallback or cell reference
        if (peek() && peek().type === 'COLON') {
          consume();
          const endTok = consume();
          const keys = expandRange(ident, endTok.value);
          return keys.map((k) => evalCell(k));
        }
        const ref = parseCellRef(ident);
        if (ref) {
          return evalCell(ref.key);
        }
        return `#NAME?`;
      }
      return '';
    }

    function callFunction(fn, args) {
      const flat = flattenArgs(args);
      const nums = flat.filter((v) => isNumericValue(v)).map((v) => toNumber(v));

      switch (fn) {
        case 'SUM':
          return nums.reduce((acc, v) => acc + v, 0);
        case 'AVERAGE':
        case 'AVG':
          return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : '#DIV/0!';
        case 'MIN':
          return nums.length ? Math.min(...nums) : 0;
        case 'MAX':
          return nums.length ? Math.max(...nums) : 0;
        case 'COUNT':
          return nums.length;
        case 'COUNTA':
          return flat.filter((v) => v !== '' && v !== null && v !== undefined).length;
        case 'ROUND': {
          const n = toNumber(args[0]);
          const d = args[1] !== undefined ? toNumber(args[1]) : 0;
          const factor = Math.pow(10, d);
          return Math.round(n * factor) / factor;
        }
        case 'INT':
          return Math.floor(toNumber(args[0]));
        case 'ABS':
          return Math.abs(toNumber(args[0]));
        case 'AND':
          return flat.every((v) => Boolean(v));
        case 'OR':
          return flat.some((v) => Boolean(v));
        case 'NOT':
          return !Boolean(args[0]);
        case 'COUNTIF': {
          const range = args[0]?.isRange ? args[0].values : [args[0]];
          const criteria = args[1];
          return range.filter((v) => matchCriteria(v, criteria)).length;
        }
        case 'SUMIF': {
          const critRange = args[0]?.isRange ? args[0].values : [args[0]];
          const criteria = args[1];
          const sumRange = args[2]?.isRange ? args[2].values : critRange;
          let total = 0;
          for (let i = 0; i < critRange.length; i++) {
            if (matchCriteria(critRange[i], criteria)) {
              total += toNumber(sumRange[i] ?? 0);
            }
          }
          return total;
        }
        case 'RANK':
        case 'RANK.EQ': {
          const val = toNumber(args[0]);
          const refVals = (args[1]?.isRange ? args[1].values : [args[1]])
            .filter((v) => isNumericValue(v))
            .map((v) => toNumber(v));
          const order = args[2] !== undefined ? toNumber(args[2]) : 0;
          const sorted = [...refVals].sort((a, b) => (order === 0 ? b - a : a - b));
          const idx = sorted.indexOf(val);
          return idx === -1 ? '#N/A' : idx + 1;
        }
        case 'VLOOKUP': {
          const lookupVal = args[0];
          const table = args[1];
          const colIdx = toNumber(args[2]);
          const exact = args[3] === undefined ? true : !Boolean(args[3]);
          if (!table?.matrix || !table.matrix.length) return '#VALUE!';
          if (colIdx < 1 || colIdx > table.matrix[0].length) return '#REF!';
          for (const rowKeys of table.matrix) {
            const firstCell = evalCell(rowKeys[0]);
            if (exact) {
              if (String(firstCell).trim().toLowerCase() === String(lookupVal).trim().toLowerCase()) {
                return evalCell(rowKeys[colIdx - 1]);
              }
            } else {
              if (toNumber(firstCell) <= toNumber(lookupVal)) {
                return evalCell(rowKeys[colIdx - 1]);
              }
            }
          }
          return '#N/A';
        }
        case 'LEFT': {
          const s = String(args[0] ?? '');
          const n = args[1] !== undefined ? toNumber(args[1]) : 1;
          return s.slice(0, n);
        }
        case 'RIGHT': {
          const s = String(args[0] ?? '');
          const n = args[1] !== undefined ? toNumber(args[1]) : 1;
          return s.slice(-n);
        }
        case 'MID': {
          const s = String(args[0] ?? '');
          const start = toNumber(args[1]) - 1;
          const len = toNumber(args[2]);
          return s.substr(Math.max(0, start), len);
        }
        case 'LEN':
          return String(args[0] ?? '').length;
        case 'UPPER':
          return String(args[0] ?? '').toUpperCase();
        case 'LOWER':
          return String(args[0] ?? '').toLowerCase();
        case 'PROPER':
          return String(args[0] ?? '').replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
        case 'CONCAT':
        case 'CONCATENATE':
          return flat.map((v) => String(v ?? '')).join('');
        case 'TODAY':
          return new Date().toLocaleDateString('vi-VN');
        default:
          return `#NAME?`;
      }
    }

    return parseComparison();
  }

  const values = {};
  const formatted = {};
  for (const key of Object.keys(cells)) {
    const val = evalCell(key);
    values[key] = val;
    formatted[key] = formatCellValue(val, cells[key]?.format);
  }
  return { values, formatted };
}

export function formatCellValue(val, format = 'general') {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'string' && val.startsWith('#')) return val;
  if (format === 'vnd' && isNumericValue(val)) {
    return `${Math.round(toNumber(val)).toLocaleString('vi-VN')} ₫`;
  }
  if (format === 'percent' && isNumericValue(val)) {
    return `${(toNumber(val) * 100).toFixed(1)}%`;
  }
  if (format === 'number' && isNumericValue(val)) {
    return Number(toNumber(val).toFixed(2)).toLocaleString('vi-VN');
  }
  if (format === 'date' && typeof val === 'string') {
    return val;
  }
  if (typeof val === 'number') {
    return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(2)));
  }
  return String(val);
}
