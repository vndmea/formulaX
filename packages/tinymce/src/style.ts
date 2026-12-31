const styles = new WeakMap<Document, { node: HTMLStyleElement; references: number }>();

const widgetStyles = `
[data-fx-tiny-root] [data-fx-type="formula"][contenteditable="false"] {
  display: inline-block; max-width: 100%; vertical-align: middle; cursor: pointer;
}
[data-fx-tiny-root] div[data-fx-display="block"][data-fx-type="formula"][contenteditable="false"] {
  display: block; min-width: 0; margin-block: .5em;
}
[data-fx-tiny-root] .fx-tiny-formula-view--block { overflow-x: auto; }
[data-fx-tiny-root] .fx-tiny-formula-view { max-width: 100%; }
[data-fx-tiny-root] .fx-tiny-formula-view [role="img"] { vertical-align: middle; }
[data-fx-tiny-root] .fx-tiny-formula-view[role="link"] { color: #155cb3; text-decoration: underline; cursor: pointer; }
[data-fx-tiny-root] .fx-tiny-formula-view[role="link"]:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
[data-fx-tiny-root] .fx-ref--broken { color: #9b3030; }
[data-fx-tiny-root] .fx-formula--highlight { outline: 2px solid #4388de; outline-offset: 3px; }
`;

export function attachWidgetStyling(root: HTMLElement): () => void {
  const document = root.ownerDocument;
  let entry = styles.get(document);
  if (!entry) {
    const node = document.createElement('style');
    node.textContent = widgetStyles;
    document.head.append(node);
    entry = { node, references: 0 };
    styles.set(document, entry);
  }
  const current = entry;
  current.references++;
  root.setAttribute('data-fx-tiny-root', '');
  return () => {
    root.removeAttribute('data-fx-tiny-root');
    if (--current.references !== 0) return;
    current.node.remove();
    styles.delete(document);
  };
}
