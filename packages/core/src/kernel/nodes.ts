import { createNodeId } from './ids';
import { cdChildRows } from './cd';
import { getDelimiter, legacyCloseDelimiter } from './delimiters';
import type {
  FormulaDelimiter,
  FormulaNode,
  FormulaRow,
  FormulaRowRole,
  FormulaSymbolNode,
} from './types';

type ChildRowRole = Exclude<FormulaRowRole, 'root'>;

export interface FormulaChildRow {
  role: ChildRowRole;
  row: FormulaRow;
}

/** 旧字面配对 `(`→`)`、`[`→`]`（命令式定界符无缺省配对，返回 undefined）。 */
export function closeDelimiterOf(open: FormulaDelimiter): ')' | ']' | undefined {
  return legacyCloseDelimiter(open);
}

/**
 * 按遍历顺序返回节点的全部子行（行主序）。矩阵单元格按行列顺序展开，
 * 运算符限位顺序为 sub 后 sup（与 Tab 前进顺序一致）。
 */
export function getChildRows(node: FormulaNode): FormulaChildRow[] {
  switch (node.type) {
    case 'symbol':
    case 'verbatim':
    case 'rule':
    case 'function':
    case 'declaration':
    case 'spacing':
    case 'breakControl':
    case 'delimiterSize':
    case 'middle':
      return [];
    case 'frac':
      return [
        { role: 'numerator', row: node.numerator },
        { role: 'denominator', row: node.denominator },
      ];
    case 'radical':
      return node.index
        ? [
            { role: 'index', row: node.index },
            { role: 'body', row: node.body },
          ]
        : [{ role: 'body', row: node.body }];
    case 'scripts': {
      const rows: FormulaChildRow[] = [{ role: 'base', row: node.base }];
      if (node.sub) {
        rows.push({ role: 'sub', row: node.sub });
      }
      if (node.sup) {
        rows.push({ role: 'sup', row: node.sup });
      }
      return rows;
    }
    case 'operator':
    case 'customOperator': {
      const rows: FormulaChildRow[] = node.type === 'customOperator' ? [{ role: 'body', row: node.body }] : [];
      if (node.sub) {
        rows.push({ role: 'sub', row: node.sub });
      }
      if (node.sup) {
        rows.push({ role: 'sup', row: node.sup });
      }
      return rows;
    }
    case 'delimiters':
      return [{ role: 'body', row: node.body }];
    case 'group':
    case 'inlineMath':
    case 'mathClass':
    case 'mod':
      return [{ role: 'body', row: node.body }];
    case 'mathAnnotation':
      return node.command === 'angln' ? [] : [{ role: 'body', row: node.body }];
    case 'box':
      return node.command === 'mathstrut' ? [] : [{ role: 'body', row: node.body }];
    case 'accent':
      return [{ role: 'base', row: node.base }];
    case 'overunder': {
      const rows: FormulaChildRow[] = [{ role: 'base', row: node.base }];
      if (node.command === 'stackrel' && node.note) {
        return [{ role: 'note', row: node.note }, ...rows];
      }
      if (node.note) {
        rows.push({ role: 'note', row: node.note });
      }
      return rows;
    }
    case 'stretchyArrow': {
      const rows: FormulaChildRow[] = [{ role: 'above', row: node.above }];
      if (node.below) rows.push({ role: 'below', row: node.below });
      return rows;
    }
    case 'text':
    case 'formulaTag':
      return [{ role: 'content', row: node.content }];
    case 'color':
      return [{ role: 'body', row: node.body }];
    case 'colorBox':
      return [{ role: 'body', row: node.body }];
    case 'font':
      return [{ role: 'body', row: node.body }];
    case 'pmb':
      return [{ role: 'body', row: node.body }];
    case 'matrix':
      return node.cells.map((row) => ({ role: 'cell' as const, row }));
    case 'cd':
      return cdChildRows(node);
    case 'multiline':
      // 行主序展平（rows[r][c] 顺序），与矩阵 cells 同口径：Tab 顺行序移动。
      return node.rows.flat().map((row) => ({ role: 'cell' as const, row }));
    case 'substack':
      return node.rows.map((row) => ({ role: 'cell' as const, row }));
    case 'cr':
    case 'numberSuppression':
      return [];
    default: {
      // 编译期穷举保护：新增节点类型而未加子行分支时立即报编译错误。
      const unhandled: never = node;
      throw new Error('unhandled node type in getChildRows: ' + String((unhandled as FormulaNode).type));
    }
  }
}

/**
 * 槽位必填判定：限位（sub/sup）与既有结构行空置时必填；
 * 矩阵单元格空置合法；root 不算槽。
 */
export function slotRequired(role: FormulaRowRole): boolean {
  return role !== 'root' && role !== 'cell' && role !== 'below';
}

export function createRow(children: FormulaNode[] = []): FormulaRow {
  return { type: 'row', id: createNodeId('row'), children };
}

export function createSymbol(value: string): FormulaSymbolNode {
  return { type: 'symbol', id: createNodeId('sym'), value };
}

/** 命令式符号节点：value 为渲染字形，command 保留原始拼写（\to vs \rightarrow）。 */
export function createCommandSymbol(value: string, command: string): FormulaSymbolNode {
  return { type: 'symbol', id: createNodeId('sym'), value, command };
}

/**
 * 键入式符号节点（5-I12）：字面 `|` 与解析路径同构——value 取定界符表字形
 * （U+2223），literal 保留源拼写，保证键入/载入/保存三路一致且可挂角标。
 * T5-A：`/` 与 `.` 同样带 literal 标记（KaTeX 允许 `a/^2`、`a.^2` 挂角标）。
 */
export function createTypedSymbol(value: string): FormulaSymbolNode {
  if (value === '|') {
    return { type: 'symbol', id: createNodeId('sym'), value: getDelimiter('|')!.glyph, literal: '|' };
  }
  if (value === '/' || value === '.') {
    return { type: 'symbol', id: createNodeId('sym'), value, literal: value };
  }
  return createSymbol(value);
}

export function isOperatorNameCharacter(value: string): boolean {
  return /^[A-Za-z]$/.test(value);
}

/** 可直接键入的字符：字母数字、四则运算符、关系符、竖线与 T5-A 的 `/` `.`。 */
export function isFormulaCharacter(value: string): boolean {
  return /^[A-Za-z0-9=+\-<>|\/.!:']$/.test(value);
}

export function createLiteralPrime(): FormulaSymbolNode {
  return { ...createCommandSymbol('\u2032', 'prime'), literal: "'" }; // U+2032 PRIME
}

export function isLiteralPrime(node: FormulaNode | undefined): node is FormulaSymbolNode & { literal: "'" } {
  return node?.type === 'symbol' && node.literal === "'";
}

/** A postfix prime carries its spelling separately from an explicit \prime symbol. */
export function isPostfixPrime(node: FormulaNode | undefined): boolean {
  return isLiteralPrime(node) || (node?.type === 'symbol' && node.command === 'rq' && node.value === '\u2032');
}

export function canAttachLiteralPrime(node: FormulaNode | undefined): node is FormulaNode {
  return node?.type === 'symbol' || canAttachScript(node);
}

export function canAttachScript(node: FormulaNode | undefined): node is FormulaNode {
  if (node === undefined) {
    return false;
  }
  switch (node.type) {
    case 'symbol':
      // 表内命令符号（\alpha 等）可作底数；裸字符仅字母数字可。
      // 5-I12：字面竖线（literal='|'）可作底数（KaTeX 允许 |x|^2 形式）。
      return node.literal !== undefined || /^[A-Za-z0-9!:]$/.test(node.value) || node.command !== undefined;
    case 'operator':
    case 'customOperator':
      // 运算符的上下限是节点自身字段，不允许再包 scripts。
      return false;
    case 'declaration':
    case 'spacing':
    case 'breakControl':
      // 间距原子不是可挂角标的底数。
      return false;
    case 'formulaTag':
    case 'numberSuppression':
      return false;
    case 'cr':
      // 顶层换行节点是行流 break，不是可挂角标的底数。
      return false;
    case 'overunder':
      // 花括号（overbrace/underbrace）的注记是自身 note 槽，不再包 scripts；
      // 其余 over/under（线、叠排）可作底数照常挂角标。
      return node.command !== 'overbrace' && node.command !== 'underbrace';
    default:
      return true;
  }
}
