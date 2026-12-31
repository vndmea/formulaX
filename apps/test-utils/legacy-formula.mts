import { htmlViewMatchers } from '../../packages/formula-editor/src/host/html.js';

const expectedAttribute = ['data-formula', 'next'].join('-');
const legacy = htmlViewMatchers('inline').find(({ attributes }) => attributes[expectedAttribute] === 'true');
if (!legacy) throw new Error('Historical formula marker is missing from the import rules.');

export const legacyFormulaAttribute = expectedAttribute;
