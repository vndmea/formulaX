import { replaceSelection } from '../kernel/commands';
import type { KernelSession } from '../kernel/session';
import { getSelectionRange, textSelectionMode } from '../kernel/selection';

interface InputBridge {
  readonly input: HTMLInputElement;
  readonly feedback: HTMLElement;
  readonly session: KernelSession;
  readonly eventOptions: AddEventListenerOptions;
  readonly composition: { active: boolean };
  publishPluginState(): void;
  resumeFonts(): void;
  moveHorizontalOnScreen(right: boolean, extend: boolean): void;
  moveVerticalOnScreen(up: boolean, extend: boolean): void;
}

export function bindInput({
  input, feedback, session, eventOptions, composition,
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
    const result = session.pasteLatex(event.clipboardData?.getData('text/plain') ?? '');
    if (result.ok) {
      feedback.textContent = '';
    } else {
      const diagnostic = result.diagnostics[0];
      feedback.textContent = 'Cannot paste formula at character ' + (diagnostic.position + 1) + '. ' + diagnostic.message + '.';
    }
  }, eventOptions);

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
