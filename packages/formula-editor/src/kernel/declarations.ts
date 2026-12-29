import type { FormulaDeclarationCommand } from './types';

type MathStyle = 'display' | 'text' | 'script' | 'scriptscript';

type Declaration =
  | { command: FormulaDeclarationCommand; kind: 'style'; style: MathStyle }
  | { command: FormulaDeclarationCommand; kind: 'size'; size: number };

const mathStyles = {
  displaystyle: 'display',
  textstyle: 'text',
  scriptstyle: 'script',
  scriptscriptstyle: 'scriptscript',
} as const;

const textSizes = [
  'tiny', 'sixptsize', 'scriptsize', 'footnotesize', 'small', 'normalsize',
  'large', 'Large', 'LARGE', 'huge', 'Huge',
] as const;

const declarations = new Map<string, Declaration>();
for (const command of Object.keys(mathStyles) as (keyof typeof mathStyles)[]) {
  declarations.set(command, { command, kind: 'style', style: mathStyles[command] });
}
textSizes.forEach((command, size) => {
  declarations.set(command, { command, kind: 'size', size });
});

export function getDeclaration(command: string): Declaration | undefined {
  return declarations.get(command);
}
