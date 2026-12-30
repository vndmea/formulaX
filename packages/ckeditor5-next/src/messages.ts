import type { FormulaHostModalChromeOptions } from './types';

export type HostLocale = NonNullable<FormulaHostModalChromeOptions['locale']>;

export interface HostModalMessages {
  title: string;
  confirmText: string;
  cancelText: string;
  closeLabel: string;
  errorLabel: string;
  saveEmpty: string;
  saveIncomplete: string;
  loadFailed: string;
  openFailed: string;
  editorAriaLabel: string;
}

const ZH_CN_MESSAGES: HostModalMessages = {
  title: '公式编辑器',
  confirmText: '确认',
  cancelText: '取消',
  closeLabel: '关闭',
  errorLabel: '编辑错误',
  saveEmpty: '公式为空，无法插入。请输入公式内容。',
  saveIncomplete: '公式不完整：请先补全所有必填槽位。',
  loadFailed: '原公式解析失败，已在编辑器中保留可编辑内容。',
  openFailed: '公式编辑器无法打开。',
  editorAriaLabel: '公式编辑区',
};

const EN_MESSAGES: HostModalMessages = {
  title: 'Formula Editor',
  confirmText: 'Confirm',
  cancelText: 'Cancel',
  closeLabel: 'Close',
  errorLabel: 'Editor error',
  saveEmpty: 'The formula is empty. Enter a formula first.',
  saveIncomplete: 'The formula is incomplete: fill every required slot first.',
  loadFailed: 'The saved formula could not be parsed; editable content is kept in the editor.',
  openFailed: 'The formula editor could not be opened.',
  editorAriaLabel: 'Formula editing area',
};

export function resolveHostModalMessages(chrome: FormulaHostModalChromeOptions): HostModalMessages {
  const base = chrome.locale === 'en' ? EN_MESSAGES : ZH_CN_MESSAGES;
  return {
    ...base,
    ...(chrome.title !== undefined ? { title: chrome.title } : {}),
    ...(chrome.confirmText !== undefined ? { confirmText: chrome.confirmText } : {}),
    ...(chrome.cancelText !== undefined ? { cancelText: chrome.cancelText } : {}),
  };
}

export function resolveToolbarLabel(locale: HostLocale): string {
  return locale === 'en' ? 'Formula' : '公式';
}
