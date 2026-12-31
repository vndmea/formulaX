import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { decodeHtml, decodeRefHtml, encodeHtml, htmlViewMatchers } from '../src/host/html';
import { createHostCodec } from '../src/host/codec';
import { createId, normalizeIds, planPaste, type GenerateId } from '../src/host/ids';

afterEach(() => vi.restoreAllMocks());

function reader(attributes: Record<string, string>) {
  return { get: (name: string) => attributes[name] };
}

describe('shared host HTML', () => {
  it('serializes the authority and plain-language fallback from the same LaTeX', () => {
    const latex = '\\text{"汉字 & < >"}';
    for (const display of ['inline', 'block'] as const) {
      const formula = { latex, display, id: 'eq-2', numbered: false };
      const html = encodeHtml(formula);
      expect(html.tag).toBe(display === 'inline' ? 'span' : 'div');
      expect(html.text).toBe(latex);
      expect(decodeHtml(html.tag, reader(html.attributes))).toEqual(formula);
    }
    expect(encodeHtml({ latex: '', display: 'inline' })).toMatchObject({
      attributes: { 'data-latex': '' },
      text: '\\square',
    });
  });

  it('reads legacy tagged data and rejects missing source, conflicting modes, or malformed metadata', () => {
    const legacy = htmlViewMatchers('inline')[1].attributes;
    const attrs = Object.fromEntries(Object.entries(legacy).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
    const latex = '\\notACommand{3}';
    expect(decodeHtml('span', reader({ ...attrs, 'data-latex': latex }))).toEqual({ latex, display: 'inline' });
    expect(decodeHtml('span', reader(attrs))).toBeNull();
    expect(decodeHtml('div', reader({ ...attrs, 'data-latex': latex }))).toBeNull();
    expect(decodeHtml('span', reader({ ...attrs, 'data-latex': latex, 'data-fx-display': 'block' }))).toBeNull();
    const canonical = encodeHtml({ latex, display: 'block' });
    expect(decodeHtml('div', reader({ ...canonical.attributes, 'data-fx-id': '_bad', 'data-fx-numbered': 'yes' })))
      .toEqual({ latex, display: 'block' });
  });

  it('decodes valid references and uses a static label fallback', () => {
    expect(decodeRefHtml('span', reader({ 'data-fx-type': 'ref', 'data-fx-target': 'formula-1' }), ''))
      .toEqual({ target: 'formula-1', label: '[??]' });
    expect(decodeRefHtml('span', reader({ 'data-fx-type': 'formula', 'data-fx-target': 'formula-1' }), 'x'))
      .toBeNull();
  });
});

describe('shared formula IDs', () => {
  it('reserves formula IDs and missing targets and retains the first legal ID on import', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const ids = normalizeIds([
      { display: 'inline' }, { display: 'block', id: 'shared' },
      { display: 'inline', id: 'shared' }, { display: 'inline', id: 'fx-2' },
    ], ['fx_0000', 'fx-0']);
    expect(ids).toEqual(['fx_0001', 'shared', 'fx_0002', 'fx-2']);
  });

  it('remaps only unique targets and gives all copies fresh IDs', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const formulas = ['shared', 'shared', 'unique', undefined].map((id) => ({ id, display: 'block' as const }));
    const refs = ['shared', 'unique', 'fx-0', undefined];
    const pasted = planPaste(formulas, refs, { reservedIds: ['fx_0000', 'shared'] });
    expect(pasted.formulaIds).toEqual(['fx_0001', 'fx_0002', 'fx_0003', 'fx_0004']);
    expect(pasted.referenceTargets).toEqual(['shared', 'fx_0003', 'fx-0', undefined]);
    expect(planPaste(formulas, refs, { reservedIds: pasted.formulaIds }).formulaIds[0]).toBe('fx_0000');
  });

  it('resamples a collision and advances to a fifth digit only when four digits are full', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    random.mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValueOnce(0)
      .mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValueOnce(1 / 30);
    expect(createId({ display: 'inline', existingIds: new Set(['fx_0000']) })).toBe('fx_0001');
    expect(random).toHaveBeenCalledTimes(8);
    const occupied = new Set<string>();
    vi.spyOn(occupied, 'has').mockImplementation((id) => /^fx_[0-9a-z]{4}$/u.test(id) || id === 'fx_00000');
    expect(createId({ display: 'block', existingIds: occupied })).toBe('fx_00001');
  }, 15000);

  it('passes display and a detached snapshot into each custom call', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const original = new Set(['existing']);
    const generateId = vi.fn(({ display, existingIds }) => {
      expect(existingIds.has('existing')).toBe(true);
      (existingIds as Set<string>).clear();
      return display === 'block' ? 'chapter' : 'existing';
    });
    const plan = planPaste([{ display: 'block' }, { display: 'inline' }], [], { reservedIds: original, generateId });
    expect(plan.formulaIds).toEqual(['chapter', 'fx_0000']);
    expect(generateId).toHaveBeenCalledTimes(2);
    expect(original).toEqual(new Set(['existing']));
  });

  it('falls back for malformed, asynchronous, or throwing ID callbacks', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const context = { display: 'block', existingIds: new Set<string>() } as const;
    const callbacks: GenerateId[] = [
      () => 'not allowed', () => 'x'.repeat(129), () => { throw new Error('application'); },
      (() => Promise.reject(new Error('async ignored'))) as unknown as GenerateId,
    ];
    for (const callback of callbacks) expect(createId(context, callback)).toBe('fx_0000');
    await Promise.resolve();
  });
});

describe('shared host codec', () => {
  const scope = { chapter: ['intro', 'appendix'] };
  const record = { latex: String.raw`\text{< & "}`, display: 'block', numbered: false, id: 'fx-0' } as const;

  it('falls back without unhandled rejections when hooks return promises from another realm', async () => {
    const reject = () => runInNewContext('Promise.reject(new Error("async ignored"))') as never;
    const codec = createHostCodec({ writeAttributes: reject, serialize: reject });
    const then = vi.fn();
    expect(createId({ display: 'block', existingIds: new Set() }, reject)).toMatch(/^fx_[0-9a-z]{4}$/u);
    expect(codec.encodeHtml(record)).toEqual(encodeHtml(record));
    expect(codec.serialize(record)).toEqual({ version: 1, format: 'formulax', formula: record });
    expect(createHostCodec({ writeAttributes: () => ({ then }) as never }).encodeHtml(record)).toEqual(encodeHtml(record));
    expect(then).not.toHaveBeenCalled();
    await new Promise<void>((resolve) => setImmediate(resolve));
  });

  it('keeps the standard authority and exposes only declared metadata', () => {
    const codec = createHostCodec({ metadata: scope,
      writeAttributes: () => ({ chapter: 'appendix' }),
      readAttributes: (wire) => ({ chapter: wire.chapter === 'appendix' ? 'intro' : 'appendix' }),
    });
    const encoded = codec.encodeHtml(record);
    expect(encoded.tag).toBe('div');
    expect(encoded.text).toBe(record.latex);
    expect(encoded.attributes).toEqual({ ...encodeHtml(record).attributes, 'data-fx-ext-chapter': 'appendix' });
    expect(codec.decodeHtml('div', reader(encoded.attributes))).toEqual({ ...record, meta: { chapter: 'intro' } });
    expect(codec.decodeHtml('div', reader({ 'data-fx-ext-chapter': 'intro' }))).toBeNull();
    expect(createHostCodec().decodeHtml('div', reader(encoded.attributes))).toEqual(record);
  });

  it('round-trips a custom structured envelope without taking core data from a hook', () => {
    const codec = createHostCodec({ metadata: scope, formats: ['book'],
      serialize: (entry) => ({ format: 'book', meta: entry.meta }),
      deserialize: (entry) => entry.meta,
    });
    const encoded = codec.serialize({ ...record, meta: { chapter: 'intro' } });
    expect(encoded).toEqual({ version: 1, format: 'book', formula: record, meta: { chapter: 'intro' } });
    expect(codec.deserialize(JSON.parse(JSON.stringify(encoded)))).toEqual({ ...record, meta: { chapter: 'intro' } });
    expect(codec.deserialize({ ...encoded, version: 2 })).toBeNull();
    expect(codec.deserialize({ ...encoded, format: 'unknown' })).toBeNull();
    expect(codec.deserialize({ ...encoded, formula: { ...record, id: null } })).toBeNull();
  });

  it('rejects rendered content, protected attributes, prototype keys and throwing hooks', () => {
    const link = vi.fn(() => 'intro');
    const codec = createHostCodec({
      metadata: scope,
      writeAttributes: () => ({ chapter: 'intro', 'data-latex': 'changed', style: 'hidden', svg: '<svg />' }),
      readAttributes: () => Object.create({ constructor: 'bad', chapter: 'intro' }),
      serialize: () => { throw new Error('application'); },
      deserialize: () => { throw new Error('application'); },
    });
    expect(codec.encodeHtml(record)).toEqual(encodeHtml(record));
    const standard = encodeHtml(record);
    expect(codec.decodeHtml(standard.tag, reader(standard.attributes))).toEqual(record);
    const envelope = codec.serialize({ ...record, meta: { chapter: 'appendix' } });
    expect(envelope).toEqual({ version: 1, format: 'formulax', formula: record });
    expect(codec.deserialize({ ...envelope, meta: Object.defineProperty({}, 'chapter', { get: link, enumerable: true }) }))
      .toEqual(record);
    expect(link).not.toHaveBeenCalled();
    expect(codec.deserialize({ ...envelope, formula: new Proxy({}, { getPrototypeOf() { throw new Error('no'); } }) })).toBeNull();
  });

  it('does not rerun hooks on nested encode and keeps each config independent', () => {
    const other = createHostCodec({ metadata: { chapter: ['other'] } });
    const writeAttributes = vi.fn(() => {
      expect(codec.encodeHtml(record)).toEqual(encodeHtml(record));
      return { chapter: 'intro' };
    });
    const codec = createHostCodec({ metadata: scope, writeAttributes });
    expect(codec.encodeHtml(record).attributes['data-fx-ext-chapter']).toBe('intro');
    expect(writeAttributes).toHaveBeenCalledTimes(1);
    expect(other.encodeHtml({ ...record, meta: { chapter: 'intro' } })).toEqual(encodeHtml(record));
  });
});
