/**
 * 4-I3 探针·判别对照组 1：`./browser` 子路径类型引用 HTMLElement，
 * 在无 DOM lib 下必须编译失败——证明探针真能区分（防假阴性）。
 */
import { createFormulaEditor } from '@formulaxjs/formula-editor/browser';
import type { FormulaEditorHandle } from '@formulaxjs/formula-editor/browser';

export function domfreeMount(el: HTMLElement): FormulaEditorHandle {
  return createFormulaEditor({ el });
}
