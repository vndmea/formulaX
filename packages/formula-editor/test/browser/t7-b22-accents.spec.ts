import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

const latex = String.raw;
const svg = '#formula .formula-editor__svg';
const overUnderBox = svg + ' [data-fx-box="overunder"]';
const rowBox = '[data-fx-box="row"]';

function input(page: Page) {
  return page.getByRole('textbox', { name: 'Formula editor' });
}

function glyph(page: Page, name: string) {
  return page.locator(svg).getByText(name, { exact: true });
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

async function pointAt(target: Locator, fraction: number) {
  const bounds = await target.boundingBox();
  if (!bounds) throw new Error('Formula glyph or placeholder is missing');
  return {
    x: bounds.x + bounds.width * fraction,
    y: bounds.y + bounds.height / 2,
  };
}

async function clickAt(page: Page, target: Locator, fraction = 0.8) {
  const { x, y } = await pointAt(target, fraction);
  await page.mouse.click(x, y);
}

function containingRowId(target: Locator) {
  return target.evaluate((element) => element.closest('[data-fx-row-id]')?.getAttribute('data-fx-row-id'));
}

async function reopen(page: Page, expected: string) {
  await page.getByRole('button', { name: 'Save LaTeX' }).click();
  await expect(page.locator('#result')).toHaveText(expected);
  await page.getByRole('button', { name: 'Reopen saved formula' }).click();
  expect(await save(page)).toEqual({ ok: true, latex: expected });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(input(page)).toBeAttached();
});

const commands = [
  'dddot', 'ddddot', 'widecheck', 'utilde', 'underbar',
  'overbracket', 'underbracket', 'overgroup', 'undergroup', 'overlinesegment', 'underlinesegment',
  'overleftarrow', 'overrightarrow', 'overleftrightarrow', 'Overrightarrow',
  'overleftharpoon', 'overrightharpoon', 'underleftarrow', 'underrightarrow', 'underleftrightarrow',
];

for (const command of commands) {
  test('T7-B22 edits the single body of \\' + command, async ({ page }) => {
    const start = 'a\\' + command;
    await load(page, start + '{x}b');

    const root = await containingRowId(glyph(page, 'a'));
    const body = await containingRowId(glyph(page, 'x'));
    expect(root).toBeTruthy();
    expect(body).toBeTruthy();
    expect(body).not.toBe(root);

    await clickAt(page, glyph(page, 'a'));
    expect(await selection(page)).toMatchObject({ rowId: root, offset: 1 });
    await page.keyboard.press('ArrowRight');
    expect(await selection(page)).toMatchObject({ rowId: body, offset: 0 });
    await page.keyboard.press('ArrowLeft');
    expect(await selection(page)).toMatchObject({ rowId: root, offset: 1 });
    await page.keyboard.press('Tab');
    expect(await selection(page)).toMatchObject({ rowId: body, offset: 0 });

    await clickAt(page, glyph(page, 'x'));
    expect(await selection(page)).toMatchObject({ rowId: body, offset: 1 });
    await page.keyboard.press('Tab');
    expect(await selection(page)).toMatchObject({ rowId: root, offset: 2 });
    await page.keyboard.press('ArrowLeft');
    expect(await selection(page)).toMatchObject({ rowId: body, offset: 1 });

    await page.keyboard.press('Shift+ArrowLeft');
    expect(await clipboard(page)).toBe('x');
    await clipboard(page, 'z');
    const expected = start + '{z}b';
    expect(await save(page)).toEqual({ ok: true, latex: expected });
    await reopen(page, expected);
  });
}

for (const [command, noteScript, sideScript, toNote, toBody] of [
  ['overbracket', '^', '_', 'ArrowUp', 'ArrowDown'],
  ['underbracket', '_', '^', 'ArrowDown', 'ArrowUp'],
] as const) {
  test('T7-B22 gives \\' + command + ' a body and a same-side note in traversal order', async ({ page }) => {
    const canonical = '\\' + command + '{x}' + noteScript + '{n}';
    await load(page, 'a' + canonical + 'b');

    const root = await containingRowId(glyph(page, 'a'));
    const body = await containingRowId(glyph(page, 'x'));
    const note = await containingRowId(glyph(page, 'n'));
    expect(new Set([root, body, note]).size).toBe(3);
    await clickAt(page, glyph(page, 'a'));
    await page.keyboard.press('Tab');
    expect(await selection(page)).toMatchObject({ rowId: body, offset: 0 });
    await page.keyboard.press('Tab');
    expect(await selection(page)).toMatchObject({ rowId: note, offset: 0 });
    await page.keyboard.press('Tab');
    expect(await selection(page)).toMatchObject({ rowId: root, offset: 2 });

    await clickAt(page, glyph(page, 'n'));
    expect(await selection(page)).toMatchObject({ rowId: note, offset: 1 });
    await page.keyboard.press(toBody);
    expect(await selection(page)).toMatchObject({ rowId: body, offset: 1 });
    await page.keyboard.press(toNote);
    expect(await selection(page)).toMatchObject({ rowId: note, offset: 1 });

    await load(page, 'a\\' + command + '{x}' + sideScript + '{i}' + noteScript + '{n}b');
    await clickAt(page, glyph(page, 'a'));
    for (const name of ['x', 'n', 'i']) {
      await page.keyboard.press('Tab');
      expect(await selection(page)).toMatchObject({ rowId: await containingRowId(glyph(page, name)), offset: 0 });
    }
    await clickAt(page, glyph(page, 'x'));
    await page.keyboard.press(toNote);
    expect(await selection(page)).toMatchObject({ rowId: await containingRowId(glyph(page, 'n')), offset: 1 });
    await page.keyboard.type('m');
    await reopen(page, 'a\\' + command + '{x}' + noteScript + '{nm}' + sideScript + '{i}b');
  });
}

test('T7-B22 opens empty bracket slots and keeps the note after editing', async ({ page }) => {
  const slots = page.locator(overUnderBox + ' > ' + rowBox);
  await load(page, latex`a\overbracket{}^{}b`);
  await expect(slots).toHaveCount(2);
  const incomplete = await save(page);
  if (incomplete.ok || incomplete.reason !== 'incomplete') throw new Error('Expected two required slots');
  const body = incomplete.target.rowId;
  const basePlaceholder = slots.locator('[data-fx-box="placeholder"][data-fx-row-id="' + body + '"]');
  await clickAt(page, basePlaceholder);
  expect(await selection(page)).toEqual(incomplete.target);
  await page.keyboard.type('x');

  const notePlaceholder = slots.locator('[data-fx-box="placeholder"]');
  await expect(notePlaceholder).toHaveCount(1);
  const note = await notePlaceholder.getAttribute('data-fx-row-id');
  expect(note).not.toBe(body);
  await page.keyboard.press('Tab');
  expect(await selection(page)).toMatchObject({ rowId: note, offset: 0 });
  await page.keyboard.type('n');
  await reopen(page, latex`a\overbracket{x}^{n}b`);
});

test('T7-B22 drags over an entire decoration and copies, deletes and restores the atom', async ({ page }) => {
  const source = latex`a\overleftrightarrow{x}b`;
  await load(page, source);
  const start = await pointAt(glyph(page, 'a'), 0.8);
  const end = await pointAt(glyph(page, 'b'), 0.2);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.mouse.up();

  const root = await containingRowId(glyph(page, 'a'));
  const range = { rowId: root, offset: 2, anchor: { rowId: root, offset: 1 } };
  expect(await selection(page)).toMatchObject(range);
  expect(await clipboard(page)).toBe(latex`\overleftrightarrow{x}`);
  await expect(page.locator(svg + ' [data-fx-role="selection"]')).toHaveCount(1);
  await page.keyboard.press('Backspace');
  expect(await save(page)).toEqual({ ok: true, latex: 'ab' });
  await page.keyboard.press('ControlOrMeta+z');
  expect(await selection(page)).toMatchObject(range);
  expect(await save(page)).toEqual({ ok: true, latex: source });
  await page.keyboard.press('ControlOrMeta+Shift+z');
  expect(await save(page)).toEqual({ ok: true, latex: 'ab' });
  await clipboard(page, latex`\overleftrightarrow{x}`);
  await reopen(page, source);
});

test('T7-B22 retains text fonts, grouping and collapsed spaces inside an underbar', async ({ page }) => {
  await load(page, latex`\textsf{\textbf{\textit{A\underbar{BC   D}E}}}`);
  const source = latex`\textsf{\textbf{\textit{A\underbar{BC D}E}}}`;
  expect(await save(page)).toEqual({ ok: true, latex: source });
  await clickAt(page, glyph(page, 'D'));
  const body = await containingRowId(glyph(page, 'B'));
  expect(await selection(page)).toMatchObject({ rowId: body, offset: 4 });
  await page.keyboard.press('Shift+ArrowLeft');
  expect(await clipboard(page)).toBe('D');
  await clipboard(page, 'F   G');
  const expected = latex`\textsf{\textbf{\textit{A\underbar{BC F G}E}}}`;
  expect(await save(page)).toEqual({ ok: true, latex: expected });

  for (const name of ['B', 'C', 'F', 'G']) {
    await expect(glyph(page, name)).toHaveAttribute('font-family', 'Arial, Helvetica, sans-serif');
    await expect(glyph(page, name)).toHaveAttribute('font-weight', '700');
    await expect(glyph(page, name)).toHaveAttribute('font-style', 'italic');
  }
  await page.keyboard.press('ControlOrMeta+z');
  expect(await save(page)).toEqual({ ok: true, latex: source });
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await reopen(page, expected);
});

test('T7-B22 rejects bad load and math paste atomically', async ({ page }) => {
  await load(page, 'a');
  await clickAt(page, glyph(page, 'a'));
  await clipboard(page, 'b');
  await page.keyboard.press('Shift+ArrowLeft');
  const range = await selection(page);

  expect(await page.evaluate((source) => window.formulaDemo.editor.loadLatex(source), latex`\overbracket[.1em]{x}`))
    .toMatchObject({ ok: false, diagnostics: [{ type: 'invalid-character', position: 12 }] });
  expect(await selection(page)).toEqual(range);
  expect(await save(page)).toEqual({ ok: true, latex: 'ab' });

  await clipboard(page, latex`\underbar{\alpha}`);
  expect(await selection(page)).toEqual(range);
  expect(await clipboard(page)).toBe('b');
  expect(await save(page)).toEqual({ ok: true, latex: 'ab' });
  await page.keyboard.press('ControlOrMeta+z');
  expect(await save(page)).toEqual({ ok: true, latex: 'a' });
});

test('T7-B22 pastes an underbar into a color box and edits its styled text', async ({ page }) => {
  await load(page, latex`\colorbox{red}{A}`);
  await clickAt(page, glyph(page, 'A'));
  await clipboard(page, latex`\underbar{\textbf{B}}`);
  expect(await save(page)).toEqual({ ok: true, latex: latex`\colorbox{red}{A\underbar{\textbf{B}}}` });
  await expect(glyph(page, 'B')).toHaveAttribute('font-weight', '700');
  await clickAt(page, glyph(page, 'B'));
  await clipboard(page, 'C');
  await expect(glyph(page, 'C')).toHaveAttribute('font-weight', '700');
  await reopen(page, latex`\colorbox{red}{A\underbar{\textbf{BC}}}`);
});

test('T7-B22 rejects a math command in underbar text paste and preserves redo', async ({ page }) => {
  const before = latex`\underbar{A}`;
  await load(page, before);
  await clickAt(page, glyph(page, 'A'));
  await clipboard(page, 'B');
  const after = latex`\underbar{AB}`;
  expect(await save(page)).toEqual({ ok: true, latex: after });
  await page.keyboard.press('ControlOrMeta+z');
  expect(await save(page)).toEqual({ ok: true, latex: before });

  await page.keyboard.press('Shift+ArrowLeft');
  const range = await selection(page);
  await clipboard(page, latex`\widecheck{x}`);
  expect(await selection(page)).toEqual(range);
  expect(await clipboard(page)).toBe('A');
  expect(await save(page)).toEqual({ ok: true, latex: before });
  await page.keyboard.press('ControlOrMeta+Shift+z');
  expect(await save(page)).toEqual({ ok: true, latex: after });
});
