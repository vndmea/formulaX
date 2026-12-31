import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const requiredDocs = [
  '.changeset/README.md',
  'README.md',
  'README.zh-CN.md',
  'SECURITY.md',
  'docs/benchmarks.md',
  'docs/adr/0001-layered-formulax-editor-warmup.md',
  'docs/adr/0002-latex-only-formula-storage.md',
  'docs/adr/0003-readonly-view-shared-layout.md',
  'docs/guides/custom-host-integration.md',
  'packages/core/README.md',
  'packages/fonts/README.md',
  'packages/ckeditor5/README.md',
  'packages/tiptap/README.md',
  'packages/tinymce/README.md',
  'packages/ai-tools/README.md',
  'skills/formulax/SKILL.md',
];
const legacy = /@formulaxjs\/(?:formula-(?:editor|fonts)|renderer|runtime-kity|editor)(?![a-z0-9-])/iu;
const transition = new RegExp(['formula.?', 'ckeditor5.?', 'formulax.?'].map(name => name + 'next').join('|'), 'iu');
const hrefDestination = String.raw`(?:<([^>\r\n]*)>|((?:\\[^\r\n]|[^()\s<>\\]|\((?:\\[^\r\n]|[^()\s\\])*\))*))`;
const inlineLink = new RegExp(String.raw`(?<!\\)!?\[(?:\\[^\r\n]|[^\[\]\\\r\n]|\[[^\]\r\n]*\])*\]\([ \t]*` + hrefDestination
  + String.raw`(?:[ \t]+(?:"[^"\r\n]*"|'[^'\r\n]*'|\([^)\r\n]*\)))?[ \t]*\)`, 'gu');
const reference = new RegExp(String.raw`^ {0,3}\[[^\]\r\n]+\]:[ \t]*` + hrefDestination, 'gmu');
const codeSpan = /(?<!\x60)(\x60+)(?!\x60)([\s\S]*?)(?<!\x60)\1(?!\x60)/gu;
const escapedPunctuation = /\\([!-/:-@[-\x60{-~])/gu;
const htmlLink = /<(?:a|img|source|video|audio)\s[^<>]*?(?<=\s)(?:href|src)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^<>]*>/giu;
const htmlAnchor = /<(?:[a-z][\w-]*\s[^<>]*?(?<=\s)id|a\s[^<>]*?(?<=\s)name)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^<>]*>/giu;
const paths = new Set(execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean));
// Include the new benchmark report during a local run before it enters the index.
const knownPaths = new Set([...paths, ...requiredDocs]);
for (const path of [...knownPaths]) {
  let directory = dirname(path);
  while (directory !== '.') {
    knownPaths.add(directory.split(sep).join('/'));
    directory = dirname(directory);
  }
}
const historicalDocs = new Set(['AGENTS.md', 'CONTEXT.md', ['docs', 'formulax-editor-warmup-plan.md'].join('/')]);
const historicalPrefix = ['docs', 'refactor', ''].join('/');
const docs = new Set([...requiredDocs, ...[...paths].filter(path => /\.md$/iu.test(path)
  && !historicalDocs.has(path) && !path.startsWith(historicalPrefix)
  && existsSync(resolve(root, path)))]);
const problems = [];
const anchors = new Map();

function withoutFencedCode(content) {
  let fence;
  return content.split(/\r?\n/u).map(line => {
    const marker = /^ {0,3}(\x60{3,}|~{3,})(.*)$/u.exec(line);
    if (fence) {
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) {
        fence = undefined;
      }
      return '';
    }
    if (marker) {
      fence = marker[1];
      return '';
    }
    return line;
  }).join('\n');
}

function headingText(heading) {
  const literals = [];
  function preserve(text) {
    literals.push(text);
    return '\uE000' + (literals.length - 1) + '\uE001';
  }
  return heading
    .replace(codeSpan, (_, delimiter, code) => preserve(code))
    .replace(escapedPunctuation, (_, punctuation) => preserve(punctuation))
    .replace(/\[([^\]]+)\]\([^)]+\)/gu, '$1')
    .replace(/<[^>]+>/gu, '')
    .replace(/(?<![\p{L}\p{N}_])(_{1,3})(?!_)([^\r\n]+?)\1(?![\p{L}\p{N}_])/gu, '$2')
    .replace(/\uE000(\d+)\uE001/gu, (token, index) => literals[Number(index)] ?? token);
}

function headings(content) {
  const visible = withoutFencedCode(content);
  const result = new Set();
  const lines = visible.split('\n');
  for (const [index, line] of lines.entries()) {
    const atx = /^ {0,3}#{1,6}[ \t]+(.+?)\s*(?:[ \t]+#+)?\s*$/u.exec(line);
    const setext = /\S/u.test(line) && /^ {0,3}(?:=+|-+)[ \t]*$/u.test(lines[index + 1] ?? '');
    const heading = atx?.[1] ?? (setext ? line : undefined);
    if (!heading) continue;
    const base = headingText(heading).trim().toLowerCase()
      .replace(/[^\p{L}\p{N}\p{M}_ -]/gu, '').replaceAll(' ', '-');
    let slug = base;
    let duplicate = 0;
    while (result.has(slug)) slug = base + '-' + ++duplicate;
    result.add(slug);
  }
  for (const [, double, single, bare] of visible.matchAll(htmlAnchor)) result.add(double ?? single ?? bare);
  return result;
}

function inRepository(path) {
  const rel = relative(root, path);
  return rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel);
}

function verifyLink(file, destination) {
  const href = destination.replace(escapedPunctuation, '$1').replaceAll('&amp;', '&');
  if (/^(?:https?:|mailto:|tel:|\/\/)/iu.test(href)) {
    new URL(href.startsWith('//') ? 'https:' + href : href);
    return false;
  }
  const match = /^([^?#]*)(?:\?[^#]*)?(?:#(.*))?$/u.exec(href);
  if (!match) throw new Error('malformed link');
  const path = decodeURIComponent(match[1]);
  if (path.includes('\\') || path.startsWith('//') || /^[a-z][a-z0-9+.-]*:/iu.test(path)) {
    throw new Error('unsupported local path');
  }
  const target = path.startsWith('/') ? resolve(root, path.slice(1)) : path
    ? resolve(root, dirname(file), path) : resolve(root, file);
  const trackedPath = relative(root, target).split(sep).join('/');
  if (!inRepository(target) || (trackedPath && !knownPaths.has(trackedPath)) || !existsSync(target)
      || !inRepository(realpathSync(target))) {
    throw new Error('missing repository target');
  }
  if (match[2] && /\.(?:md|html?)$/iu.test(target)) {
    if (!anchors.has(target)) anchors.set(target, headings(readFileSync(target, 'utf8')));
    if (!anchors.get(target).has(decodeURIComponent(match[2]))) throw new Error('missing anchor');
  }
  return true;
}

let local = 0;
for (const file of docs) {
  const path = resolve(root, file);
  if (!existsSync(path)) {
    problems.push(file + ' is missing');
    continue;
  }
  const content = readFileSync(path, 'utf8');
  if (legacy.test(content)) problems.push(file + ' refers to a legacy package');
  if (transition.test(content)) problems.push(file + ' contains a transition name');
  const prose = withoutFencedCode(content)
    .replace(/<!--[\s\S]*?-->/gu, '')
    .replace(codeSpan, ' ');
  for (const pattern of [inlineLink, reference, htmlLink]) {
    for (const [, bracketed, quoted, bare] of prose.matchAll(pattern)) {
      const href = bracketed ?? quoted ?? bare;
      try {
        if (verifyLink(file, href)) local += 1;
      } catch (error) {
        problems.push(file + ' → ' + href + ': ' + error.message);
      }
    }
  }
}

const skillPath = resolve(root, 'skills/formulax/SKILL.md');
if (existsSync(skillPath)) {
  const frontmatter = /^---\r?\n([\s\S]+?)\r?\n---(?:\r?\n|$)/u.exec(readFileSync(skillPath, 'utf8'))?.[1] ?? '';
  if (!/^name:[ \t]+["']?formulax["']?[ \t]*$/mu.test(frontmatter) || !/^description:[ \t]+\S/mu.test(frontmatter)) {
    problems.push('skills/formulax/SKILL.md needs a formulax name and a description');
  }
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
} else {
  console.log('Verified ' + docs.size + ' FormulaX documents, ' + local + ' local links and Skill frontmatter.');
}
