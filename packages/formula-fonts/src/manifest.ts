import type {
  FontAsset,
  FontInkEm,
  FontRequest,
  FontRole,
  FontRun,
  FormulaFontPack,
} from '@formulaxjs/formula-editor/layout';

export interface CreateFontPackOptions {
  readonly resolveUrl: (fileName: string, faceId: string) => string;
  readonly namespace?: string;
}

export interface CompiledFontFace {
  readonly id: string;
  readonly fileName: string;
  readonly sha256: string;
  readonly license: string;
  readonly family: string;
  readonly style: 'normal' | 'italic';
  readonly weight: number;
  readonly ascent: number;
  readonly descent: number;
  readonly glyphs: Readonly<Record<string, { advance: number; ink: FontInkEm | null }>>;
}

export interface CompiledFontRoute {
  readonly faces: readonly string[];
  readonly role: FontRole;
  readonly mathFamily?: FontRequest['mathFamily'];
  readonly textFamily?: FontRequest['textFamily'];
  readonly displayMode?: boolean;
  readonly sizeLevel?: FontRequest['sizeLevel'];
  readonly aliases?: Readonly<Record<string, string>>;
}

export interface CompiledFontManifest {
  readonly schema: 1;
  readonly version: string;
  readonly faces: readonly CompiledFontFace[];
  readonly routes: readonly CompiledFontRoute[];
}

export interface FontCandidate {
  readonly faces: readonly string[];
  readonly text: string;
  readonly allowPrivateUse?: boolean;
  readonly style?: FontRequest['fontStyle'];
}

const roles = new Set([
  'math-symbol', 'function', 'operator', 'delimiter', 'accent', 'text-accent',
  'label', 'text', 'verbatim',
]);
const mathFamilies = new Set([
  'mathrm', 'mathit', 'mathbf', 'mathnormal', 'mathbb', 'mathcal', 'mathfrak',
  'mathscr', 'mathsf', 'mathtt', 'boldsymbol',
]);
const textFamilies = new Set(['serif', 'sans', 'mono']);
const idPattern = /^[A-Za-z][A-Za-z0-9_-]*$/u;

function assertManifest(condition: unknown, detail: string): asserts condition {
  if (!condition) throw new TypeError('Invalid FormulaX font manifest: ' + detail);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isUnicodeScalar(point: number): boolean {
  return Number.isInteger(point) && point >= 0 && point <= 0x10FFFF &&
    (point < 0xD800 || point > 0xDFFF);
}

function isPrivateUse(point: number): boolean {
  return (point >= 0xE000 && point <= 0xF8FF) ||
    (point >= 0xF0000 && point <= 0xFFFFD) ||
    (point >= 0x100000 && point <= 0x10FFFD);
}

function isScalarText(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 &&
    [...value].every(character => isUnicodeScalar(character.codePointAt(0)!));
}

function validateFace(face: CompiledFontFace): void {
  assertManifest(isPlainRecord(face) && typeof face.id === 'string' && idPattern.test(face.id), 'face id');
  assertManifest(typeof face.fileName === 'string' &&
    /^[A-Za-z0-9][\w.-]*\.(woff2|otf|ttf)$/iu.test(face.fileName), face.id + ' fileName');
  assertManifest(typeof face.sha256 === 'string' && /^[a-f0-9]{64}$/iu.test(face.sha256), face.id + ' sha256');
  assertManifest(typeof face.license === 'string' && face.license.trim(), face.id + ' license');
  assertManifest(typeof face.family === 'string' && face.family.trim() === face.family &&
    face.family.length > 0 && [...face.family].every(character => {
      const code = character.charCodeAt(0);
      return code >= 32 && code !== 127;
    }), face.id + ' family');
  assertManifest(face.style === 'normal' || face.style === 'italic', face.id + ' style');
  assertManifest(Number.isInteger(face.weight) && face.weight >= 1 && face.weight <= 1000, face.id + ' weight');
  assertManifest(Number.isFinite(face.ascent) && face.ascent >= 0 &&
    Number.isFinite(face.descent) && face.descent >= 0 && face.ascent + face.descent > 0,
  face.id + ' vertical metrics');
  assertManifest(isPlainRecord(face.glyphs) && Object.keys(face.glyphs).length, face.id + ' cmap');
  for (const [key, glyph] of Object.entries(face.glyphs)) {
    assertManifest(isPlainRecord(glyph), face.id + ' glyph ' + key);
    const { advance, ink } = glyph;
    assertManifest(/^(0|[1-9]\d*)$/u.test(key) && isUnicodeScalar(Number(key)), face.id + ' code point ' + key);
    assertManifest(Number.isFinite(advance) && advance >= 0, face.id + ' advance ' + key);
    assertManifest(ink === null || (isPlainRecord(ink) &&
      [ink.left, ink.right, ink.top, ink.bottom].every(Number.isFinite) &&
      ink.left <= ink.right && ink.top <= ink.bottom), face.id + ' ink ' + key);
  }
}

function validateRoutes(routes: readonly CompiledFontRoute[], faces: ReadonlyMap<string, CompiledFontFace>): void {
  for (const route of routes) {
    assertManifest(isPlainRecord(route) && roles.has(route.role), 'route role');
    assertManifest(Array.isArray(route.faces) && route.faces.length &&
      new Set(route.faces).size === route.faces.length && route.faces.every(id => faces.has(id)), 'route faces');
    assertManifest(route.mathFamily === undefined || mathFamilies.has(route.mathFamily), 'route mathFamily');
    assertManifest(route.textFamily === undefined || textFamilies.has(route.textFamily), 'route textFamily');
    assertManifest(route.displayMode === undefined || typeof route.displayMode === 'boolean', 'route displayMode');
    assertManifest(route.sizeLevel === undefined || [1, 2, 3, 4].includes(route.sizeLevel), 'route sizeLevel');
    if (route.aliases === undefined) continue;
    assertManifest(isPlainRecord(route.aliases), 'route aliases');
    for (const [source, target] of Object.entries(route.aliases)) {
      assertManifest(isScalarText(source) && isScalarText(target), 'route alias ' + source);
      assertManifest(route.faces.some(id => coveredGlyphs(faces.get(id)!, target, true) !== undefined),
        'route alias target ' + target);
    }
  }
}

function coveredGlyphs(face: CompiledFontFace, text: string, allowPrivateUse: boolean) {
  if (text.length > 1 && /[\p{Mark}\u200D]/u.test(text)) return undefined;
  const glyphs = [];
  for (const character of text) {
    const point = character.codePointAt(0)!;
    if (!allowPrivateUse && isPrivateUse(point)) return undefined;
    const glyph = face.glyphs[String(point)];
    if (!glyph || (!glyph.ink && !/\s/u.test(character))) return undefined;
    glyphs.push(glyph);
  }
  return glyphs.length ? glyphs : undefined;
}

function measure(face: CompiledFontFace, glyphs: NonNullable<ReturnType<typeof coveredGlyphs>>): FontRun['metrics'] {
  let advance = 0;
  let ink: FontInkEm | null = null;
  for (const glyph of glyphs) {
    if (glyph.ink) {
      const { left, right, top, bottom } = glyph.ink;
      ink = ink
        ? { left: Math.min(ink.left, left + advance), right: Math.max(ink.right, right + advance),
            top: Math.min(ink.top, top), bottom: Math.max(ink.bottom, bottom) }
        : { left: left + advance, right: right + advance, top, bottom };
    }
    advance += glyph.advance;
  }
  return { advance, ascent: face.ascent, descent: face.descent, ink };
}

function* candidatesFromRoutes(routes: readonly CompiledFontRoute[], request: FontRequest): Iterable<FontCandidate> {
  for (const route of routes) {
    if (route.role !== request.role ||
        (route.mathFamily !== undefined && route.mathFamily !== request.mathFamily) ||
        (route.textFamily !== undefined && route.textFamily !== request.textFamily) ||
        (route.displayMode !== undefined && route.displayMode !== request.displayMode) ||
        (route.sizeLevel !== undefined && route.sizeLevel !== request.sizeLevel)) continue;
    const alias = route.aliases && Object.hasOwn(route.aliases, request.text) ? route.aliases[request.text] : undefined;
    yield { faces: route.faces, text: alias ?? request.legacyText, allowPrivateUse: alias !== undefined };
  }
}

export function createConfiguredFontPack(
  manifest: CompiledFontManifest,
  options: CreateFontPackOptions,
  chooseCandidates: (request: FontRequest) => Iterable<FontCandidate> =
    request => candidatesFromRoutes(manifest.routes, request),
): FormulaFontPack {
  assertManifest(isPlainRecord(manifest) && manifest.schema === 1 &&
    typeof manifest.version === 'string' && manifest.version.trim() &&
    Array.isArray(manifest.faces) && manifest.faces.length && Array.isArray(manifest.routes), 'schema or version');
  if (typeof options?.resolveUrl !== 'function') throw new TypeError('FormulaX fonts require resolveUrl');
  const namespace = options.namespace ?? 'fx-font-' + manifest.version.replace(/[^A-Za-z0-9_-]/gu, '-');
  if (!idPattern.test(namespace)) throw new TypeError('Invalid FormulaX font namespace');
  const definitions = new Map<string, CompiledFontFace>();
  const descriptors = new Set<string>();
  const faces: Record<string, FontAsset> = Object.create(null);
  for (const face of manifest.faces) {
    validateFace(face);
    assertManifest(!definitions.has(face.id), 'duplicate face ' + face.id);
    const rawFamily = namespace + '-' + face.family;
    const family = idPattern.test(rawFamily) ? rawFamily : JSON.stringify(rawFamily);
    const descriptor = JSON.stringify([rawFamily.toLowerCase(), face.style, face.weight]);
    assertManifest(!descriptors.has(descriptor), 'duplicate descriptor ' + face.id);
    const url = options.resolveUrl(face.fileName, face.id);
    if (typeof url !== 'string' || !url.trim()) throw new TypeError('Missing URL for font ' + face.id);
    definitions.set(face.id, face);
    descriptors.add(descriptor);
    faces[face.id] = Object.freeze({ url, family, style: face.style, weight: face.weight });
  }
  validateRoutes(manifest.routes, definitions);
  const provider = Object.freeze({
    resolve(request: FontRequest): FontRun | undefined {
      for (const candidate of chooseCandidates(request)) {
        if (!candidate.text) continue;
        for (const id of candidate.faces) {
          const face = definitions.get(id);
          if (!face || face.style !== (candidate.style ?? request.fontStyle) || face.weight !== request.fontWeight) continue;
          const glyphs = coveredGlyphs(face, candidate.text, candidate.allowPrivateUse ?? false);
          if (glyphs) return {
            faceId: id,
            text: candidate.text,
            fontFamily: faces[id].family,
            fontStyle: face.style,
            fontWeight: face.weight,
            metrics: measure(face, glyphs),
          };
        }
      }
      return undefined;
    },
  });
  return Object.freeze({ faces: Object.freeze(faces), provider });
}
