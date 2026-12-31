import type { FormulaDiagnosticType } from '../../types';

/** 展开阶段的诊断（位置已在源坐标系，无需 posMap 重映射）。 */
export class ExpandError extends Error {
  constructor(
    readonly type: FormulaDiagnosticType,
    readonly position: number,
    message: string,
  ) {
    super(message);
  }
}
