import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula, FORMULA_FONT_FAMILY } from '../src/layout/layout';
import { mathClassOfNode } from '../src/layout/spacing';
import { TEXT_COMMANDS, getText } from '../src/kernel/text';
import type { FormulaDoc } from '../src/index';
import type { FormulaTextNode } from '../src/kernel/types';

/**
 * 5-P5 批次三第一包（文本模式 7 条命令 + F3 一致化顺带项）。
 *
 * 命令：\text \textbf \textit \textnormal \textrm \textsf \texttt。
 * 语义裁定（glm，随派单生效）：
 *  - 文本字面集 = [A-Za-z0-9] + 空格 + `, . ; : ! ? ( ) ' " -`。
 *  - 空白显著但按空格语义折叠：连续空白折一个空格、首尾去除（保存往返稳定）。
 *  - 保拼写：语义不同命令不折叠（\textbf{a} ≠ \text{a}；\text ≠ \textrm）。
 *  - 嵌套数学命令 → unsupported-command。T7-B21 允许花括号局部文本作用域。
 * 契约要点：内容为单一子行、整体按 Ord；文本字符正体（非数学变量斜体）、
 * 无自动间距（连字符 `-` 不得套 bin 间距）；内容逐字符成盒供光标按字符定位。
 * 字体族 sans/mono 栈已由 QA 核准（5-Q4 §16 转正），本文件锁定核准值。
 */

function mustParse(source: string): FormulaDoc {
  const result = parseLatex(source);
  if (!result.ok) {
    throw new Error('expected parse to succeed: ' + JSON.stringify(result.diagnostics));
  }
  return result.doc;
}

function mustFail(source: string): { type: string; position: number; message: string } {
  const result = parseLatex(source);
  if (result.ok) {
    throw new Error('expected parse to fail: ' + source);
  }
  return result.diagnostics[0];
}

/** 固定度量：width = fontSize/2（单字符）、height = fontSize（与既有测试同约定）。 */
const metrics = {
  measureText: (_text: string, style: { fontSize: number }) => ({
    width: style.fontSize / 2,
    height: style.fontSize,
  }),
};

const COMMANDS = ['text', 'textbf', 'textit', 'textnormal', 'textrm', 'textsf', 'texttt', 'textmd', 'textup'];

/** 取文本内容行的字符子盒（root.children[0] 为 text 盒，其 [0] 为内容行）。 */
function contentChars(source: string) {
  const textBox = layoutFormula(mustParse(source), metrics).root.children?.[0];
  const contentRow = textBox?.children?.[0];
  return contentRow?.children ?? [];
}

describe('5-P5 文本模式命令（text node）', () => {
  it('registers 9 text commands with distinct metadata', () => {
    expect(TEXT_COMMANDS.map((entry) => entry.command)).toEqual(COMMANDS);
    expect(getText('textbf')?.fontWeight).toBe(700);
    expect(getText('textit')?.fontStyle).toBe('italic');
    expect(getText('text')).toEqual({ command: 'text' });
    // 语义不同命令不折叠：\textnormal 与 \text 是不同命令（保拼写）。
    expect(getText('textnormal')?.command).toBe('textnormal');
    expect(getText('textsf')?.fontFamily).toBe('sans');
    expect(getText('texttt')?.fontFamily).toBe('mono');
    expect(getText('nonsense')).toBeUndefined();
  });

  it('parses each command to a text node carrying the command and content', () => {
    for (const command of COMMANDS) {
      const node = mustParse('\\' + command + '{hi}').root.children[0] as FormulaTextNode;
      expect(node, command).toMatchObject({ type: 'text', command });
      expect(node.content.children, command).toHaveLength(2);
      expect(node.content.children[0], command).toMatchObject({ type: 'symbol', value: 'h' });
      expect(node.content.children[1], command).toMatchObject({ type: 'symbol', value: 'i' });
    }
  });

  it('roundtrips each command preserving its own spelling', () => {
    for (const command of COMMANDS) {
      const source = '\\' + command + '{hi}';
      expect(serializeFormulaDoc(mustParse(source)), command).toBe(source);
    }
  });

  it('does not fold semantically distinct commands into \\text', () => {
    expect(serializeFormulaDoc(mustParse('\\textbf{a}'))).toBe('\\textbf{a}');
    expect(serializeFormulaDoc(mustParse('\\textit{a}'))).toBe('\\textit{a}');
    expect(serializeFormulaDoc(mustParse('\\textrm{a}'))).toBe('\\textrm{a}');
    expect(serializeFormulaDoc(mustParse('\\textnormal{a}'))).toBe('\\textnormal{a}');
    expect(serializeFormulaDoc(mustParse('\\textsf{a}'))).toBe('\\textsf{a}');
    expect(serializeFormulaDoc(mustParse('\\texttt{a}'))).toBe('\\texttt{a}');
  });

  it('folds consecutive whitespace to one space and trims leading/trailing', () => {
    expect(serializeFormulaDoc(mustParse('\\text{a  b}'))).toBe('\\text{a b}');
    expect(serializeFormulaDoc(mustParse('\\text{ ab }'))).toBe('\\text{ab}');
    expect(serializeFormulaDoc(mustParse('\\text{ }'))).toBe('\\text{}');
    // 单空格保持稳定（空白显著，但已折叠口径下往返稳定）。
    expect(serializeFormulaDoc(mustParse('\\text{if and only if}'))).toBe('\\text{if and only if}');
  });

  it('treats }) as self-delimiting so \\text{a}b does not insert a separator space', () => {
    const doc = mustParse('\\text{a}b');
    expect(doc.root.children).toHaveLength(2);
    // 不以控制字收尾 → d1 分隔空格规则不触发。
    expect(serializeFormulaDoc(doc)).toBe('\\text{a}b');
  });

  it('rejects nested math commands and out-of-set characters inside text', () => {
    expect(mustFail('\\text{a\\frac{b}{c}}').type).toBe('unsupported-command');
    // `+` 不在文本字面集（[A-Za-z0-9 ,.;:!?()'\"-] 无 +）。
    expect(mustFail('\\text{a+b}').type).toBe('invalid-character');
    // T7-B21 局部组保留正文文本字面规则。
    expect(serializeFormulaDoc(mustParse('\\text{a{b}}'))).toBe('\\text{a{b}}');
    expect(mustFail('\\text{a{+}}').type).toBe('invalid-character');
  });

  it('participates in auto-spacing as an Ord atom', () => {
    expect(mathClassOfNode(mustParse('\\text{a}').root.children[0])).toBe('ord');
    expect(mathClassOfNode(mustParse('\\textbf{a}').root.children[0])).toBe('ord');
  });

  it('lays text characters upright with the serif family', () => {
    const [a] = contentChars('\\text{a}');
    expect(a?.kind).toBe('symbol');
    expect(a?.fontStyle).toBe('normal'); // 正体，与数学变量斜体区分。
    expect(a?.fontFamily).toBe(FORMULA_FONT_FAMILY);
  });

  it('applies bold weight, italic style, sans and mono families', () => {
    const [bd] = contentChars('\\textbf{a}');
    expect(bd?.fontWeight).toBe(700);

    const [it] = contentChars('\\textit{a}');
    expect(it?.fontStyle).toBe('italic');

    const [sf] = contentChars('\\textsf{a}');
    expect(sf?.fontFamily).toBe('Arial, Helvetica, sans-serif'); // QA 已核准（5-Q4 §16 转正）

    const [tt] = contentChars('\\texttt{a}');
    expect(tt?.fontFamily).toBe('Consolas, Menlo, monospace'); // QA 已核准（5-Q4 §16 转正）
  });

  it('does not apply math bin spacing to a hyphen in text content', () => {
    const [a, dash, b] = contentChars('\\text{a-b}');
    // 无自动间距：b 紧贴连字符右侧（而非 ord|bin 的 medium 间距）。
    expect(b!.x).toBe(dash!.x + dash!.width);
    expect(dash!.x).toBe(a!.x + a!.width);
  });

  it('accepts a script on a text node and roundtrips', () => {
    expect(serializeFormulaDoc(mustParse('\\text{a}^2'))).toBe('\\text{a}^{2}');
  });

  it('types the text literal set (incl. space and !) inside text content only', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\text{a}')).toEqual({ ok: true });
    const textNode = session.getDoc().root.children[0] as FormulaTextNode;
    const contentId = textNode.content.id;

    session.setCaret(contentId, 1);
    // 文本模式下空格、! 、? 可键入（数学模式不可键入 !）。
    expect(session.insertText(' ')).toBe(true);
    expect(session.insertText('!')).toBe(true);
    expect(session.insertText('b')).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: '\\text{a !b}' });

    // 文本字面集外的 `=` 在文本模式同样拒收。
    session.setCaret(contentId, 0);
    expect(session.insertText('=')).toBe(false);
  });

  it('accepts ! in math mode and still rejects a typed space', () => {
    const session = createKernelSession();
    expect(session.loadLatex('a')).toEqual({ ok: true });
    session.setCaret(session.getDoc().root.id, 1);
    expect(session.insertText('!')).toBe(true);
    expect(session.insertText(' ')).toBe(false);
    expect(session.save()).toEqual({ ok: true, latex: 'a!' });
  });

  it('reports an empty text content as an incomplete save target', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\text{}')).toEqual({ ok: true });
    const result = session.save();
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('incomplete');
    }
  });

  it('reuses structured delete and undo for a text node', () => {
    const session = createKernelSession();
    expect(session.loadLatex('x\\text{a}b')).toEqual({ ok: true });
    const root = session.getDoc().root;
    expect(root.children).toHaveLength(3);
    // 两步删除（退格选中→删）作用于 text 节点。
    session.setCaret(root.id, 2);
    expect(session.deleteBackward()).toBe(false); // 选中 text 节点
    expect(session.deleteBackward()).toBe(true);  // 删除 text 节点
    expect(session.save()).toEqual({ ok: true, latex: 'xb' });
    expect(session.undo()).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: 'x\\text{a}b' });
  });
});

describe('5-P5 F1 文本模式粘贴（pasteLatex context guard）', () => {
  it('pastes multi-word text preserving the space symbol', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\text{}')).toEqual({ ok: true });
    const contentId = (session.getDoc().root.children[0] as FormulaTextNode).content.id;
    session.setCaret(contentId, 0);
    expect(session.pasteLatex('hello world')).toEqual({ ok: true });
    expect(session.save()).toEqual({ ok: true, latex: '\\text{hello world}' });
    // 空格不丢：内容行 11 个 symbol（hello + 空格 + world）。
    const textNode = session.getDoc().root.children[0] as FormulaTextNode;
    expect(textNode.content.children).toHaveLength(11);
    expect(textNode.content.children[5]).toMatchObject({ type: 'symbol', value: ' ' });
  });

  it('rejects an out-of-set character paste without changing the document', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\text{a}')).toEqual({ ok: true });
    const contentId = (session.getDoc().root.children[0] as FormulaTextNode).content.id;
    session.setCaret(contentId, 1);
    expect(session.pasteLatex('+')).toEqual({
      ok: false,
      diagnostics: [{ type: 'invalid-character', position: 0, message: 'cannot paste this content in text mode' }],
    });
    expect(session.save()).toEqual({ ok: true, latex: '\\text{a}' });
  });

  it('rejects a math command paste without changing the document', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\text{a}')).toEqual({ ok: true });
    const contentId = (session.getDoc().root.children[0] as FormulaTextNode).content.id;
    session.setCaret(contentId, 1);
    expect(session.pasteLatex('\\frac{1}{2}')).toEqual({
      ok: false,
      diagnostics: [{ type: 'invalid-character', position: 0, message: 'cannot paste this content in text mode' }],
    });
    expect(session.save()).toEqual({ ok: true, latex: '\\text{a}' });
  });

  it('folds consecutive whitespace to a single space on paste', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\text{}')).toEqual({ ok: true });
    const contentId = (session.getDoc().root.children[0] as FormulaTextNode).content.id;
    session.setCaret(contentId, 0);
    expect(session.pasteLatex('a  b')).toEqual({ ok: true });
    expect(session.save()).toEqual({ ok: true, latex: '\\text{a b}' });
  });

  it('keeps math-mode paste behavior unchanged', () => {
    const session = createKernelSession();
    expect(session.loadLatex('x')).toEqual({ ok: true });
    session.setCaret(session.getDoc().root.id, 1);
    expect(session.pasteLatex('\\frac{1}{2}')).toEqual({ ok: true });
    expect(session.save()).toEqual({ ok: true, latex: 'x\\frac{1}{2}' });
  });

  it('leaves no history residue after a rejected paste', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\text{a}')).toEqual({ ok: true });
    const contentId = (session.getDoc().root.children[0] as FormulaTextNode).content.id;
    session.setCaret(contentId, 1);
    expect(session.canUndo()).toBe(false); // loadLatex 已清历史
    expect(session.pasteLatex('+').ok).toBe(false);
    // 拒绝不产生撤销项，也不改变文档。
    expect(session.canUndo()).toBe(false);
    expect(session.undo()).toBe(false);
    expect(session.save()).toEqual({ ok: true, latex: '\\text{a}' });
  });

  it('roundtrips an accepted text-mode paste through save and load', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\text{}')).toEqual({ ok: true });
    const contentId = (session.getDoc().root.children[0] as FormulaTextNode).content.id;
    session.setCaret(contentId, 0);
    expect(session.pasteLatex('if and only if')).toEqual({ ok: true });
    const saved = session.save();
    expect(saved).toEqual({ ok: true, latex: '\\text{if and only if}' });
    if (saved.ok) {
      expect(session.loadLatex(saved.latex)).toEqual({ ok: true });
    }
    expect(session.save()).toEqual({ ok: true, latex: '\\text{if and only if}' });
  });
});
