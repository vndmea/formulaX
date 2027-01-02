import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';

const root = resolve(process.cwd());
const outputDir = join(root, '.pages-dist');
const repoName = process.env.PAGES_REPO || process.env.GITHUB_REPOSITORY?.split('/')[1] || 'formulaX';
if (!/^[A-Za-z0-9_.-]{1,100}$/u.test(repoName) || repoName === '.' || repoName === '..') {
  throw new Error('Pages repository path must be one valid segment.');
}
const fontDir = join(root, 'packages/fonts/fonts');
const basePrefix = `/${repoName}`;

const apps = [
  {
    name: 'playground',
    dir: 'apps/playground',
    basePath: `${basePrefix}/playground/`,
    outputSubdir: 'playground',
    title: 'Playground',
    description: 'Standalone FormulaX editing, with controls to save and reopen LaTeX.',
  },
  {
    name: 'ckeditor5',
    dir: 'apps/host-ckeditor5-demo',
    basePath: `${basePrefix}/ckeditor5/`,
    outputSubdir: 'ckeditor5',
    title: 'CKEditor 5 Demo',
    description: 'CKEditor 5 editing with FormulaX widgets and read-only rendering.',
  },
  {
    name: 'tiptap',
    dir: 'apps/host-tiptap-demo',
    basePath: `${basePrefix}/tiptap/`,
    outputSubdir: 'tiptap',
    title: 'Tiptap Demo',
    description: 'Tiptap editing with numbered formulas and document references.',
  },
  {
    name: 'tinymce',
    dir: 'apps/host-tinymce-demo',
    basePath: `${basePrefix}/tinymce/`,
    outputSubdir: 'tinymce',
    title: 'TinyMCE Demo',
    description: 'TinyMCE iframe and inline editing with formulas and references.',
  },
];

const ensureCleanDir = (dir) => {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
};

const run = (command, cwd = root) => {
  execSync(command, {
    cwd,
    stdio: 'inherit',
    env: { ...process.env },
  });
};

const buildApp = ({ dir, basePath, outputSubdir }) => {
  const appDir = join(root, dir);
  const outDir = join(outputDir, outputSubdir);
  mkdirSync(outDir, { recursive: true });
  run(`corepack pnpm vite build --base ${basePath} --outDir "${outDir}" --emptyOutDir`, appDir);
};

const repository = 'https://github.com/vndmea/formulaX';
const revision = (process.env.GITHUB_SHA ?? execSync('git rev-parse HEAD', { cwd: root, encoding: 'utf8' })).trim();
if (!/^[0-9a-f]{40}$/u.test(revision)) throw new Error('Pages source revision must be a Git commit SHA.');
const source = repository + '/blob/' + revision;

const renderIndex = () => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>FormulaX demos</title>
    <style>
  :root { color-scheme: light; font: 1rem/1.5 system-ui, sans-serif; color: #172334; background: #f5f7fb; }
  *, *::before, *::after { box-sizing: border-box; }
  body { margin: 0; }
  main { width: min(64rem, 100%); margin-inline: auto; padding: clamp(1.25rem, 5vw, 4rem); }
  h1 { font-size: clamp(2rem, 6vw, 3.5rem); line-height: 1.08; margin: 0 0 .75rem; }
  p { margin: 0; color: #42536a; }
  a { color: #1450a3; text-underline-offset: .2em; }
  a:focus-visible { outline: .175rem solid #1450a3; outline-offset: .25rem; border-radius: .15rem; }
  .demos { list-style: none; padding: 0; margin-block: 1.75rem; border-block-start: 1px solid #d2dcea; }
  .demos li { display: grid; grid-template-columns: 12rem minmax(0, 1fr); gap: .25rem 1rem;
    align-items: baseline; padding-block: .75rem; border-block-end: 1px solid #d2dcea; }
  .demos a { justify-self: start; font-weight: 650; }
  @media (max-width: 36rem) { .demos li { grid-template-columns: minmax(0, 1fr); } }
  footer nav { display: flex; flex-wrap: wrap; gap: .75rem 1.25rem; }
    </style>
  </head>
  <body>
    <main>
      <header>
        <h1>FormulaX demos</h1>
        <p>Write, edit, and reuse LaTeX formulas in the standalone editor or a rich-text editor.</p>
      </header>
      <nav aria-label="Demos">
        <ul class="demos" role="list">
          ${apps.map((app) => `
            <li>
              <a href="${app.basePath}">${app.title}</a>
              <p>${app.description}</p>
            </li>`).join('')}
        </ul>
      </nav>
      <footer>
        <nav aria-label="Documentation and license">
          <a href="${repository}">Source repository</a>
          <a href="${source}/README.md">Developer documentation</a>
          <a href="${source}/docs/guides/custom-host-integration.md">Custom host integration</a>
          <a href="${basePrefix}/OFL.txt">Math font license (OFL 1.1)</a>
          <a href="${basePrefix}/NOTICE.txt">Font notices</a>
        </nav>
      </footer>
    </main>
  </body>
</html>`;

function addHubNavigation(outDir, name) {
  const indexPath = join(outDir, 'index.html');
  const html = readFileSync(indexPath, 'utf8');
  const body = /<body(?:\s[^>]*)?>/iu;
  if (!body.test(html)) throw new Error('Cannot add hub navigation to ' + name);
  const backLink = `
    <nav class="formula-demo-back" aria-label="FormulaX demos">
      <a href="${basePrefix}/">All FormulaX demos</a>
    </nav>`;
  writeFileSync(indexPath, html.replace(body, (tag) => tag + backLink), 'utf8');
}

ensureCleanDir(outputDir);
run('corepack pnpm build:packages');

for (const app of apps) {
  buildApp(app);
  addHubNavigation(join(outputDir, app.outputSubdir), app.name);
  const publishedFonts = join(outputDir, app.outputSubdir);
  const fonts = readdirSync(fontDir).filter(name => name.endsWith('.woff2'));
  if (fonts.length !== 20) throw new Error('Expected all 20 KaTeX WOFF2 assets');
  for (const name of [...fonts, 'OFL.txt', 'NOTICE.txt', 'manifest.json']) {
    if (!readFileSync(join(fontDir, name)).equals(readFileSync(join(publishedFonts, name)))) {
      throw new Error('Pages changed the published font asset: ' + app.outputSubdir + '/' + name);
    }
  }
}

const tinyMceApp = createRequire(join(root, 'apps/host-tinymce-demo/package.json'));
const tinyMceSource = dirname(tinyMceApp.resolve('tinymce/package.json'));
const tinyMceAssets = [
  'tinymce.min.js',
  'themes/silver/theme.min.js',
  'models/dom/model.min.js',
  'icons/default/icons.min.js',
  'skins/ui/oxide/skin.min.css',
  'skins/content/default/content.min.css',
  'license.md',
  'notices.txt',
];
for (const asset of tinyMceAssets) {
  const deployed = join(outputDir, 'tinymce/vendor/tinymce', asset);
  if (!readFileSync(join(tinyMceSource, asset)).equals(readFileSync(deployed))) {
    throw new Error('Pages changed the bundled TinyMCE asset: ' + asset);
  }
}

for (const notice of ['OFL.txt', 'NOTICE.txt']) {
  copyFileSync(join(fontDir, notice), join(outputDir, notice));
}
writeFileSync(join(outputDir, 'index.html'), renderIndex(), 'utf8');
writeFileSync(join(outputDir, '.nojekyll'), '', 'utf8');

if (existsSync(join(root, 'README.md'))) {
  const readme = readFileSync(join(root, 'README.md'), 'utf8');
  writeFileSync(join(outputDir, 'README.txt'), readme, 'utf8');
}

console.log(`Built Pages site at ${outputDir}`);
