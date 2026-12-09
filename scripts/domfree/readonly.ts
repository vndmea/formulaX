/**
 * 4-I3 探针·判别对照组 2：`./readonly` 子路径类型引用 Document / SVGElement，
 * 在无 DOM lib 下必须编译失败——证明探针真能区分（防假阴性）。
 */
import { renderFormula } from '@formulaxjs/formula-editor/readonly';

export const domfreeRender = (latex: string): ReturnType<typeof renderFormula> =>
  renderFormula(latex, { document, metrics: { width: 8, height: 16 } });
