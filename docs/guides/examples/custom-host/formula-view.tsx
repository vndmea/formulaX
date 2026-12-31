import { useLayoutEffect, useRef } from 'react';
import type { Formula, Session } from './shared';

export function FormulaView({ session, record, onEdit, onDelete }: {
  session: Session;
  record: Formula;
  onEdit(button: HTMLButtonElement): void;
  onDelete(): void;
}) {
  const view = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => session.mount(record, view.current!), [record, session]);
  return (
    <span className="formula-widget" contentEditable={false} data-display={record.display}>
      <span ref={view} />
      <button type="button" onMouseDown={event => event.preventDefault()}
        onClick={event => onEdit(event.currentTarget)}>Edit formula</button>
      <button type="button" onMouseDown={event => event.preventDefault()}
        onClick={onDelete}>Delete formula</button>
    </span>
  );
}
