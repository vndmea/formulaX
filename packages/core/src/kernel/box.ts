import type { FormulaBoxNode } from './types';

const BOX_MODE = {
  phantom: 'current', hphantom: 'current', vphantom: 'current', smash: 'current',
  mathstrut: 'current',
  mathllap: 'math', mathrlap: 'math', mathclap: 'math',
  llap: 'text', rlap: 'text',
  hbox: 'text', raisebox: 'text', vcenter: 'math', reflectbox: 'text', mathreflectbox: 'math',
} as const satisfies Record<FormulaBoxNode['command'], 'current' | 'math' | 'text'>;

export function getBoxCommand(command: string): FormulaBoxNode['command'] | undefined {
  return Object.prototype.hasOwnProperty.call(BOX_MODE, command)
    ? command as FormulaBoxNode['command']
    : undefined;
}

export function boxBodyMode(command: FormulaBoxNode['command']): 'current' | 'math' | 'text' {
  return BOX_MODE[command];
}
