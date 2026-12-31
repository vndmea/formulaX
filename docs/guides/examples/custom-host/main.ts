import { startLexical } from './lexical';
import { startQuill } from './quill';
import { createSession } from './shared';
import { startSlate } from './slate';

const host = new URL(location.href).searchParams.get('host') ?? 'slate';
const editor = document.querySelector<HTMLElement>('#editor')!;
const controls = document.querySelector<HTMLElement>('#controls')!;
const data = document.querySelector<HTMLTextAreaElement>('#saved')!;
const reference = document.querySelector<HTMLSpanElement>('#reference')!;
const status = document.querySelector<HTMLOutputElement>('#status')!;
const session = createSession(editor);
const adapter = host === 'lexical' ? startLexical(editor, session)
  : host === 'quill' ? startQuill(editor, session) : startSlate(editor, session);
let disposed = false;

function destroy() {
  if (disposed) return;
  disposed = true;
  adapter.destroy();
  session.destroy();
  for (const button of controls.querySelectorAll('button')) button.disabled = true;
}

controls.addEventListener('mousedown', event => {
  if (event.target instanceof HTMLButtonElement && event.target.dataset.action?.startsWith('insert-')) {
    event.preventDefault();
  }
});
controls.addEventListener('click', async event => {
  const button = event.target;
  if (disposed || !(button instanceof HTMLButtonElement)) return;
  try {
    switch (button.dataset.action) {
      case 'insert-inline': await adapter.insert('inline', button); break;
      case 'insert-block': await adapter.insert('block', button); break;
      case 'save': data.value = adapter.save(); status.textContent = 'Saved'; break;
      case 'restore': adapter.restore(data.value); status.textContent = 'Restored'; break;
      case 'reference': session.referenceFirstBlock(reference); break;
      case 'destroy': destroy(); status.textContent = 'Destroyed'; break;
    }
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : String(error);
  }
});
window.addEventListener('pagehide', destroy, { once: true });
