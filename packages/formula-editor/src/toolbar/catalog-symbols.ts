import {
  arrowSymbols, greekLowercaseSymbols, greekUppercaseSymbols, SYMBOLS,
} from '../kernel/symbols';
import type { FormulaSymbolEntry } from '../kernel/symbols';
import type { ToolbarSymbolTabId } from './types';

export const symbolAliases: Readonly<Record<string, string>> = {
  to: 'rightarrow', gets: 'leftarrow', leadsto: 'rightsquigarrow',
  leq: 'le', geq: 'ge', ne: 'neq',
  wedge: 'land', vee: 'lor', lnot: 'neg',
  Box: 'square', Diamond: 'lozenge',
  doublecap: 'Cap', doublecup: 'Cup',
};

const greek = new Set([
  ...greekLowercaseSymbols.map(({ command }) => command),
  ...greekUppercaseSymbols.map(({ command }) => command),
  'varkappa', 'digamma',
]);
const arrows = new Set(arrowSymbols.map(({ command }) => command));
const basic = new Set(['times', 'div', 'pm', 'mp', 'cdot', 'infty', 'partial', 'nabla']);
const sets = new Set([
  'And', 'in', 'notin', 'ni', 'notni', 'owns', 'subset', 'supset', 'subseteq', 'supseteq',
  'nsubset', 'nsupset', 'nsubseteq', 'nsupseteq', 'nsubseteqq', 'nsupseteqq',
  'subseteqq', 'supseteqq', 'subsetneq', 'supsetneq', 'subsetneqq', 'supsetneqq',
  'varsubsetneq', 'varsupsetneq', 'varsubsetneqq', 'varsupsetneqq',
  'sqsubset', 'sqsupset', 'sqsubseteq', 'sqsupseteq', 'sqcup', 'sqcap', 'cup', 'cap', 'Cup', 'Cap',
  'cupdot', 'uplus', 'setminus', 'smallsetminus', 'emptyset', 'varnothing', 'complement',
  'exists', 'nexists', 'forall', 'neg', 'land', 'lor', 'top', 'bot', 'therefore', 'because',
  'vdash', 'vDash', 'Vdash', 'Vvdash', 'Dashv', 'dashv', 'nvdash', 'nvDash', 'nVdash', 'nVDash',
  'barwedge', 'veebar', 'doublebarwedge', 'curlywedge', 'curlyvee',
]);

export function symbolTab(entry: FormulaSymbolEntry): Exclude<ToolbarSymbolTabId, 'custom'> {
  const { command, mathClass } = entry;
  if (basic.has(command)) return 'basic';
  if (greek.has(command)) return 'greek';
  if (arrows.has(command)) return 'arrows';
  if (sets.has(command)) return 'sets';
  if (mathClass === 'bin') return 'operations';
  if (mathClass === 'rel') return 'relations';
  return 'misc';
}

export function commandId(command: string): string {
  return /^[A-Za-z][A-Za-z0-9]*$/.test(command)
    ? command
    : 'u-' + Array.from(command, (character) => character.codePointAt(0)!.toString(16)).join('-');
}

export const extraSymbols = SYMBOLS.filter(({ command }) => !Object.hasOwn(symbolAliases, command));
