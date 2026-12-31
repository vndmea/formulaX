import { scanVerbatim } from '../verbatim';
import { ExpandError } from './error';

export type GulletTokenKind =
  | 'command'     // \ + 字母串（控制字）或 \ + 单个非字母（控制符号，含 \\）
  | 'verbatim'    // Complete literal atom, opaque to expansion and grouping.
  | 'groupStart'  // {
  | 'groupEnd'    // }
  | 'arg'         // #1..#9（# 后跟连续数字）
  | 'hash'        // 单个 #（后不跟数字）—— 字面 #，D1 拒绝
  | 'char';

export interface GulletToken {
  readonly kind: GulletTokenKind;
  /** 源内连续切片；字符 j 的源位置 = pos + j。 */
  readonly raw: string;
  readonly pos: number;
  readonly separated?: true;
}

export const LETTER = /^[A-Za-z]$/;

const DIGIT = /^[0-9]$/;

/** 切分源为 gullet token 流。控制字/控制符号与 parse.ts readCommandName 同口径。 */
export function tokenizeLatex(source: string): GulletToken[] {
  const tokens: GulletToken[] = [];
  const len = source.length;
  let i = 0;

  while (i < len) {
    const char = source[i];

    if (char === '%') {
      while (i < len && source[i] !== '\r' && source[i] !== '\n') i += 1;
      if (source[i] === '\r') i += 1;
      if (source[i] === '\n') i += 1;
      continue;
    }

    if (char === '\\') {
      const pos = i;
      if (i + 1 < len && LETTER.test(source[i + 1])) {
        // 控制字：\ + 连续字母串（如 \def、\mathbb、\cr、\R）。
        let j = i + 1;
        while (j < len && LETTER.test(source[j])) {
          j += 1;
        }
        const raw = source.slice(i, j);
        if (raw === '\\verb' && !isDefinitionTarget(tokens)) {
          const literal = scanVerbatim(source, j);
          if ('diagnostic' in literal) {
            const { type, position, message } = literal.diagnostic;
            throw new ExpandError(type, position, message);
          }
          tokens.push({ kind: 'verbatim', raw: source.slice(i, literal.end), pos });
          i = literal.end;
          continue;
        }
        tokens.push({ kind: 'command', raw, pos, ...(source[j] === '%' ? { separated: true } : {}) });
        i = j;
      } else {
        // 控制符号：\ + 单个非字母（含孤立结尾 \）。
        tokens.push({ kind: 'command', raw: source.slice(i, i + 2), pos });
        i += 2;
      }
      continue;
    }

    if (char === '#') {
      const pos = i;
      let j = i + 1;
      while (j < len && DIGIT.test(source[j])) {
        j += 1;
      }
      if (j === i + 1) {
        // 裸 #（非 \#，后不跟数字）：由 parse 层 invalid-character 拒绝。
        tokens.push({ kind: 'hash', raw: '#', pos });
        i += 1;
      } else {
        tokens.push({ kind: 'arg', raw: source.slice(i, j), pos });
        i = j;
      }
      continue;
    }

    if (char === '{') {
      tokens.push({ kind: 'groupStart', raw: '{', pos: i });
      i += 1;
      continue;
    }
    if (char === '}') {
      tokens.push({ kind: 'groupEnd', raw: '}', pos: i });
      i += 1;
      continue;
    }

    tokens.push({ kind: 'char', raw: char, pos: i });
    i += 1;
  }

  return tokens;
}

function isDefinitionTarget(tokens: GulletToken[]): boolean {
  let index = tokens.length - 1;
  while (isSpaceTok(tokens[index])) index -= 1;
  const braced = tokens[index]?.kind === 'groupStart';
  if (braced) {
    index -= 1;
    while (isSpaceTok(tokens[index])) index -= 1;
  }
  const previous = tokens[index];
  if (previous?.kind !== 'command') return false;
  const name = commandName(previous);
  if (name === 'newcommand' || name === 'renewcommand' || name === 'providecommand') return true;
  return !braced && (isDefCommandName(name) || name === 'let' || name === 'futurelet');
}

/** 空白字符 token（gullet 把空格当作普通 char token 切分）。 */
export function isSpaceTok(tok: GulletToken | undefined): boolean {
  return tok !== undefined && tok.kind === 'char' && /\s/.test(tok.raw);
}

/** 控制字（\ + 字母串）；区别于控制符号（\ + 单个非字母）与孤立结尾 \。 */
export function isControlWord(tok: GulletToken | undefined): boolean {
  return tok !== undefined && tok.kind === 'command' && tok.raw.length >= 2 && LETTER.test(tok.raw[1]);
}

/** 控制序列名（去反斜杠）。 */
export function commandName(tok: GulletToken): string {
  return tok.raw.slice(1);
}

/** \def 家族定义命令。 */
export function isDefCommandName(name: string): boolean {
  return name === 'def' || name === 'gdef' || name === 'edef' || name === 'xdef';
}

/** 读一个实参：单 token 或配对花括号组（解包）；跳前导空白；缺参返回空。 */
export function readArg(tokens: GulletToken[], i: number): { arg: GulletToken[]; index: number } {
  while (i < tokens.length && isSpaceTok(tokens[i])) {
    i += 1;
  }
  if (i >= tokens.length) {
    return { arg: [], index: i };
  }
  const t = tokens[i];
  if (t.kind === 'groupStart') {
    const inner: GulletToken[] = [];
    let depth = 1;
    i += 1;
    while (i < tokens.length && depth > 0) {
      const u = tokens[i];
      if (u.kind === 'groupStart') {
        depth += 1;
        inner.push(u);
      } else if (u.kind === 'groupEnd') {
        depth -= 1;
        if (depth > 0) {
          inner.push(u);
        }
      } else {
        inner.push(u);
      }
      i += 1;
    }
    return { arg: inner, index: i };
  }
  return { arg: [t], index: i + 1 };
}
