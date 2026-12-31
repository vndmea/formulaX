import { MATHML_NS, OMML_NS } from '../contracts';
import { checkInput, decodeXml, MarkupError, MarkupTokens, MAX_DEPTH, XML_NS } from './tokens';

const HTML_NS = 'http://www.w3.org/1999/xhtml';
const XMLNS_NS = 'http://www.w3.org/2000/xmlns/';

export interface XmlAttribute {
  readonly namespace: string;
  readonly name: string;
  readonly value: string;
  readonly position: number;
}

export interface XmlElement {
  readonly namespace: string;
  readonly name: string;
  readonly attributes: readonly XmlAttribute[];
  readonly children: (XmlElement | string)[];
  readonly position: number;
}

interface Frame {
  readonly qualified: string;
  readonly bindings: ReadonlyMap<string, string>;
  readonly element?: XmlElement;
  readonly inactive?: boolean;
}

const htmlVoid = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param',
  'source', 'track', 'wbr']);
const htmlRaw = new Set(['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'plaintext', 'noembed', 'noframes']);
const htmlInactive = new Set(['template', 'svg', 'object', 'applet', 'noscript', 'select', 'head']);
const unsafeElements = new Set([...htmlRaw, ...htmlInactive, 'foreignobject', 'link', 'embed', 'audio', 'video',
  'image', 'img', 'a', 'include', 'form', 'input', 'base']);
const unsafeAttributes = new Set(['href', 'src', 'srcset', 'style', 'action', 'formaction', 'background',
  'data', 'poster', 'cite', 'base', 'altimg', 'definitionurl', 'cdgroup', 'encodingstyle', 'schemalocation',
  'nonamespaceschemalocation', 'profile', 'manifest', 'longdesc', 'ping']);

export function elements(node: XmlElement): XmlElement[] {
  return node.children.filter((child): child is XmlElement => typeof child !== 'string');
}

export function attr(node: XmlElement, name: string, namespace = ''): string | undefined {
  return node.attributes.find(attribute => attribute.name === name && attribute.namespace === namespace)?.value;
}

export function textOnly(node: XmlElement): string {
  if (node.children.some(child => typeof child !== 'string')) {
    throw new MarkupError('UNSUPPORTED_STRUCTURE', node.position);
  }
  return node.children.join('');
}

function components(name: string, position: number): readonly [string, string] {
  const colon = name.indexOf(':');
  if (colon < 0) return ['', name];
  const prefix = name.slice(0, colon);
  const local = name.slice(colon + 1);
  const first = local.codePointAt(0) ?? 0;
  const nonStart = first === 0x2d || first === 0x2e || first === 0xb7 ||
    first >= 0x30 && first <= 0x39 || first >= 0x300 && first <= 0x36f ||
    first >= 0x203f && first <= 0x2040;
  if (!prefix || !local || nonStart || local.includes(':')) {
    throw new MarkupError('INVALID_XML', position);
  }
  return [prefix, local];
}

function riskyValue(value: string): boolean {
  const withoutWhitespace = value.replace(/[\t\n\r ]/g, '').toLowerCase();
  return /^(?:javascript|vbscript|data|file):/.test(withoutWhitespace) || withoutWhitespace.startsWith('url(');
}

export function readFormula(source: string, strictDocument: boolean): XmlElement {
  checkInput(source);
  const tokens = new MarkupTokens(source);
  const stack: Frame[] = [];
  const base = new Map([['xml', XML_NS]]);
  let root: XmlElement | undefined;
  let formula: XmlElement | undefined;
  let strict = strictDocument;
  let html = false;
  let outsideText = false;
  let recognizedRoot = false;
  let doctypeAllowed = true;

  try {
    for (let token = tokens.read(strict); token; token = tokens.read(strict || !!stack.at(-1)?.element)) {
      const frame = stack.at(-1);
      const parent = frame?.element;
      switch (token.kind) {
        case 'declaration':
          if (!doctypeAllowed || html || parent) throw new MarkupError('INVALID_XML', token.position);
          strict = true;
          doctypeAllowed = false;
          break;
        case 'doctype':
          if (!doctypeAllowed || strict || stack.length) throw new MarkupError('UNSAFE_MARKUP', token.position);
          html = true;
          doctypeAllowed = false;
          break;
        case 'comment':
          break;
        case 'text': {
          if (parent) parent.children.push(decodeXml(token.value, token.position));
          else if (!/^[\t\r\n ]*$/.test(token.value)) {
            doctypeAllowed = false;
            if (strict || formula && !html) throw new MarkupError('INVALID_XML', token.position);
            outsideText = true;
          }
          break;
        }
        case 'close': {
          if (strict || parent) {
            if (frame?.qualified !== token.name) throw new MarkupError('INVALID_XML', token.position);
            stack.pop();
          } else {
            const name = token.name.toLowerCase();
            for (let index = stack.length - 1; index >= 0; index--) {
              if (stack[index].qualified.toLowerCase() === name) {
                stack.length = index;
                break;
              }
            }
          }
          break;
        }
        case 'open': {
          doctypeAllowed = false;
          const [prefix, local] = components(token.name, token.position);
          const outerInactive = frame?.inactive && !parent;
          const mathName = local === 'math' || (!strict && !prefix && local.toLowerCase() === 'math');
          const officeName = local === 'oMath' || local === 'oMathPara';
          const possibleFormula = !outerInactive && (mathName || officeName);
          recognizedRoot ||= possibleFormula;
          const inherited = frame?.bindings ?? base;
          let own: Map<string, string> | undefined;
          const names = new Set<string>();
          for (const attribute of token.attributes) {
            if (names.has(attribute.name)) throw new MarkupError('INVALID_XML', attribute.position);
            names.add(attribute.name);
            if (attribute.name !== 'xmlns' && !attribute.name.startsWith('xmlns:')) continue;
            const [, name] = components(attribute.name, attribute.position);
            const binding = attribute.name === 'xmlns' ? '' : name;
            const value = decodeXml(attribute.value, attribute.valuePosition, true);
            if (binding === 'xmlns' || binding === 'xml' && value !== XML_NS ||
                binding !== 'xml' && value === XML_NS || value === XMLNS_NS || binding && !value) {
              throw new MarkupError('INVALID_XML', attribute.position);
            }
            own ??= new Map(inherited);
            own.set(binding, value);
          }
          let bindings = own ?? inherited;
          let namespace = bindings.get(prefix) ?? '';
          if (possibleFormula && mathName && !strict && !parent && !prefix && !own?.has('') &&
            (namespace === '' || namespace === HTML_NS)) {
            bindings = own ?? new Map(inherited);
            (bindings as Map<string, string>).set('', MATHML_NS);
            namespace = MATHML_NS;
          }
          // The HTML parser adjusts uppercase MATH to math, but qualified XML names remain case-sensitive.
          const mathRoot = possibleFormula && mathName && namespace === MATHML_NS;
          const officeRoot = possibleFormula && officeName && namespace === OMML_NS;
          if (possibleFormula && !parent && !mathRoot && !officeRoot) {
            throw new MarkupError('INVALID_XML', token.position);
          }
          if (!parent && (mathRoot || officeRoot) && (strict && root || formula)) {
            throw new MarkupError('MULTIPLE_FORMULAS', token.position);
          }
          if (!parent && formula && !html) throw new MarkupError('INVALID_XML', token.position);
          const xml = !!(strict || parent || mathRoot || officeRoot);
          let element: XmlElement | undefined;
          if (xml) {
            if (prefix && !namespace || prefix === 'xmlns') throw new MarkupError('INVALID_XML', token.position);
            if (unsafeElements.has(local.toLowerCase())) throw new MarkupError('UNSAFE_MARKUP', token.position);
            const attributes: XmlAttribute[] = [];
            const expandedNames = new Set<string>();
            for (const attribute of token.attributes) {
              if (attribute.name === 'xmlns' || attribute.name.startsWith('xmlns:')) continue;
              const [attributePrefix, name] = components(attribute.name, attribute.position);
              const attributeNs = attributePrefix ? bindings.get(attributePrefix) : '';
              if (attributeNs === undefined) throw new MarkupError('INVALID_XML', attribute.position);
              const identity = attributeNs + '\0' + name;
              if (expandedNames.has(identity)) throw new MarkupError('INVALID_XML', attribute.position);
              expandedNames.add(identity);
              const value = decodeXml(attribute.value, attribute.valuePosition, true);
              const lower = name.toLowerCase();
              if (lower.startsWith('on') || unsafeAttributes.has(lower) || riskyValue(value)) {
                throw new MarkupError('UNSAFE_MARKUP', attribute.position);
              }
              attributes.push({ namespace: attributeNs, name, value, position: attribute.position });
            }
            element = { namespace, name: mathRoot ? 'math' : local, attributes, children: [], position: token.position };
            if (parent) parent.children.push(element);
            else {
              if (strict && root) throw new MarkupError('INVALID_XML', token.position);
              root ??= element;
              if (mathRoot || officeRoot) {
                if (outsideText && !html) throw new MarkupError('INVALID_XML', token.position);
                formula = element;
              }
            }
          } else {
            html = true;
          }

          const lower = local.toLowerCase();
          if (stack.length >= MAX_DEPTH) throw new MarkupError('LIMIT_EXCEEDED', token.position);
          if (!token.empty && (xml || !htmlVoid.has(lower))) {
            stack.push({
              qualified: token.name,
              bindings,
              element,
              inactive: outerInactive || (!xml && htmlInactive.has(lower)),
            });
            if (!xml && htmlRaw.has(lower)) tokens.skipHtmlRawText(lower);
          }
          break;
        }
      }
    }
  } catch (error) {
    if (error instanceof MarkupError && error.code === 'INVALID_XML' &&
      !strict && !recognizedRoot && !tokens.hasMathName && !formula) {
      throw new MarkupError('NO_FORMULA');
    }
    throw error;
  }

  if (strict && stack.length || stack.some(frame => frame.element)) throw new MarkupError('INVALID_XML', source.length);
  if (strictDocument && root && root !== formula || !formula) throw new MarkupError('NO_FORMULA');
  return formula;
}
