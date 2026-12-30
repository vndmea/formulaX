import type { FormulaEditorPluginReadContext } from '../browser';
import { mountReadonlyFormula } from '../readonly';
import type {
  ToolbarFormulaPreset, ToolbarLocale, ToolbarPresetController, ToolbarPresetMutation, ToolbarPresetMutationResult,
  ToolbarPresetViewSnapshot,
} from './types';

const actionIconPaths = {
  edit: 'm4 15-1 6 6-1L20 9l-5-5L4 15Zm9-9 5 5',
  delete: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
};

const labels = {
  en: {
    add: 'Add preset', edit: 'Edit', delete: 'Delete', restore: 'Restore defaults', name: 'Name', latex: 'LaTeX',
    capture: 'Use current formula', save: 'Save preset', cancel: 'Cancel', confirm: 'Confirm', retry: 'Retry save',
    reload: 'Reload presets', loading: 'Loading formula presets…', saving: 'Saving formula presets…',
    loadError: 'Formula presets could not be loaded. Reload to make changes.',
    saveError: 'The change could not be saved. Retry to keep it.', saved: 'Formula presets saved.',
    noCapture: 'Enter a formula in the editor or type LaTeX here.',
    invalidName: 'Enter a name.', invalidLatex: 'Enter valid LaTeX.', position: 'Position',
    insertError: 'The preset could not be inserted.', noop: 'The formula is already present.',
    conflict: 'The preset list has changed. Reload before saving.', busy: 'Preset changes are temporarily unavailable.',
    previewError: 'Preview unavailable', empty: 'No saved formula presets.',
    confirmDelete: 'Delete this preset?', confirmRestore: 'Restore the three classic formulas?',
  },
  zh_CN: {
    add: '新增预设', edit: '修改', delete: '删除', restore: '恢复默认', name: '名称', latex: 'LaTeX',
    capture: '带入当前公式', save: '保存预设', cancel: '取消', confirm: '确认', retry: '重试保存',
    reload: '重新加载预设', loading: '正在加载预设公式…', saving: '正在保存预设公式…',
    loadError: '预设公式加载失败。重新加载后可修改。',
    saveError: '保存失败，可重试提交。', saved: '预设公式已保存。',
    noCapture: '请在编辑器里输入公式，或在此处手动输入 LaTeX。',
    invalidName: '请输入名称。', invalidLatex: '请输入有效的 LaTeX。', position: '位置',
    insertError: '无法插入预设公式。', noop: '公式没有变化。',
    conflict: '预设列表已变化，请重新加载后再保存。', busy: '暂时无法修改预设。',
    previewError: '无法预览', empty: '尚无已保存的预设公式。',
    confirmDelete: '删除此预设？', confirmRestore: '恢复三条经典公式？',
  },
} as const;

type Activity =
  | { type: 'add'; name: string; latex: string }
  | { type: 'edit'; id: string; name: string; latex: string }
  | { type: 'delete'; id: string }
  | { type: 'restore-defaults' };
type FormActivity = Extract<Activity, { type: 'add' | 'edit' }>;
type Invalid = Extract<ToolbarPresetMutationResult, { status: 'invalid' }>;
type FocusTarget = 'name' | 'latex' | 'initial' | { id: string } | 'add';

interface MountedPresetPanel {
  element: HTMLElement;
  focus(): void;
  escape(): boolean;
  dispose(): void;
}

function isForm(activity: Activity | undefined): activity is FormActivity {
  return activity?.type === 'edit' || activity?.type === 'add';
}

function setAvailable(button: HTMLButtonElement, available: boolean): void {
  button.setAttribute('aria-disabled', String(!available));
  button.tabIndex = available ? 0 : -1;
}

let nextPanel = 0;

export function createPresetPanel(
  document: Document,
  controller: ToolbarPresetController,
  locale: ToolbarLocale,
  read: FormulaEditorPluginReadContext | undefined,
  onApplied: () => void,
): { mount(): MountedPresetPanel } {
  const text = labels[locale];
  let activity: Activity | undefined;
  let feedback = '';
  let fieldError: Invalid | undefined;
  let conflict = false;
  let retryActivity: Activity | undefined;
  let current: { refresh(): void; focus(target: FocusTarget): void } | undefined;

  function begin(next: Activity | undefined, target: FocusTarget): void {
    activity = next;
    feedback = '';
    fieldError = undefined;
    retryActivity = undefined;
    current?.refresh();
    current?.focus(target);
  }

  function cancel(): boolean {
    if (!activity) return false;
    begin(undefined, 'id' in activity ? { id: activity.id } : 'add');
    return true;
  }

  async function submit(): Promise<void> {
    if (!activity || !canManage(controller.getSnapshot())) return;
    const submitted = activity;
    const mutation: ToolbarPresetMutation = isForm(submitted)
      ? submitted.type === 'add'
        ? { type: 'add', draft: { name: submitted.name, latex: submitted.latex } }
        : { type: 'edit', id: submitted.id, draft: { name: submitted.name, latex: submitted.latex } }
      : submitted;
    const original = controller.getSnapshot().entries;
    feedback = '';
    fieldError = undefined;
    const result = await controller.mutate(mutation);
    if (submitted !== activity) return;
    if (result.status === 'saved') {
      const saved = controller.getSnapshot().entries;
      let target: ToolbarFormulaPreset | undefined;
      if (submitted.type === 'add') target = saved.at(-1);
      else if (submitted.type === 'edit') target = saved.find(({ id }) => id === submitted.id);
      else if (submitted.type === 'delete') {
        const oldIndex = original.findIndex(({ id }) => id === submitted.id);
        target = saved[Math.min(oldIndex, saved.length - 1)];
      } else target = saved[0];
      begin(undefined, target ? { id: target.id } : 'add');
      feedback = text.saved;
    } else if (result.status === 'invalid') {
      fieldError = result;
    } else if (result.status === 'conflict') {
      conflict = true;
      feedback = text.conflict;
    } else if (result.status === 'failed') {
      retryActivity = submitted;
      feedback = text.saveError;
    } else {
      feedback = text.busy;
    }
    current?.refresh();
    if (result.status === 'invalid') current?.focus(result.field);
  }

  function canManage(snapshot: ToolbarPresetViewSnapshot): boolean {
    const { persistence } = snapshot;
    return !conflict && (persistence.phase === 'ready'
      || (persistence.phase === 'error' && persistence.operation === 'save'));
  }

  function mount(): MountedPresetPanel {
    const abort = new (document.defaultView?.AbortController ?? globalThis.AbortController)();
    const options = { signal: abort.signal };
    const root = document.createElement('div');
    root.className = 'fx-preset';
    const status = document.createElement('p');
    status.className = 'fx-preset__status';
    status.id = 'fx-preset-status-' + ++nextPanel;
    status.setAttribute('role', 'status');
    status.tabIndex = -1;
    const list = document.createElement('ul');
    list.className = 'fx-preset__list';
    const actions = document.createElement('div');
    actions.className = 'fx-preset__actions';
    const details = document.createElement('div');
    details.className = 'fx-preset__editor';
    let reloading = false;
    const reload = button(text.reload, async () => {
      if (abort.signal.aborted || controller.getSnapshot().persistence.phase === 'loading') return;
      feedback = '';
      reloading = true;
      await controller.load();
      if (controller.getSnapshot().persistence.phase === 'ready') {
        conflict = false;
        if (current === mounted && document.activeElement === reload) {
          (panelName ?? commit ?? cards.values().next().value?.card ?? add).focus();
        }
      }
      reloading = false;
      current?.refresh();
    });
    const add = button(text.add, () => begin({ type: 'add', name: '', latex: '' }, 'name'));
    const restore = button(text.restore, () => begin({ type: 'restore-defaults' }, 'initial'));
    actions.append(add, restore, reload);
    root.append(status, list, actions, details);

    let entries: ToolbarPresetViewSnapshot['entries'] | undefined;
    let displayedActivity: Activity | undefined;
    const cards = new Map<string, { card: HTMLButtonElement; edit: HTMLButtonElement; remove: HTMLButtonElement }>();
    const previews: (() => void)[] = [];
    let panelName: HTMLInputElement | undefined;
    let panelLatex: HTMLTextAreaElement | undefined;
    let capture: HTMLButtonElement | undefined;
    let commit: HTMLButtonElement | undefined;
    let problem: HTMLParagraphElement | undefined;

    function button(label: string, run: () => void | Promise<void>): HTMLButtonElement {
      const control = document.createElement('button');
      control.type = 'button';
      control.className = 'fx-preset__button';
      control.textContent = label;
      control.addEventListener('click', () => {
        if (control.getAttribute('aria-disabled') !== 'true') void run();
      }, options);
      return control;
    }

    function iconButton(
      action: keyof typeof actionIconPaths, name: string, run: () => void,
    ): HTMLButtonElement {
      const label = text[action] + ' ' + name;
      const control = button(label, run);
      control.title = label;
      control.setAttribute('aria-label', label);
      control.classList.add('fx-preset__icon-button');
      const namespace = 'http://www.w3.org/2000/svg';
      const icon = document.createElementNS(namespace, 'svg');
      icon.setAttribute('viewBox', '0 0 24 24');
      icon.setAttribute('aria-hidden', 'true');
      icon.setAttribute('focusable', 'false');
      const path = document.createElementNS(namespace, 'path');
      path.setAttribute('d', actionIconPaths[action]);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', 'currentColor');
      path.setAttribute('stroke-width', '1.8');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      icon.append(path);
      control.replaceChildren(icon);
      return control;
    }

    function makeCards(snapshot: ToolbarPresetViewSnapshot): void {
      if (entries === snapshot.entries) return;
      entries = snapshot.entries;
      for (const dispose of previews.splice(0)) dispose();
      cards.clear();
      list.replaceChildren();
      for (const preset of entries) {
        const row = document.createElement('li');
        row.className = 'fx-preset__row';
        const card = button(preset.name, async () => {
          const result = await controller.insert(preset.id);
          if (abort.signal.aborted) return;
          if (result.status === 'applied') onApplied();
          else {
            feedback = result.status === 'noop' ? text.noop : text.insertError;
            refresh();
          }
        });
        card.classList.add('fx-preset__card');
        card.dataset.fxPresetId = preset.id;
        card.setAttribute('aria-label', preset.name);
        const preview = document.createElement('span');
        preview.className = 'fx-preset__preview';
        preview.dataset.fxPresetPreview = '';
        preview.setAttribute('aria-hidden', 'true');
        card.append(preview);
        try {
          const handle = mountReadonlyFormula(preset.latex, {
            container: preview, font: read?.font, metrics: read?.metrics, fontSize: 20,
          });
          if (handle.ok) previews.push(handle.destroy);
          else preview.textContent = text.previewError;
        } catch {
          preview.textContent = text.previewError;
        }
        const edit = iconButton('edit', preset.name, () => begin({ type: 'edit', ...preset }, 'name'));
        const remove = iconButton('delete', preset.name, () => begin({ type: 'delete', id: preset.id }, 'initial'));
        cards.set(preset.id, { card, edit, remove });
        const rowActions = document.createElement('div');
        rowActions.className = 'fx-preset__row-actions';
        rowActions.append(edit, remove);
        row.append(card, rowActions);
        list.append(row);
      }
    }

    function setField(name: 'name' | 'latex', value: string): void {
      if (isForm(activity)) activity[name] = value;
      if (fieldError?.field === name) fieldError = undefined;
      refresh();
    }

    function makeDetails(): void {
      if (displayedActivity === activity) return;
      displayedActivity = activity;
      details.replaceChildren();
      panelName = undefined;
      panelLatex = undefined;
      capture = undefined;
      commit = undefined;
      problem = undefined;
      if (!activity) return;
      const controls = document.createElement('div');
      controls.className = 'fx-preset__actions';
      const discard = button(text.cancel, () => { cancel(); });
      if (!isForm(activity)) {
        const prompt = document.createElement('p');
        prompt.textContent = activity.type === 'delete' ? text.confirmDelete : text.confirmRestore;
        commit = button(text.confirm, submit);
        controls.append(commit, discard);
        details.append(prompt, controls);
        return;
      }

      const name = document.createElement('input');
      const latex = document.createElement('textarea');
      panelName = name;
      panelLatex = latex;
      name.value = activity.name;
      latex.value = activity.latex;
      latex.rows = 3;
      latex.spellcheck = false;
      const nameLabel = document.createElement('label');
      const latexLabel = document.createElement('label');
      nameLabel.append(text.name, name);
      latexLabel.append(text.latex, latex);
      name.addEventListener('input', () => setField('name', name.value), options);
      latex.addEventListener('input', () => setField('latex', latex.value), options);
      function submitField(event: KeyboardEvent): void {
        if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
        event.preventDefault();
        void submit();
      }
      name.addEventListener('keydown', submitField, options);
      latex.addEventListener('keydown', submitField, options);
      capture = button(text.capture, () => {
        const met = controller.captureCurrent();
        if (met === null) feedback = text.noCapture;
        else {
          feedback = '';
          latex.value = met;
          setField('latex', met);
        }
        refresh();
        latex.focus();
      });
      problem = document.createElement('p');
      problem.className = 'fx-preset__error';
      problem.id = status.id + '-field';
      problem.setAttribute('role', 'status');
      commit = button(text.save, submit);
      controls.append(capture, commit, discard);
      details.append(nameLabel, latexLabel, problem, controls);
    }

    function refresh(): void {
      const snapshot = controller.getSnapshot();
      const { persistence } = snapshot;
      const wasLoading = status.dataset.phase === 'loading';
      makeCards(snapshot);
      makeDetails();
      status.dataset.phase = persistence.phase;
      const manage = canManage(snapshot);
      for (const { card, edit, remove } of cards.values()) {
        setAvailable(card, snapshot.canInsert);
        setAvailable(edit, manage);
        setAvailable(remove, manage);
      }
      setAvailable(add, manage);
      setAvailable(restore, manage);
      if (capture) setAvailable(capture, manage && (!read || snapshot.canCapture));
      if (commit) {
        commit.textContent = retryActivity === activity && activity ? text.retry : isForm(activity) ? text.save : text.confirm;
        setAvailable(commit, manage);
        if (conflict || retryActivity === activity && activity) commit.setAttribute('aria-describedby', status.id);
        else commit.removeAttribute('aria-describedby');
      }
      if (panelName) panelName.readOnly = !manage;
      if (panelLatex) panelLatex.readOnly = !manage;
      for (const [id, field] of [['name', panelName], ['latex', panelLatex]] as const) {
        if (!field || !problem) continue;
        if (fieldError?.field === id) {
          field.setAttribute('aria-invalid', 'true');
          field.setAttribute('aria-describedby', problem.id);
        } else {
          field.removeAttribute('aria-invalid');
          field.removeAttribute('aria-describedby');
        }
      }
      if (problem) {
        const issue = fieldError?.diagnostics?.[0];
        problem.textContent = fieldError
          ? [fieldError.field === 'name' ? text.invalidName : text.invalidLatex,
            issue ? issue.message + ' ' + text.position + ' ' + (issue.position + 1) + '.' : ''].filter(Boolean).join(' ')
          : '';
      }
      const loadError = persistence.phase === 'error' && persistence.operation === 'load';
      reload.hidden = !loadError && !conflict && !reloading;
      setAvailable(reload, persistence.phase !== 'loading' && persistence.phase !== 'saving');
      const message = persistence.phase === 'loading' ? text.loading
        : persistence.phase === 'saving' ? text.saving
          : loadError ? text.loadError
            : feedback || (conflict ? text.conflict : snapshot.entries.length === 0 ? text.empty : '');
      if (status.textContent !== message) status.textContent = message;
      status.classList.toggle('fx-preset__error', loadError || !!feedback && feedback !== text.saved || conflict);
      if (wasLoading && persistence.phase !== 'loading' && document.activeElement === status) focus('initial');
    }

    function focus(target: FocusTarget): void {
      let control: HTMLElement | undefined;
      if (typeof target === 'object') control = cards.get(target.id)?.card ?? add;
      else if (target === 'name') control = panelName;
      else if (target === 'latex') control = panelLatex;
      else if (target === 'add') control = add;
      else control = panelName ?? commit ?? (reload.hidden ? cards.values().next().value?.card : reload)
        ?? (controller.getSnapshot().persistence.phase === 'loading' ? status : add);
      (control ?? status).focus();
    }

    const mounted = { refresh, focus };
    current = mounted;
    refresh();
    const unsubscribe = controller.subscribe(refresh);
    if (status.dataset.phase === 'loading') void controller.load();
    return {
      element: root,
      focus: () => focus('initial'),
      escape: cancel,
      dispose() {
        if (current === mounted) current = undefined;
        abort.abort();
        unsubscribe();
        for (const dispose of previews.splice(0)) dispose();
        root.remove();
      },
    };
  }

  return { mount };
}
