import { createNumberingCoordinator, mountFormulaRef } from '../../src/numbering';

export function setupReferenceReconnect(): void {
  const ref = document.body.appendChild(document.createElement('span'));
  ref.id = 'reconnect-reference';
  const formula = document.createElement('div');
  formula.id = 'reconnect-formula';
  formula.textContent = 'x';
  const item = { id: 'eq', latex: 'x', display: 'block' as const, element: formula };
  const coordinator = createNumberingCoordinator();
  coordinator.setFormulas([item]);
  mountFormulaRef(ref, item.id, coordinator);

  const connect = document.body.appendChild(document.createElement('button'));
  connect.textContent = 'Connect the formula';
  connect.onclick = () => {
    document.body.append(formula);
    coordinator.setFormulas([item]);
  };
  const disconnect = document.body.appendChild(document.createElement('button'));
  disconnect.textContent = 'Disconnect the formula';
  disconnect.onclick = () => {
    formula.remove();
    coordinator.setFormulas([item]);
  };
}
