import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const latex = String.raw;
const svg = '#formula .formula-editor__svg';

function input(page: Page) {
  return page.getByRole('textbox', { name: 'Formula editor' });
}

function outputGlyph(page: Page, glyph: string) {
  return page.locator(svg).getByText(glyph, { exact: true });
}

function selection(page: Page) {
  return page.evaluate(() => window.formulaDemo.editor.getSelection());
}

function save(page: Page) {
  return page.evaluate(() => window.formulaDemo.editor.save());
}

async function load(page: Page, source: string) {
  expect(await page.evaluate((value) => {
    const editor = window.formulaDemo.editor;
    editor.focus();
    return editor.loadLatex(value);
  }, source)).toEqual({ ok: true });
}

function clipboard(page: Page, paste?: string) {
  return input(page).evaluate((element, value) => {
    const clipboardData = new DataTransfer();
    if (value !== undefined) clipboardData.setData('text/plain', value);
    element.dispatchEvent(new ClipboardEvent(value === undefined ? 'copy' : 'paste', {
      clipboardData, bubbles: true, cancelable: true,
    }));
    return clipboardData.getData('text/plain');
  }, paste);
}

async function clickGlyph(page: Page, glyph: string, fraction = 0.75) {
  const bounds = await outputGlyph(page, glyph).boundingBox();
  if (!bounds) throw new Error('Missing glyph ' + glyph);
  await page.mouse.click(bounds.x + bounds.width * fraction, bounds.y + bounds.height / 2);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(input(page)).toBeAttached();
});

test('T7-B21 moves through consecutive declarations, highlights one, and restores it through history', async ({ page }) => {
  const source = latex`a\large\small b`;
  await load(page, source);
  await clickGlyph(page, 'b');
  expect(await selection(page)).toMatchObject({ offset: 4 });
  await page.keyboard.press('ArrowLeft');
  expect(await selection(page)).toMatchObject({ offset: 3 });
  await page.keyboard.press('ArrowLeft');
  expect(await selection(page)).toMatchObject({ offset: 2 });
  await page.keyboard.press('Shift+ArrowLeft');
  expect(await selection(page)).toMatchObject({ offset: 1, anchor: { offset: 2 } });
  expect(await clipboard(page)).toBe(latex`\large`);
  const highlight = page.locator(svg + ' [data-fx-role=selection]');
  expect(Number(await highlight.getAttribute('width'))).toBeGreaterThan(0);
  expect(Number(await highlight.getAttribute('height'))).toBeGreaterThan(0);
  await page.keyboard.press('Backspace');
  expect(await save(page)).toEqual({ ok: true, latex: latex`a\small b` });
  await page.keyboard.press('ControlOrMeta+z');
  expect(await save(page)).toEqual({ ok: true, latex: source });
  expect(await selection(page)).toMatchObject({ offset: 1, anchor: { offset: 2 } });
  await page.keyboard.press('ControlOrMeta+Shift+z');
  expect(await save(page)).toEqual({ ok: true, latex: latex`a\small b` });
  await clipboard(page, latex`\large`);
  expect(await save(page)).toEqual({ ok: true, latex: source });
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await page.getByRole('button', { name: 'Reopen saved formula' }).click();
  expect(await save(page)).toEqual({ ok: true, latex: source });
});

test('T7-B21 inserts on each side of a declaration and copies a cross-declaration range', async ({ page }) => {
  await load(page, latex`a\Huge b`);
  await clickGlyph(page, 'b');
  await page.keyboard.press('ArrowLeft');
  expect(await selection(page)).toMatchObject({ offset: 2 });
  await page.keyboard.type('x');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  expect(await selection(page)).toMatchObject({ offset: 1 });
  await page.keyboard.type('y');
  expect(await save(page)).toEqual({ ok: true, latex: latex`ay\Huge xb` });
  const before = Number(await outputGlyph(page, 'y').getAttribute('font-size'));
  const after = Number(await outputGlyph(page, 'x').getAttribute('font-size'));
  expect(after / before).toBeCloseTo(2.488, 6);

  await clickGlyph(page, 'b');
  for (let index = 0; index < 3; index += 1) await page.keyboard.press('Shift+ArrowLeft');
  const fragment = await clipboard(page);
  expect(fragment).toBe(latex`\Huge xb`);
  await load(page, 'z');
  await clickGlyph(page, 'z');
  await clipboard(page, fragment);
  expect(await save(page)).toEqual({ ok: true, latex: latex`z\Huge xb` });
});

for (const command of ['textmd', 'textup']) test('T7-B21 enters ' + command + ' and copies or replaces text without losing the wrapper', async ({ page }) => {
  const prefix = '\\' + command;
  await load(page, 'a' + prefix + '{B}c');
  await clickGlyph(page, 'a');
  const outside = await selection(page);
  await page.keyboard.press('Tab');
  expect(await selection(page)).toMatchObject({ offset: 0 });
  expect((await selection(page))?.rowId).not.toBe(outside?.rowId);
  await page.keyboard.press('Shift+ArrowRight');
  expect(await clipboard(page)).toBe('B');
  await clipboard(page, latex`\small X`);
  expect(await save(page)).toEqual({ ok: true, latex: 'a' + prefix + '{' + latex`\small X` + '}c' });
  await page.keyboard.press('Tab');
  expect(await selection(page)).toMatchObject({ rowId: outside?.rowId, offset: 2 });
  await page.keyboard.press('ControlOrMeta+a');
  expect(await clipboard(page)).toBe('a' + prefix + '{' + latex`\small X` + '}c');
});

test('T7-B21 leaves text mode active in a nested group and rejects bad paste atomically', async ({ page }) => {
  await load(page, latex`\text{a{\large B}c}`);
  await clickGlyph(page, 'B');
  const inside = await selection(page);
  expect(inside).toMatchObject({ offset: 2 });
  await clipboard(page, ' #');
  expect(await save(page)).toEqual({ ok: true, latex: latex`\text{a{\large B\#}c}` });
  await page.keyboard.press('Shift+ArrowLeft');
  const range = await selection(page);
  await clipboard(page, latex`\textmd x`);
  expect(await selection(page)).toEqual(range);
  expect(await save(page)).toEqual({ ok: true, latex: latex`\text{a{\large B\#}c}` });
  await page.keyboard.press('ControlOrMeta+z');
  expect(await save(page)).toEqual({ ok: true, latex: latex`\text{a{\large B}c}` });
  await page.keyboard.type('()');
  expect(await save(page)).toEqual({ ok: true, latex: latex`\text{a{\large B()}c}` });
});

test('T7-B21 keeps an unbreakable run across declarations at narrow width', async ({ page }) => {
  await page.locator('#formula').evaluate((node) => { node.style.width = '65px'; });
  await load(page, latex`\large a\nobreakspace\normalsize\large b\\c`);
  const a = await outputGlyph(page, 'a').boundingBox();
  const b = await outputGlyph(page, 'b').boundingBox();
  const c = await outputGlyph(page, 'c').boundingBox();
  if (!a || !b || !c) throw new Error('Missing wrap glyphs');
  expect(a.y).toBeCloseTo(b.y);
  expect(c.y).toBeGreaterThan(b.y);
});

test('T7-B21 retains accessible empty scopes and targets required text slots', async ({ page }) => {
  await load(page, latex`\Large`);
  expect(await save(page)).toEqual({ ok: true, latex: latex`\Large` });
  await page.keyboard.type('a');
  expect(await save(page)).toEqual({ ok: true, latex: latex`\Large a` });
  await load(page, latex`{\large}`);
  expect(await save(page)).toEqual({ ok: true, latex: latex`{\large}` });
  await load(page, latex`\textup{}`);
  expect(await save(page)).toMatchObject({ ok: false, reason: 'incomplete' });
});

const samples = [
  ['displaystyle', latex`\displaystyle\sum_0^n`, true],
  ['footnotesize', latex`\footnotesize footnotesize`, true],
  ['huge', latex`\huge huge`, true],
  ['Huge', latex`\Huge Huge`, true],
  ['large', latex`\large large`, true],
  ['Large', latex`\Large Large`, true],
  ['LARGE', latex`\LARGE LARGE`, true],
  ['normalsize', latex`\normalsize normalsize`, true],
  ['scriptscriptstyle', latex`\scriptscriptstyle \frac{c}{d}`, true],
  ['scriptsize', latex`\scriptsize scriptsize`, true],
  ['scriptstyle', latex`\frac{a}{b} + {\scriptstyle \frac{c}{d}}`, true],
  ['sixptsize', latex`\sixptsize sixptsize`, true],
  ['small', latex`\small small`, true],
  ['textmd', latex`\textmd{AaBb123}`, true],
  ['textstyle', latex`\textstyle\sum_0^n`, true],
  ['textup', latex`\textup{AaBb123}`, true],
  ['tiny', latex`\tiny tiny`, true],
  ['group scope', latex`a{\Huge b}c`, true],
  ['display in inline host', latex`\displaystyle\operatorname*{max}_i^n`, false],
  ['inline in display host', latex`\textstyle\operatorname*{max}_i^n`, true],
  ['explicit limits', latex`\scriptstyle\sum\limits_i^n`, true],
  ['explicit side limits', latex`\displaystyle\sum\nolimits_i^n`, true],
  ['script fraction', latex`\Huge a^{\frac{b}{c}}`, true],
  ['forced display fraction', latex`\scriptstyle\dfrac{a}{b}`, true],
  ['script spacing', latex`a=\scriptstyle b+c=d`, true],
  ['scriptscript spacing', latex`a=\scriptscriptstyle b+c=d`, true],
  ['text size scope', latex`\text{A{\small B}C}`, true],
  ['sans posture', latex`\textsf{\textit{A\textup{B}C}}`, true],
  ['mono weight', latex`\texttt{\textbf{A\textmd{B}C}}`, true],
  ['sans bold italic fallback', latex`\textsf{\textbf{\textit{A\textmd{B}\textup{C}D}}}`, true],
] as const;

test('T7-B21 renders a 56 px comparison sheet and exposes text attributes', async ({ page }) => {
  await page.evaluate((entries) => {
    const sheet = document.createElement('main');
    sheet.id = 'b21-visual';
    sheet.style.cssText = 'display:grid;grid-auto-flow:column;grid-template-rows:repeat(15,auto);width:max-content;gap:6px 20px;background:white;color:#171717;padding:16px';
    document.body.replaceChildren(sheet);
    for (const [label, source, displayMode] of entries) {
      const row = document.createElement('div');
      row.dataset.sample = label;
      row.style.cssText = 'display:grid;grid-template-columns:190px 480px;align-items:center;min-height:84px';
      const name = document.createElement('code');
      name.textContent = label;
      const target = document.createElement('div');
      row.append(name, target);
      sheet.appendChild(row);
      window.formulaDemo.renderReadonly(source, target, 56, displayMode);
    }
  }, samples);
  const sheet = page.locator('#b21-visual');
  await expect(sheet.locator('svg')).toHaveCount(samples.length);
  const row = sheet.locator('[data-sample="sans bold italic fallback"]');
  await expect(row.locator('text')).toHaveCount(4);
  for (const [text, weight, style] of [
    ['A', '700', 'italic'], ['B', '400', 'italic'], ['C', '700', 'normal'], ['D', '700', 'italic'],
  ]) {
    const glyph = row.getByText(text, { exact: true });
    await expect(glyph).toHaveAttribute('font-family', 'Arial, Helvetica, sans-serif');
    await expect(glyph).toHaveAttribute('font-weight', weight);
    await expect(glyph).toHaveAttribute('font-style', style);
    await expect(glyph).toHaveAttribute('font-size', '56');
  }
  const evidence = process.env.FX21_EVIDENCE;
  if (evidence) {
    const measured = await sheet.locator('[data-sample]').evaluateAll((nodes) =>
      nodes.map((node) => {
        const formula = node.querySelector('svg')!;
        const bounds = formula.getBoundingClientRect();
        return {
          label: (node as HTMLElement).dataset.sample,
          width: Number(formula.getAttribute('width')),
          height: Number(formula.getAttribute('height')),
          glyphs: [...formula.querySelectorAll('text')].map((glyph) => {
            const matrix = glyph.getCTM()!;
            const anchor = new DOMPoint(Number(glyph.getAttribute('x')), Number(glyph.getAttribute('y'))).matrixTransform(matrix);
            const ink = glyph.getBoundingClientRect();
            return {
              text: glyph.textContent,
              centerX: anchor.x,
              centerY: anchor.y,
              inkLeft: ink.left - bounds.left,
              inkWidth: ink.width,
              font: glyph.getAttribute('font-family'),
              size: Number(glyph.getAttribute('font-size')),
              style: glyph.getAttribute('font-style'),
              weight: glyph.getAttribute('font-weight'),
            };
          }),
          svg: formula.outerHTML,
        };
      }));
    writeFileSync(join(evidence, 'readonly-metrics.json'), JSON.stringify(measured, null, 2) + '\n');
    writeFileSync(join(evidence, 'visual-samples.json'), JSON.stringify(samples, null, 2) + '\n');
    await sheet.screenshot({ path: join(evidence, 't7-b21-readonly.png') });
  }
});
