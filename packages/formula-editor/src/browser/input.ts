import { replaceSelection } from '../kernel/commands';
import type { KernelSession } from '../kernel/session';
import { getSelectionRange, textSelectionMode } from '../kernel/selection';
import { MATHML_NS, type MathMLTree } from '../mathml/contracts';
import { buildMathMLTree, toMathML } from '../mathml/export';
import { importMathMarkup } from '../mathml/import';
import { readFormula, type XmlElement } from '../mathml/reader/markup';
import { MAX_ANNOTATION_BYTES } from '../mathml/presentation/bounds';
import { utf8Length } from '../xml/encoding';

interface InputBridge {
  readonly input: HTMLInputElement;
  readonly feedback: HTMLElement;
  readonly session: KernelSession;
  readonly eventOptions: AddEventListenerOptions;
  readonly composition: { active: boolean };
  readonly clipboardMathML: boolean;
  publishPluginState(): void;
  resumeFonts(): void;
  moveHorizontalOnScreen(right: boolean, extend: boolean): void;
  moveVerticalOnScreen(up: boolean, extend: boolean): void;
}

export function bindInput({
  input, feedback, session, eventOptions, composition, clipboardMathML,
  publishPluginState, resumeFonts, moveHorizontalOnScreen, moveVerticalOnScreen,
}: InputBridge): void {
  let completedComposition: string | undefined;

  input.addEventListener('compositionstart', () => {
    composition.active = true;
    completedComposition = undefined;
    input.value = '';
    feedback.textContent = '';
    publishPluginState();
  }, eventOptions);

  input.addEventListener('compositionend', (event) => {
    composition.active = false;
    completedComposition = event.data;
    input.value = '';
    if (event.data) commitText(event.data, false);
    resumeFonts();
    publishPluginState();
  }, eventOptions);

  input.addEventListener('beforeinput', (event) => {
    if (composition.active || event.isComposing) {
      return;
    }
    event.preventDefault();
    const completed = completedComposition;
    completedComposition = undefined;
    if (event.inputType === 'insertText' && typeof event.data === 'string' && event.data !== completed) {
      insertInput(event.data);
    }
  }, eventOptions);

  input.addEventListener('input', () => {
    if (!composition.active) {
      input.value = '';
    }
  }, eventOptions);

  input.addEventListener('copy', (event) => copyToClipboard(event, false), eventOptions);
  input.addEventListener('cut', (event) => copyToClipboard(event, true), eventOptions);
  input.addEventListener('paste', (event) => {
    if (composition.active) {
      return;
    }
    event.preventDefault();
    const plain = event.clipboardData?.getData('text/plain') ?? '';
    const html = event.clipboardData?.getData('text/html') ?? '';
    const rich = html ? importMathMarkup(html) : undefined;
    const richCode = rich?.ok === false ? rich.diagnostics[0]?.code : undefined;
    const canMatchPlain = rich?.source === 'mathml' || richCode === 'UNSUPPORTED_STRUCTURE' || richCode === 'INVALID_LATEX';
    // An independently regenerated presentation can prove the paired source even when
    // the importer cannot reconstruct a visual style. Safety restrictions still apply.
    if (canMatchPlain && pairedPresentation(html, plain)) {
      pasteMarkup(plain);
      return;
    }
    if (rich?.ok) {
      pasteMarkup(rich.latex);
      return;
    }
    if (plain.trimStart().startsWith('<')) {
      const xml = importMathMarkup(plain);
      if (xml.ok) {
        pasteMarkup(xml.latex);
        return;
      }
      if (xml.diagnostics[0]?.code !== 'NO_FORMULA') {
        feedback.textContent = 'Cannot paste formula markup. ' + (xml.diagnostics[0]?.message ?? '');
        return;
      }
    }
    if (rich && richCode !== 'NO_FORMULA') {
      if (!plain.trim()) {
        feedback.textContent = 'Cannot paste formula markup. ' + (rich.diagnostics[0]?.message ?? '');
        return;
      }
      if (plain.length > MAX_ANNOTATION_BYTES || utf8Length(plain) > MAX_ANNOTATION_BYTES) {
        feedback.textContent = 'Cannot paste formula markup. The LaTeX fallback exceeds its byte limit.';
        return;
      }
    }
    pasteLatex(plain);
  }, eventOptions);

  function pasteMarkup(source: string): void {
    if (textSelectionMode(session.getDoc(), session.getSelection()) !== undefined) {
      feedback.textContent = 'Paste this formula in a mathematical slot.';
      return;
    }
    pasteLatex(source);
  }

  function pasteLatex(source: string): void {
    const result = session.pasteLatex(source);
    if (result.ok) {
      feedback.textContent = '';
    } else {
      const diagnostic = result.diagnostics[0];
      feedback.textContent = 'Cannot paste formula at character ' + (diagnostic.position + 1) + '. ' + diagnostic.message + '.';
    }
  }

  function copyToClipboard(event: ClipboardEvent, cut: boolean): void {
    if (composition.active) {
      return;
    }
    event.preventDefault();
    if (cut) {
      const doc = session.getDoc();
      const selection = session.getSelection();
      if (getSelectionRange(doc, selection)?.followingCells &&
        !replaceSelection(doc, selection, []).changed) {
        feedback.textContent = 'Cut would leave an alignment row empty.';
        return;
      }
    }
    const result = session.copySelection();
    if (!result.ok) {
      if (result.reason === 'incomplete') {
        feedback.textContent = 'Fill each required slot before copying or cutting.';
      }
      return;
    }
    if (!event.clipboardData) {
      feedback.textContent = 'The clipboard is unavailable.';
      return;
    }
    try {
      event.clipboardData.setData('text/plain', result.latex);
    } catch {
      feedback.textContent = 'The clipboard is unavailable.';
      return;
    }
    if (clipboardMathML && result.latex.trim()
      && textSelectionMode(session.getDoc(), session.getSelection()) === undefined) {
      const markup = toMathML(result.latex, { annotation: false });
      if (markup.ok) {
        try {
          event.clipboardData.setData('text/html', markup.mathml);
        } catch {
          // The already-written LaTeX still supports copying and cutting.
        }
      }
    }
    feedback.textContent = '';
    if (cut) {
      session.deleteBackward();
    }
  }

  function editingTag(): boolean {
    return textSelectionMode(session.getDoc(), session.getSelection()) === 'formulaTag';
  }

  function insertInput(text: string): void {
    feedback.textContent = '';
    const mode = textSelectionMode(session.getDoc(), session.getSelection());
    if (mode !== undefined) {
      commitText(text, true);
    } else if (text === '&' && session.insertStructure({ type: 'multilineEdit', action: 'insertColumn' })) {
      return;
    } else if (text === '(' || text === '[') {
      session.insertStructure({ type: 'delimiters', open: text });
    } else if (text === ')' || text === ']') {
      if (!session.closeDelimiter(text)) {
        feedback.textContent = 'Move to the end of the matching bracket.';
      }
    } else if (text === '^' || text === '_') {
      if (!session.insertStructure({ type: 'scripts', role: text === '^' ? 'sup' : 'sub' })) {
        feedback.textContent = 'Choose a base that does not already have that script.';
      }
    } else {
      commitText(text, true);
    }
  }

  function commitText(text: string, mergeable: boolean): void {
    const inputText = editingTag() ? text : Array.from(text, normalizeMathCharacter).join('');
    if (!session.insertText(inputText, mergeable)) {
      feedback.textContent = 'This input contains unsupported characters.';
    }
  }

  input.addEventListener('keydown', (keyEvent) => {
    if (composition.active || keyEvent.isComposing) {
      return;
    }
    completedComposition = undefined;
    const mod = keyEvent.ctrlKey || keyEvent.metaKey;
    if (keyEvent.key === 'Tab') {
      const moved = keyEvent.shiftKey
        ? session.movePreviousPlaceholder()
        : session.moveNextPlaceholder();
      if (moved) {
        keyEvent.preventDefault();
      }
      return;
    }
    if (mod && keyEvent.key.toLowerCase() === 'a') {
      keyEvent.preventDefault();
      session.selectAll();
      return;
    }
    if (mod && (keyEvent.key === 'z' || keyEvent.key === 'Z')) {
      keyEvent.preventDefault();
      if (keyEvent.shiftKey) {
        session.redo();
      } else {
        session.undo();
      }
      return;
    }
    if (mod && (keyEvent.key === 'y' || keyEvent.key === 'Y')) {
      keyEvent.preventDefault();
      session.redo();
      return;
    }
    if (!mod && !keyEvent.shiftKey) {
      const action = keyEvent.key === 'Enter' && !keyEvent.altKey ? 'insertRow'
        : keyEvent.key === 'Backspace' && keyEvent.altKey ? 'deleteRow'
        : keyEvent.key === 'Delete' && keyEvent.altKey ? 'deleteColumn'
        : undefined;
      if (action && session.insertStructure({ type: 'multilineEdit', action })) {
        keyEvent.preventDefault();
        return;
      }
    }
    if (keyEvent.key === 'Backspace' || keyEvent.key === 'Delete') {
      keyEvent.preventDefault();
      if (keyEvent.key === 'Backspace') {
        session.deleteBackward();
      } else {
        session.deleteForward();
      }
      return;
    }
    if (keyEvent.key === 'ArrowLeft' || keyEvent.key === 'ArrowRight') {
      keyEvent.preventDefault();
      moveHorizontalOnScreen(keyEvent.key === 'ArrowRight', keyEvent.shiftKey);
      return;
    }
    if (keyEvent.key === 'ArrowUp' || keyEvent.key === 'ArrowDown') {
      keyEvent.preventDefault();
      moveVerticalOnScreen(keyEvent.key === 'ArrowUp', keyEvent.shiftKey);
    }
  }, eventOptions);
}

function pairedPresentation(html: string, plain: string): boolean {
  if (!plain.trim()) return false;
  const canonical = buildMathMLTree(plain, { annotation: false });
  if (!canonical.ok) return false;
  try {
    return samePresentation(readFormula(html, false), canonical.tree);
  } catch {
    return false;
  }
}

function samePresentation(actual: XmlElement, expected: MathMLTree): boolean {
  if (actual.namespace !== MATHML_NS || actual.name !== expected.tag) return false;
  const attributes = Object.entries(expected.attrs ?? {}).filter(([name]) => name !== 'xmlns');
  if (actual.attributes.length !== attributes.length || !attributes.every(([name, value]) =>
    actual.attributes.some(attribute => !attribute.namespace && attribute.name === name && attribute.value === value))) {
    return false;
  }
  const children = expected.children ?? [];
  return children.length === actual.children.length && children.every((child, index) => {
    const received = actual.children[index];
    return typeof child === 'string' ? child === received
      : typeof received !== 'string' && samePresentation(received, child);
  });
}

function normalizeMathCharacter(char: string): string {
  switch (char) {
    case '＋': return '+';
    case '－': return '-';
    case '＝': return '=';
    case '＜': return '<';
    case '＞': return '>';
    default: return /^[Ａ-Ｚａ-ｚ０-９]$/.test(char) ? char.normalize('NFKC') : char;
  }
}
