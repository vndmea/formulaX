import type { FormulaDoc, FormulaNode, FormulaRow } from '../types';
import { canAttachScript, closeDelimiter } from '../nodes';
import { getFunctionAtom } from '../symbols';

const LETTER = /^[A-Za-z]$/;

export function serializeFormulaDoc(doc: FormulaDoc): string {
  return serializeRow(doc.root);
}

export function serializeRow(row: FormulaRow): string {
  let out = '';
  for (const [index, node] of row.children.entries()) {
    out += serializeNode(node);
    if (node.type === 'function' && getFunctionAtom(node.name)) {
      // 命令形式函数（\sin）后继字母补空格，避免粘连成未知命令；
      // \operatorname{...} 形式以 } 自界定，无粘连歧义，保留紧凑输出不加空格。
      const next = row.children[index + 1];
      if (next?.type === 'symbol' && LETTER.test(next.value)) {
        out += ' ';
      }
    }
  }
  return out;
}

function braced(row: FormulaRow): string {
  return '{' + serializeRow(row) + '}';
}

function serializeNode(node: FormulaNode): string {
  switch (node.type) {
    case 'symbol':
      // 命令式符号保留原始拼写（\to 与 \rightarrow 同字形不同命令）。
      return node.command ? '\\' + node.command : node.value;
    case 'function':
      // 表内函数保留命令拼写（\sin）；表外名称（如 \operatorname{foo} 导入的
      // 原子）按 \operatorname{name} 输出——序列化按表成员身份判定，不记录
      // 导入拼写（\operatorname{sin} 保存为 \sin，语义等价）。
      return getFunctionAtom(node.name) ? '\\' + node.name : '\\operatorname{' + node.name + '}';
    case 'operator': {
      let out = '\\' + node.command;
      if (node.limits) {
        out += '\\' + node.limits;
      }
      if (node.sub) {
        out += '_{' + serializeRow(node.sub) + '}';
      }
      if (node.sup) {
        out += '^{' + serializeRow(node.sup) + '}';
      }
      return out;
    }
    case 'matrix': {
      const rows: string[] = [];
      for (let start = 0; start < node.cells.length; start += node.columns) {
        rows.push(node.cells.slice(start, start + node.columns).map(serializeRow).join('&'));
      }
      return '\\begin{' + node.env + '}' + rows.join('\\\\') + '\\end{' + node.env + '}';
    }
    case 'spacing':
      return '\\' + node.command;
    case 'frac': {
      // 显式变体按导入拼写保存：\dfrac/\tfrac 不折叠为 \frac（EDITOR-008）。
      const command = node.style === 'display' ? 'dfrac' : node.style === 'text' ? 'tfrac' : 'frac';
      return '\\' + command + braced(node.numerator) + braced(node.denominator);
    }
    case 'radical':
      return '\\sqrt' + (node.index ? '[' + serializeRow(node.index) + ']' : '') + braced(node.body);
    case 'scripts': {
      const [item] = node.base.children;
      const bareBase = node.base.children.length === 1 && item?.type !== 'scripts' && canAttachScript(item);
      const base = bareBase ? serializeRow(node.base) : braced(node.base);
      const sub = node.sub ? '_' + braced(node.sub) : '';
      const sup = node.sup ? '^' + braced(node.sup) : '';
      return base + sub + sup;
    }
    case 'delimiters': {
      const open = (node.stretchy ? '\\left' : '') + node.open;
      const close = (node.stretchy ? '\\right' : '') + closeDelimiter[node.open];
      return open + serializeRow(node.body) + close;
    }
    case 'group':
      return braced(node.body);
    default: {
      // 编译期穷举保护：新增节点类型而未加序列化分支时立即报编译错误，
      // 而不是把节点静默序列化成空串（pro0813 §10 建议）。
      const unhandled: never = node;
      throw new Error('unhandled node type in serialize: ' + String((unhandled as FormulaNode).type));
    }
  }
}
