/**
 * 4-I3 探针·正例：内核入口（`.` 子路径）的类型面在无 DOM lib 下必须可编译。
 *
 * 只从 @formulaxjs/formula-editor 的 `.` 入口导入（dist/index.d.ts），
 * tsconfig.domfree 限定 lib: ["ES2022"]（无 dom / DOM / DOM.Iterable）。
 * 文件里不允许出现 console 等 DOM/Node 全局（无 lib 解析会直接报错）。
 */
import {
  parseLatex,
  serializeFormulaDoc,
  createKernelSession,
} from '@formulaxjs/formula-editor';
import type {
  FormulaDoc,
  FormulaNode,
  FormulaStructure,
  ParseLatexResult,
  KernelSessionOptions,
} from '@formulaxjs/formula-editor';

export const domfreeParse: (source: string) => ParseLatexResult = parseLatex;

export const domfreeOptions: KernelSessionOptions = {};

const session = createKernelSession(domfreeOptions);
const loadResult = session.loadLatex('\\frac{1}{2}');
if (loadResult.ok) {
  const doc: FormulaDoc = session.getDoc();
  const latex: string = serializeFormulaDoc(doc);
  if (latex.length === 0) {
    throw new Error('empty serialization');
  }
}

const structure: FormulaStructure = { type: 'frac' };
const changed: boolean = session.insertStructure(structure);
if (!changed) {
  throw new Error('structure insert rejected');
}

export function domfreeWalkNode(node: FormulaNode): string {
  return node.type;
}
