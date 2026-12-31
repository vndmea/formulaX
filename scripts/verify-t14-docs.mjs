import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';

const root = process.cwd();
const docs = [
  'README.md', 'README.zh-CN.md', 'SECURITY.md',
  'packages/core/README.md', 'packages/fonts/README.md',
  'packages/ckeditor5/README.md', 'packages/tiptap/README.md', 'packages/tinymce/README.md',
  'packages/ai-tools/README.md', 'docs/guides/custom-host-integration.md', 'skills/formulax/SKILL.md',
];
const legacy = new RegExp('@formulaxjs/(?:formula-(?:editor|fonts)|renderer|runtime-kity|editor)(?![a-z0-9-])', 'iu');
const transition = new RegExp(['formula.?', 'ckeditor5.?', 'formulax.?'].map(s => s + 'next').join('|'), 'iu');
const fenced = /^(?:\x60{3,}|~{3,}).*$[\s\S]*?^(?:\x60{3,}|~{3,})[ \t]*$/gmu;
const links = /\[[^\]\r\n]+\]\(\s*(?:<([^>\r\n]+)>|([^\s)]+))\s*\)/gu;

function headings(content) {
  const seen = new Map();
  const slugs = new Set();
  for (const [, heading] of content.replace(fenced, '').matchAll(/^#{1,6}[ \t]+(.+?)\s*#*\s*$/gmu)) {
    const plain = heading.replace(/\[([^\]]+)\]\([^)]+\)/gu, '$1').trim().toLowerCase()
      .replace(/[^\p{L}\p{N}\p{M}_ -]/gu, '').replaceAll(' ', '-');
    const count = seen.get(plain) ?? 0;
    seen.set(plain, count + 1);
    slugs.add(count ? plain + '-' + count : plain);
  }
  return slugs;
}
let local = 0;
for (const file of docs) {
  const content = readFileSync(file, 'utf8');
  assert.doesNotMatch(content, legacy, file + ' refers to a legacy package');
  assert.doesNotMatch(content, transition, file + ' contains a transition name');
  for (const [, bracketed, bare] of content.replace(fenced, '').matchAll(links)) {
    const href = bracketed ?? bare;
    if (/^https?:\/\//iu.test(href)) {
      assert.doesNotThrow(() => new URL(href), file + ' has a malformed external URL');
      continue;
    }
    const [path, anchor] = href.split('#', 2);
    const target = path ? resolve(dirname(file), decodeURIComponent(path)) : resolve(file);
    assert.ok(target.startsWith(root + sep) && existsSync(target), file + ' broken link to ' + href);
    if (anchor && statSync(target).isFile() && target.endsWith('.md')) {
      assert.ok(headings(readFileSync(target, 'utf8')).has(decodeURIComponent(anchor)),
        file + ' missing anchor ' + href);
    }
    local += 1;
  }
}
const skill = readFileSync('skills/formulax/SKILL.md', 'utf8');
const frontmatter = /^---\r?\n([\s\S]+?)\r?\n---(?:\r?\n|$)/u.exec(skill)?.[1];
assert.match(frontmatter ?? '', /^name:[ \t]+["']?formulax["']?[ \t]*$/mu);
assert.match(frontmatter ?? '', /^description:[ \t]+\S/mu);
console.log('Verified ' + docs.length + ' FormulaX documents, ' + local + ' local links and Skill frontmatter.');
