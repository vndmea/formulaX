import { registerRelationSymbolTests } from './relation-symbol-tests';
import { t7b3Arrows } from './t7-b3-arrows.cases';
import { t7b4Arrows } from './t7-b4-arrows.cases';

registerRelationSymbolTests([...t7b3Arrows, ...t7b4Arrows]);
