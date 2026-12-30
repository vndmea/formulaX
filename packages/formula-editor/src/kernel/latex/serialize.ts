import type { FormulaDoc, FormulaFractionNode, FormulaNode, FormulaRow } from '../types';
import type { FractionLength } from '../fraction';
import { serializeCd } from '../cd';
import { canAttachLiteralPrime, canAttachScript, isLiteralPrime, isPostfixPrime } from '../nodes';
import { getFunctionAtom } from '../symbols';
import { bracketNoteRole, getOverUnder, getTextAccent } from '../accents';
import { foldTextAtoms, isOrdinaryTextSpace } from '../text';
import { isNumberingEnv } from '../multiline-env';

const LETTER = /^[A-Za-z]$/;

/** 序列化输出尾段是控制字（\ + 连续字母）——后继字母会粘连进该命令。 */
const CONTROL_WORD_END = /\\[A-Za-z]+$/;
const CHAR_CODE_END = /\\char[0-9]+$/;

function endsWithControlWord(chunk: string): boolean {
  return CONTROL_WORD_END.test(chunk);
}

/** 序列化输出是否以 ASCII 字母开头。 */
function startsWithAsciiLetter(chunk: string): boolean {
  return LETTER.test(chunk[0] ?? '');
}

export function serializeFormulaDoc(doc: FormulaDoc): string {
  return serializeRow(doc.root);
}

export function serializeRow(row: FormulaRow): string {
  return joinSerializedNodes(row.children.map((node, index) => serializeNode(node, index === row.children.length - 1)), row.children);
}

function joinSerializedNodes(chunks: readonly string[], nodes: readonly FormulaNode[]): string {
  // 单一分隔规则（替代原函数表特例）：某节点输出的尾段是控制字、且后继节点输出
  // 的首字符是字母时，补一个空格，避免两者粘连成未知命令（\quadb、\limitsx 等）。
  // 覆盖 spacing 节点、带命令 symbol、operator 命令、operator 的 \limits/\nolimits
  // 后缀、后继 scripts 的裸字母基座；后继为数字、反斜杠、{、^、_ 或标点时以字母
  // 判定天然不加；\operatorname{...} 以 } 自界定不加；行尾不加。
  let out = '';
  chunks.forEach((chunk, index) => {
    out += chunk;
    const next = chunks[index + 1];
    const node = nodes[index];
    if (node?.type === 'cr' && node.command === 'newline' && next?.startsWith('[')) {
      out += '{}';
    } else if (next !== undefined && node?.type !== 'verbatim' && (
      (endsWithControlWord(chunk) && startsWithAsciiLetter(next))
      || (CHAR_CODE_END.test(chunk) && /^[0-9]/.test(next))
    )) {
      out += ' ';
    }
  });
  return out;
}

export function serializeTextRow(row: FormulaRow, keepEdges = false): string {
  const nodes = foldTextAtoms(row.children, keepEdges);
  const children = nodes.map((node, index) => {
    if (node.type !== 'symbol' || !isOrdinaryTextSpace(node)) return node;
    const previous = nodes[index - 1];
    // A raw space after a control word is consumed by the text lexer.
    const followsControlWord = (
      (previous?.type === 'symbol' && previous.command !== 'textbackslash')
      || previous?.type === 'declaration'
      || (previous?.type === 'spacing' && !previous.length && !previous.shorthand)
      || (previous?.type === 'box' && previous.command === 'mathstrut')
    )
      && /^[A-Za-z]+$/.test(previous.command ?? '');
    const atEdge = index === 0 || index === nodes.length - 1;
    return followsControlWord || atEdge ? { ...node, command: 'space' } : node;
  });
  return joinSerializedNodes(children.map((node, index) => node.type === 'group'
    ? '{' + serializeTextRow(node.body) + '}'
    : serializeNode(node, index === children.length - 1)), children);
}

function braced(row: FormulaRow): string {
  return '{' + serializeRow(row) + '}';
}

function serializeFraction(node: FormulaFractionNode): string {
  const { variant } = node;
  const argumentsText = braced(node.numerator) + braced(node.denominator);
  if (!variant) {
    const command = node.style === 'display' ? 'dfrac' : node.style === 'text' ? 'tfrac' : 'frac';
    return '\\' + command + argumentsText;
  }
  const command = '\\' + variant.command;
  switch (variant.command) {
    case 'binom':
    case 'dbinom':
    case 'tbinom':
      return command + argumentsText;
    case 'cfrac':
      return command + (variant.alignment ? '[' + variant.alignment + ']' : '') + argumentsText;
    case 'genfrac':
      return command + '{' + (variant.open ?? '') + '}{' + (variant.close ?? '') + '}'
        + lengthArgument(variant.length) + '{' + (variant.style ?? '') + '}' + argumentsText;
    case 'above':
      return '{' + serializeRow(node.numerator) + command + lengthArgument(variant.length) + serializeRow(node.denominator) + '}';
    default: {
      const denominator = serializeRow(node.denominator);
      const space = startsWithAsciiLetter(denominator) ? ' ' : '';
      return '{' + serializeRow(node.numerator) + command + space + denominator + '}';
    }
  }
}

function lengthArgument(length: FractionLength | undefined): string {
  return '{' + (length ? length.decimal + length.unit : '') + '}';
}

function serializeSuperscript(sup: FormulaRow): string {
  const children = sup.children;
  const firstExplicit = children.findIndex((child) => !isPostfixPrime(child));
  const count = firstExplicit < 0 ? children.length : firstExplicit;
  const primes = children.slice(0, count).map((child) => isLiteralPrime(child) ? "'" : '\\rq').join('');
  const explicit = count < children.length || children.length === 0
    ? '^' + braced({ ...sup, children: children.slice(count) })
    : '';
  return primes + explicit;
}

function serializeNode(node: FormulaNode, isLast: boolean): string {
  switch (node.type) {
    case 'symbol':
      // 5-I12：字面键入保留源拼写（`|` 不写成 `\vert`；与命令 `\|` 区分）。
      if (isPostfixPrime(node)) return '\\prime';
      if (node.literal !== undefined) {
        return node.literal;
      }
      // 命令式符号保留原始拼写（\to 与 \rightarrow 同字形不同命令）。
      if (node.command === 'char') return '\\char' + node.value.codePointAt(0);
      if (node.command === 'textbackslash') return '\\textbackslash{}';
      return node.command ? '\\' + node.command : node.value;
    case 'mathAnnotation': {
      const command = '\\' + node.command;
      if (node.command === 'angln') return command;
      return command + (node.command === 'angl' ? '{' + serializeTextRow(node.body) + '}' : braced(node.body));
    }
    case 'rule': {
      const raise = node.raise ? '[' + node.raise.decimal + node.raise.unit + ']' : '';
      return '\\rule' + raise + lengthArgument(node.width) + lengthArgument(node.height);
    }
    case 'box': {
      const command = '\\' + node.command;
      if (node.command === 'mathstrut') return command;
      const option = node.command === 'smash' && node.option !== undefined ? '[' + node.option + ']' : '';
      const body = node.bodyMode === 'text' ? serializeTextRow(node.body) : serializeRow(node.body);
      const distance = node.command === 'raisebox' ? lengthArgument(node.distance) : '';
      return command + option + distance + '{' + body + '}';
    }
    case 'breakControl':
      return '\\' + node.command;
    case 'cd':
      return serializeCd(node, serializeRow);
    case 'inlineMath':
      return '\\(' + serializeRow(node.body) + '\\)';
    case 'verbatim':
      return '\\verb' + (node.starred ? '*' : '') + node.delimiter + node.value + node.delimiter;
    case 'function':
      // 表内函数保留命令拼写（\sin）；表外名称（如 \operatorname{foo} 导入的
      // 原子）按 \operatorname{name} 输出——序列化按表成员身份判定，不记录
      // 导入拼写（\operatorname{sin} 保存为 \sin，语义等价）。
      return getFunctionAtom(node.name) ? '\\' + node.name : '\\operatorname{' + node.name + '}';
    case 'declaration':
      return '\\' + node.command;
    case 'mathClass':
      return '\\' + node.command + braced(node.body);
    case 'mod':
      return '\\' + (node.command ?? 'mod') + braced(node.body);
    case 'operator':
    case 'customOperator': {
      let out = '\\' + node.command;
      if (node.type === 'customOperator') {
        out += braced(node.body);
      }
      if (node.limits) {
        out += '\\' + node.limits;
      }
      if (node.sub) {
        out += '_{' + serializeRow(node.sub) + '}';
      }
      if (node.sup) {
        out += isLiteralPrime(node.sup.children[0]) ? serializeSuperscript(node.sup) : '^' + braced(node.sup);
      }
      return out;
    }
    case 'matrix': {
      const rows: string[] = [];
      for (let start = 0; start < node.cells.length; start += node.columns) {
        rows.push(node.cells.slice(start, start + node.columns).map(serializeRow).join('&'));
      }
      // * 变体取参 [l|c|r] 与 array 列规格 {spec} 互斥且仅各自环境存在（保拼写）。
      const arg = node.align !== undefined ? '[' + node.align + ']' : node.colSpec !== undefined ? '{' + node.colSpec + '}' : '';
      // 令牌序列：行前横线、行内容、行分隔符，末行下边界横线收尾。
      const tokens: string[] = [];
      for (let index = 0; index < rows.length; index += 1) {
        for (const mark of node.hlines?.[index] ?? []) tokens.push('\\' + mark);
        tokens.push(rows[index]);
        if (index < rows.length - 1) {
          tokens.push(node.rowSeparators?.[index] === 'cr' ? '\\cr' : '\\\\');
        }
      }
      for (const mark of node.hlines?.[rows.length] ?? []) tokens.push('\\' + mark);
      // \hline/\hdashline/\cr 均为控制字（\ + 字母），后继字母会粘连进命令，须按
      // 与 serializeRow 相同的前缀空格规则补分隔（\hline a → \hlinea 语义被破坏）。
      let body = '';
      for (const token of tokens) {
        if (body !== '' && endsWithControlWord(body) && startsWithAsciiLetter(token)) {
          body += ' ';
        }
        body += token;
      }
      return '\\begin{' + node.env + '}' + arg + body + '\\end{' + node.env + '}';
    }
    case 'multiline': {
      // 行序列：行内 `&` 连接对齐单元格、行间按 rowSeparators 回写（\cr 保拼写，缺省 \\）。
      // alignedat 取参 {n} 回写数值。\cr 为控制字（\ + 字母），后继字母会粘连成未知命令，
      // 须与矩阵相同的前缀空格规则补分隔（\cr b → \crb 语义被破坏）。
      const arg = node.pairs !== undefined ? '{' + (node.pairsSource ?? node.pairs) + '}' : '';
      const tokens: string[] = [];
      for (let index = 0; index < node.rows.length; index += 1) {
        const line = node.rows[index].map(serializeRow).join('&');
        const followsBareBreak = index > 0 && isNumberingEnv(node.env)
          && node.rowSeparators?.[index - 1] !== 'cr' && node.rowGaps?.[index - 1] == null;
        // 没有显式行距时，用空组区分正文方括号与行距参数。
        tokens.push(followsBareBreak && line.startsWith('[') ? '{}' + line : line);
        if (index < node.rows.length - 1) {
          const gap = node.rowGaps?.[index];
          tokens.push(node.rowSeparators?.[index] === 'cr'
            ? '\\cr' : '\\\\' + (gap != null ? '[' + gap + ']' : ''));
        }
      }
      if (node.trailingBreak) {
        const gap = node.trailingBreak.gap;
        tokens.push('\\\\' + (gap !== undefined ? '[' + gap + ']' : ''));
      }
      let body = '';
      for (const token of tokens) {
        if (body !== '' && endsWithControlWord(body) && startsWithAsciiLetter(token)) {
          body += ' ';
        }
        body += token;
      }
      return '\\begin{' + node.env + '}' + arg + body + '\\end{' + node.env + '}';
    }
    case 'substack':
      // 单列行序列按 `\\` 连接（`\\` 非字母控制字，无粘连）；
      return '\\substack{' + node.rows.map(serializeRow).join('\\\\') + '}';
    case 'cr':
      return node.command === 'newline' ? '\\newline' : '\\\\';
    case 'formulaTag': {
      const content = node.content.children.map((item) => {
        if (item.type !== 'symbol') return serializeNode(item, true);
        const { value } = item;
        if (value === '\\') return '\\textbackslash{}';
        return '{}%#$&_'.includes(value) ? '\\' + value : value;
      }).join('');
      return '\\tag' + (node.starred ? '*' : '') + '{' + content + '}';
    }
    case 'numberSuppression':
      return '\\' + node.command;
    case 'spacing':
      return node.shorthand ?? '\\' + node.command + (node.length ? lengthArgument(node.length) : '');
    case 'frac':
      return serializeFraction(node);
    case 'radical':
      return '\\sqrt' + (node.index ? '[' + serializeRow(node.index) + ']' : '') + braced(node.body);
    case 'scripts': {
      const [item] = node.base.children;
      const noteRole = item?.type === 'overunder' ? bracketNoteRole(item.command) : undefined;
      const literalPrime = isLiteralPrime(node.sup?.children[0]);
      const bareBase = node.base.children.length === 1 && item?.type !== 'scripts'
        && (literalPrime ? canAttachLiteralPrime(item) : canAttachScript(item)) && !(noteRole && node[noteRole]);
      const base = literalPrime && !node.sub && node.base.children.length === 0
        ? ''
        : bareBase ? serializeRow(node.base) : braced(node.base);
      const sub = node.sub ? '_' + braced(node.sub) : '';
      return base + sub + (node.sup ? serializeSuperscript(node.sup) : '');
    }
    case 'delimiters': {
      // 拼写保真（5-I11）：open/close 存源拼写——字面 `(`/`)` 或 `\langle`/`\{`。
      const open = (node.stretchy ? '\\left' : '') + node.open;
      const body = serializeRow(node.body);
      // 开符号为控制字（\left\langle）时，后继字母须补分隔空格避免粘连。
      const between = endsWithControlWord(open) && startsWithAsciiLetter(body) ? ' ' : '';
      const close = (node.stretchy ? '\\right' : '') + node.close;
      return open + between + body + close;
    }
    case 'delimiterSize': {
      // 尺寸命令 + 定界符实参：\bigl( / \bigl\langle / \bigl\{（均为数字符或无字母后备）。
      return '\\' + node.command + node.delimiter;
    }
    case 'middle':
      // T5-B1：中缀定界符保留原拼写（与 open/close 同口径；`\middle.` 不折叠）。
      return '\\middle' + node.delimiter;
    case 'group':
      return braced(node.body);
    case 'accent':
      // 重音命令 self-delimiting：\hat{x} 输出 \hat{x}（字面保留，不折叠为字形）。
      return '\\' + node.command + (getTextAccent(node.command)
        ? '{' + serializeTextRow(node.base) + '}'
        : braced(node.base));
    case 'text': {
      // 文本命令 self-delimiting，以 } 收尾 → 不触发 d1 分隔空格（\text{a}b 无粘连同错误）。
      // 内容按空格语义折叠后输出，保证保存往返稳定（连续空格折一个、首尾去除）。
      const content = serializeTextRow(node.content);
      return '\\' + node.command + '{' + content + '}';
    }
    case 'stretchyArrow': {
      const below = node.below ? '[' + serializeRow(node.below) + ']' : '';
      return '\\' + node.command + below + braced(node.above);
    }
    case 'overunder': {
      const entry = getOverUnder(node.command);
      if (!entry) {
        throw new Error('unknown over/under command: ' + node.command);
      }
      if (entry.decoration === 'underbar') {
        return '\\underbar{' + serializeTextRow(node.base) + '}';
      }
      if (entry.kind === 'line') {
        return '\\' + node.command + braced(node.base);
      }
      if (entry.kind === 'brace') {
        // 花括号注记槽按方向 ^/_ 后缀（缺省时合法，不输出）。
        const note = node.note ? (entry.above ? '^' : '_') + braced(node.note) : '';
        return '\\' + node.command + braced(node.base) + note;
      }
      // stack：注记槽前置且必填（\overset{note}{base}）。
      return '\\' + node.command + (node.note ? braced(node.note) : '{}') + braced(node.base);
    }
    case 'color': {
      // 裁定 2（保拼写）＋裁定 3（规范形）：\textcolor 显式体恒 braced。
      // \color 隐式体在行尾（isLast）裸出 `\color{c} body`，否则花括号包裹
      // `{\color{c} body}`，阻止再解析把后继项吞进隐式体。
      if (node.command === 'textcolor') {
        return '\\textcolor{' + node.color + '}' + (node.textBody ? '{' + serializeTextRow(node.body) + '}' : braced(node.body));
      }
      // `\color{red}x` 紧邻（} 自定界，无需分隔空格，QA 往返口径：\color{red}x）。
      const body = serializeRow(node.body);
      const core = '\\color{' + node.color + '}' + body;
      return isLast ? core : '{' + core + '}';
    }
    case 'colorBox': {
      // 体 = 文本模式（空格折叠后输出，保证往返稳定）；fcolorbox 边框色前置。
      const body = serializeTextRow(node.body);
      if (node.border !== undefined) {
        return '\\fcolorbox{' + node.border + '}{' + node.background + '}{' + body + '}';
      }
      return '\\colorbox{' + node.background + '}{' + body + '}';
    }
    case 'font': {
      if (node.form === 'switch') {
        // 开关形（\rm 系）：隐式体吸到组界/EOF，恒为所在行末元素（isLast）。
        // 裸出 `\rm body`（body 以字母开头补空格防粘连为 \rmx）；非行末兜底
        // 花括号包裹（\color 同构，防御性——正常解析下开关形恒为行末）。
        const body = serializeRow(node.body);
        const sep = body !== '' && startsWithAsciiLetter(body) ? ' ' : '';
        const core = '\\' + node.command + sep + body;
        return isLast ? core : '{' + core + '}';
      }
      // 参数形 + binrel 形：显式体恒 braced（组节点序列化为花括号，\mathrm{{x}} 保持原结构——A3 更正）。
      return '\\' + node.command + braced(node.body);
    }
    case 'pmb':
      return '\\pmb' + braced(node.body);
    default: {
      // 编译期穷举保护：新增节点类型而未加序列化分支时立即报编译错误，
      // 而不是把节点静默序列化成空串（pro0813 §10 建议）。
      const unhandled: never = node;
      throw new Error('unhandled node type in serialize: ' + String((unhandled as FormulaNode).type));
    }
  }
}
