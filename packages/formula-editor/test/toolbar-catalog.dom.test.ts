// @vitest-environment jsdom
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createFormulaEditor } from '../src/browser';
import { BIG_OPERATORS, FUNCTION_ATOMS, SYMBOLS } from '../src/kernel/symbols';
import { renderFormula } from '../src/readonly';
import { createFormulaToolbar } from '../src/toolbar';
import { builtins, fullLayout, presetLayout, symbolTabs } from '../src/toolbar/catalog';
import type { ToolbarRendererContext } from '../src/toolbar/types';
import { canonicalLatex, catalogCaseGroups, catalogRows, catalogVariants, projectedIds } from './toolbar-catalog.cases';

const metrics = {
  measureText: (text: string, style: { fontSize: number }) => ({
    width: [...text].length * style.fontSize / 2,
    height: style.fontSize,
  }),
};

describe('T10 KaTeX catalog coverage', () => {
  it('accounts for every reference and baseline key and exposes every new insertion once', () => {
    expect(catalogRows).toHaveLength(1007);
    // Compare against the sorted key set from the independent T10 specification probe.
    const keySet = catalogRows.map(([key]) => key).sort().join('\n');
    expect(createHash('sha256').update(keySet).digest('hex'))
      .toBe('b44e6f1f059f198dd680a1f4cabc4a0d5b0f6a6c60992da67434b186bb633845');
    const ledger = new Map(catalogRows);
    for (const [key, variants] of catalogVariants) {
      expect(ledger.has(key), key).toBe(true);
      expect(variants.length).toBeGreaterThan(0);
    }
    for (const value of [...SYMBOLS, ...BIG_OPERATORS, ...FUNCTION_ATOMS]) {
      const key = 'command:' + ('name' in value ? value.name : value.command);
      expect(ledger.has(key), key).toBe(true);
    }
    for (const name of ['href', 'url', 'includegraphics', 'htmlClass', 'htmlStyle', 'htmlId', 'htmlData']) {
      expect(ledger.get('command:' + name)).toEqual(['excluded', 'Requires the disabled trust capability.']);
    }

    const ids = projectedIds(fullLayout('en'));
    const actions = new Set(ids);
    expect(actions.size).toBe(ids.length);
    const visibleSymbols = ids.filter((id) => id.startsWith('s.'));
    const tabSymbols = symbolTabs('en').flatMap(({ ids }) => ids);
    expect(tabSymbols.slice().sort()).toEqual(visibleSymbols.slice().sort());

    const symbols = builtins('en');
    expect(new Set(symbols.map(({ id }) => id)).size).toBe(symbols.length);
    const actionIds = new Set(symbols.map(({ id }) => id));
    const kindById = new Map(symbols.map(({ id, kind }) => [id, kind]));
    for (const section of fullLayout('en')) {
      if (section.id === 'frequent') continue;
      for (const id of projectedIds([section])) expect(kindById.get(id), id).toBe(section.id);
    }
    for (const { name } of FUNCTION_ATOMS) {
      expect(tabSymbols, name).toContain('s.' + name);
      expect(actions, name).not.toContain('t.' + name);
    }
    expect(tabSymbols).toContain('s.angln');
    expect(tabSymbols).not.toContain('s.textcircled');
    expect(actions).toContain('t.textcircled');
    expect(ids.filter((id) => id.startsWith('u.')).sort()).toEqual([
      'u.bold', 'u.italic', 'u.mathbb', 'u.mathcal', 'u.mono',
      'u.redo', 'u.roman', 'u.sans', 'u.undo',
    ]);
    for (const [key, row] of catalogRows) {
      const [mode, id] = row;
      if (mode === 'excluded' || (mode === 'compatibility' && id === null)) continue;
      expect(actionIds.has(id!), key + ' ' + id).toBe(true);
      expect(actions.has(id!), key + ' ' + id).toBe(mode !== 'compatibility');
    }

    const oldIds = new Set(projectedIds(presetLayout('full', 'en')));
    const newInsertions = ids.filter((id) => !id.startsWith('u.') && !oldIds.has(id));
    expect(catalogCaseGroups.flatMap(({ cases }) => cases.map(({ id }) => id)).sort()).toEqual(newInsertions.sort());
  });

  it('parses, renders and reopens all visual ledger samples', () => {
    const samples = catalogRows.flatMap(([key, row]) =>
      row[0] === 'compatibility' || row[0] === 'excluded' ? [] : [[key, row[2]]]);
    for (const [, variants] of catalogVariants) samples.push(...variants);
    for (const [key, source] of samples) {
      const saved = canonicalLatex(source);
      expect(canonicalLatex(saved), key).toBe(saved);
      const rendered = renderFormula(source, { document, metrics });
      expect(rendered.ok && rendered.element.querySelector('[data-fx-box]') !== null, key).toBe(true);
    }
  });

  it('executes each new template and symbol through the mounted toolbar and saves its expected formula', async () => {
    const el = document.body.appendChild(document.createElement('div'));
    let toolbar: ToolbarRendererContext | undefined;
    const editor = createFormulaEditor({
      el, metrics, plugins: [createFormulaToolbar({
        render: (context) => { toolbar = context; return () => undefined; },
      })],
    });
    try {
      for (const { cases } of catalogCaseGroups) {
        for (const { id, expected } of cases) {
          expect(editor.loadLatex(''), id).toEqual({ ok: true });
          expect(await toolbar?.invoke(id), id).toEqual({ status: 'applied' });
          expect(editor.save(), id).toEqual({ ok: true, latex: expected });
          expect(editor.loadLatex(expected), id).toEqual({ ok: true });
          expect(editor.save(), id).toEqual({ ok: true, latex: expected });
        }
      }
    } finally {
      editor.destroy();
      el.remove();
    }
  }, 30_000);
});
