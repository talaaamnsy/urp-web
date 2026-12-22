// Built-in arithmetic evaluator & keypad state for uRP Manual Entry (PG-10)

const OPERATOR_MAP = {
  '+': '+',
  '-': '-',
  '−': '-',
  '*': '*',
  '×': '*',
  '/': '/',
  '÷': '/'
};

const OPERATORS = new Set(['+', '-', '*', '/']);

function tokenize(expr) {
  const cleaned = String(expr || '')
    .replace(/\s+/g, '')
    .replace(/,/g, '')
    .replace(/[−×÷]/g, (ch) => OPERATOR_MAP[ch] || ch);

  if (!cleaned) return ['0'];

  const tokens = [];
  let i = 0;
  while (i < cleaned.length) {
    const ch = cleaned[i];
    const prev = tokens[tokens.length - 1];
    const expectsUnary = i === 0 || OPERATORS.has(prev);

    if ((ch >= '0' && ch <= '9') || ch === '.' || (ch === '-' && expectsUnary)) {
      let numStr = ch;
      let dotCount = ch === '.' ? 1 : 0;
      i += 1;
      while (i < cleaned.length) {
        const next = cleaned[i];
        if (next >= '0' && next <= '9') {
          numStr += next;
          i += 1;
        } else if (next === '.' && dotCount === 0) {
          dotCount = 1;
          numStr += next;
          i += 1;
        } else {
          break;
        }
      }
      if (numStr === '-' || numStr === '.' || numStr === '-.') {
        throw new Error('INVALID_EXPRESSION: Incomplete number token');
      }
      tokens.push(Number(numStr));
    } else if (OPERATORS.has(ch)) {
      if (tokens.length === 0 || OPERATORS.has(prev)) {
        throw new Error('INVALID_EXPRESSION: Unexpected operator');
      }
      tokens.push(ch);
      i += 1;
    } else {
      throw new Error(`INVALID_EXPRESSION: Unsupported character "${ch}"`);
    }
  }

  // Allow trailing operator during live preview by ignoring it if present at end
  if (tokens.length > 1 && OPERATORS.has(tokens[tokens.length - 1])) {
    tokens.pop();
  }
  return tokens;
}

export function evaluateExpression(expr, decimals = 0) {
  const tokens = tokenize(expr);
  if (tokens.length === 1 && typeof tokens[0] === 'number') {
    const factor = 10 ** decimals;
    return Math.round(tokens[0] * factor) / factor;
  }

  // Pass 1: * and /
  const pass1 = [tokens[0]];
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i];
    const rhs = tokens[i + 1];
    if (op === '*') {
      pass1[pass1.length - 1] = pass1[pass1.length - 1] * rhs;
    } else if (op === '/') {
      if (rhs === 0) {
        throw new Error('DIVIDE_BY_ZERO: Cannot divide by zero');
      }
      pass1[pass1.length - 1] = pass1[pass1.length - 1] / rhs;
    } else {
      pass1.push(op, rhs);
    }
  }

  // Pass 2: + and -
  let result = pass1[0];
  for (let i = 1; i < pass1.length; i += 2) {
    const op = pass1[i];
    const rhs = pass1[i + 1];
    result = op === '+' ? result + rhs : result - rhs;
  }

  if (!Number.isFinite(result)) {
    throw new Error('INVALID_EXPRESSION: Non-finite result');
  }

  const factor = 10 ** decimals;
  return Math.round(result * factor) / factor;
}

export function pressCalculatorKey(expr, key) {
  const current = String(expr ?? '0') || '0';
  if (key === 'CLEAR') return '0';
  if (key === 'BACKSPACE') {
    const sliced = current.slice(0, -1);
    return sliced.length === 0 ? '0' : sliced;
  }

  const normalizedOp = OPERATOR_MAP[key];
  if (normalizedOp) {
    const last = current[current.length - 1];
    if (OPERATOR_MAP[last] || OPERATORS.has(last)) {
      return current.slice(0, -1) + normalizedOp;
    }
    return current + normalizedOp;
  }

  if (key === '000') {
    const parts = current.split(/[+\-*/−×÷]/);
    const tail = parts[parts.length - 1];
    if (current === '0' || tail === '0' || tail === '' || tail.endsWith('.')) {
      return current;
    }
    const digitsOnly = tail.replace(/\./g, '');
    if (digitsOnly.length + 3 > 15) return current;
    return `${current}000`;
  }

  if (key === '.') {
    const parts = current.split(/[+\-*/−×÷]/);
    const tail = parts[parts.length - 1];
    if (tail.includes('.')) return current;
    return current + '.';
  }

  if (/^\d$/.test(key)) {
    if (current === '0') return key;
    const parts = current.split(/[+\-*/−×÷]/);
    const tail = parts[parts.length - 1];
    if (tail === '0') {
      return current.slice(0, -1) + key;
    }
    const digitsOnly = tail.replace(/\./g, '');
    if (digitsOnly.length >= 15) return current;
    return current + key;
  }

  return current;
}

export function formatExpressionPreview(expr) {
  return String(expr ?? '0')
    .replace(/\*/g, '×')
    .replace(/\//g, '÷')
    .replace(/(?!^)-/g, '−');
}

export function hasOperator(expr) {
  return /[+\-*/−×÷]/.test(String(expr || '').slice(1));
}
