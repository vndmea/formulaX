import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, readlinkSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TextDecoder } from 'node:util';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const paths = new Set(execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
  .split('\0').filter(Boolean));
// Explicit file arguments include new artifacts before they enter the index.
for (const file of process.argv.slice(2)) {
  const absolute = resolve(root, file);
  const path = relative(root, absolute).split(sep).join('/');
  if (!path || isAbsolute(path) || path === '..' || path.startsWith('../')
      || !lstatSync(absolute, { throwIfNoEntry: false })?.isFile()) {
    throw new Error('Expected a repository file: ' + file);
  }
  paths.add(path);
}
const archive = ['docs', 'refactor'].join('/');
const removedFiles = new Set(['AGENTS.md', 'CONTEXT.md', ['docs', 'formulax-editor-warmup-plan.md'].join('/')]);
const standalone = names => new RegExp('(?<![A-Za-z0-9_])(?:' + names.join('|') + ')(?![A-Za-z0-9_])', 'iu');
const shortRole = 'q' + 'a';
const historicalWords = standalone([
  'profes' + 'sor', 'co' + 'der', shortRole,
  '(?:gp' + 't|gl' + 'm|pr' + 'o|assis' + 'tant)[-@]fx',
  'ds-' + 'flash',
]);
const historicalNames = new RegExp([
  'flash' + '1017', 'pro' + '0813', 'open' + 'bot', '\\.' + shortRole + '-dflash',
  'docs[/\\\\]refactor',
].join('|'), 'iu');
// Distinctive project references in explanatory prose. Existing verification
// script paths and runtime fixture identifiers are public tooling entry points.
const milestone = /(?<![\w./-])(?:EDITOR-\d{3}|[45]-[IPQ]\d{1,2}|S[45]-[A-Z]\d{0,2}|[BC][23]-\d{2}|AC\d{2}|T(?:[5-9]|1[0-5])(?:-[A-Z]\d*|-\d{2})?)(?![\w./-])/u;
const source = /\.(?:[cm]?[jt]sx?|html?|ya?ml|py)$/iu;
const testFile = /(?:^|\/)(?:test|__tests__)\/|(?:\.spec|\.test)\.[^/]+$/u;
const annotation = /^\s*(?:\*|#\s)|(?:^|\s)(?:\/\/|\/\*|<!--)/u;
const testDescription = /\b(?:test(?:\.(?:skip|todo|fixme|describe|only))?|it|describe)(?:\.each\([^)]*\))?\s*\(/u;
const utf8 = new TextDecoder('utf-8', { fatal: true });
const problems = [];
let files = 0;
let textFiles = 0;

function decodeText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  if (bytes.includes(0)) return undefined;
  try {
    return utf8.decode(bytes);
  } catch {
    return undefined;
  }
}

for (const path of paths) {
  const absolute = resolve(root, path);
  const file = lstatSync(absolute, { throwIfNoEntry: false });
  // A removed path is allowed before its deletion is added to the index.
  if (!file) continue;
  files += 1;
  if (removedFiles.has(path) || path.startsWith(archive + '/')) {
    problems.push(path + ': retired project file');
    continue;
  }
  const oldPath = historicalNames.exec(path) ?? historicalWords.exec(path);
  if (oldPath) problems.push(path + ': internal name in path (' + oldPath[0] + ')');
  const content = file.isSymbolicLink() ? readlinkSync(absolute)
    : file.isFile() ? decodeText(readFileSync(absolute)) : undefined;
  if (content === undefined) continue;
  textFiles += 1;
  for (const [index, line] of content.split(/\r?\n/u).entries()) {
    const prose = source.test(path) && (annotation.test(line) || (testFile.test(path) && testDescription.test(line)));
    const oldText = historicalNames.exec(line) ?? historicalWords.exec(line) ?? (prose ? milestone.exec(line) : null);
    if (oldText) problems.push(path + ':' + (index + 1) + ': internal reference (' + oldText[0] + ')');
  }
}

if (problems.length) {
  console.error(problems.join('\n'));
  console.error('Release tree contains ' + problems.length + ' internal reference or archive violation(s).');
  process.exitCode = 1;
} else {
  console.log('Verified ' + files + ' release paths and ' + textFiles + ' text files, with no internal references.');
}
