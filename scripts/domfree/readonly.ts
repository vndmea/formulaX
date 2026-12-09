/**
 * 4-I3 探针·判别对照组 2：`./readonly` 子路径类型在无 DOM lib 下必须编译失败。
 * 夹具去 DOM 化（b55ba7e1 补充）：本文件不出现任何 DOM 全局名（不用 document），
 * 只 re-export 发布入口符号；DOM 名错误必须源自 packages/formula-editor/dist/readonly.d.ts 自身。
 */
import { renderFormula } from '@formulaxjs/formula-editor/readonly';

export const domfreeRender = renderFormula;