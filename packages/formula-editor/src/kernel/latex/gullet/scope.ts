import type { GulletToken } from './tokens';

/** 一个宏定义：定义体 token 流 + 参数个数（0..9）。 */
export interface MacroDef {
  readonly tokens: GulletToken[];
  readonly numArgs: number;
  /** 预定义宏标记（\R 等）：展开时 body 重定位到调用处，而非定义处。 */
  readonly builtin?: boolean;
  /** 引擎参数标记（\arraystretch）：\begin 时读值，不参与普通宏展开语义。 */
  readonly engineParam?: boolean;
  /** T5-B2 专用展开助手：`\Braket`/`\Set`/`\set` 的实参扫描方式（不暴露给用户）。 */
  readonly helper?: BraketHelperKind;
}

/**
 * T5-B2 助手种类：三者外层定界符与首个分隔符规则不同。
 * `set` 与 `smallset` 必须分开登记——`\Set` 外层是 `\left\{ … \right\}`，`\set` 是普通花括号。
 */
export type BraketHelperKind = 'braket' | 'set' | 'smallset';

/**
 * 宏作用域栈（架构裁定 3）：下标 0 为全局层，之上为花括号组/环境体的本地层。
 * \gdef/\global/\xdef 写全局层；其余写当前顶层；lookup 自顶向下，先本地后全局。
 */
export class Namespace {
  private readonly scopes: Array<Map<string, MacroDef>> = [new Map()];

  has(name: string): boolean {
    return this.get(name) !== undefined;
  }

  get(name: string): MacroDef | undefined {
    for (let i = this.scopes.length - 1; i >= 0; i -= 1) {
      const def = this.scopes[i].get(name);
      if (def !== undefined) {
        return def;
      }
    }
    return undefined;
  }

  set(name: string, def: MacroDef, global: boolean): void {
    const scope = global ? this.scopes[0] : this.scopes[this.scopes.length - 1];
    scope.set(name, def);
  }

  beginGroup(): void {
    this.scopes.push(new Map());
  }

  endGroup(): void {
    if (this.scopes.length > 1) {
      this.scopes.pop();
    }
  }
}
