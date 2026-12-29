import type { MathClass } from './symbols';
import type { MathClassCommand } from './types';

const classes = {
  mathord: 'ord',
  mathbin: 'bin',
  mathrel: 'rel',
  mathopen: 'open',
  mathclose: 'close',
  mathpunct: 'punct',
  mathinner: 'inner',
} satisfies Record<MathClassCommand, MathClass>;

export function isMathClassCommand(command: string): command is MathClassCommand {
  return Object.hasOwn(classes, command);
}

export function wrappedMathClass(command: MathClassCommand): MathClass {
  return classes[command];
}
