import { Buffer } from 'node:buffer';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const { values } = parseArgs({ options: { root: { type: 'string' } } });
const root = values.root ? resolve(values.root) : fileURLToPath(new URL('..', import.meta.url));
const requireFromRoot = createRequire(join(root, 'package.json'));
const requireFromTsup = createRequire(requireFromRoot.resolve('tsup'));
const { transform, version: esbuildVersion } = requireFromTsup('esbuild');
const { preProcessFile } = requireFromRoot('typescript');

const packageDirectories = ['core', 'fonts', 'ckeditor5', 'tiptap', 'tinymce', 'ai-tools'];
const loaders = new Map([
  ['.js', 'js'],
  ['.mjs', 'js'],
  ['.cjs', 'js'],
  ['.css', 'css'],
]);
const gzipLevel = 9;
const brotliQuality = 9;

function portablePath(directory, path) {
  return relative(directory, path).split(sep).join('/');
}

function listFiles(directory) {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const path = join(directory, entry.name);
      return entry.isDirectory() ? listFiles(path) : entry.isFile() ? [path] : [];
    })
    .sort();
}

function sum(sizes) {
  const total = { files: 0, rawBytes: 0, minifiedBytes: 0, gzipBytes: 0, brotliBytes: 0 };
  for (const size of sizes) {
    for (const key of Object.keys(total)) total[key] += size[key];
  }
  return total;
}

async function measureFile(path) {
  const raw = readFileSync(path);
  const loader = loaders.get(extname(path));
  const source = loader ? raw.toString('utf8') : undefined;
  const minified = loader
    ? Buffer.from(
        (
          await transform(source, {
            loader,
            minify: true,
            charset: 'utf8',
            legalComments: 'inline',
            sourcefile: portablePath(root, path),
          })
        ).code,
      )
    : raw;
  const imports =
    loader === 'js'
      ? preProcessFile(source, true, true)
          .importedFiles.map(({ fileName }) => fileName)
          .filter((specifier) => specifier.startsWith('./') || specifier.startsWith('../'))
      : [];
  return {
    imports,
    size: {
      files: 1,
      rawBytes: raw.byteLength,
      minifiedBytes: minified.byteLength,
      gzipBytes: gzipSync(minified, { level: gzipLevel }).byteLength,
      brotliBytes: brotliCompressSync(minified, {
        params: { [constants.BROTLI_PARAM_QUALITY]: brotliQuality },
      }).byteLength,
    },
  };
}

function entryReport(packageDir, builtFiles, target) {
  const entryPath = resolve(packageDir, target);
  const entry = builtFiles.get(entryPath);
  if (!entry)
    throw new Error(`Public entry is missing from dist: ${portablePath(root, entryPath)}`);

  const visited = new Set();
  const sizes = [];
  function visit(path) {
    if (visited.has(path)) return;
    const file = builtFiles.get(path);
    if (!file)
      throw new Error(`Local bundle dependency is missing from dist: ${portablePath(root, path)}`);
    visited.add(path);
    sizes.push(file.size);
    for (const specifier of file.imports) visit(resolve(dirname(path), specifier));
  }
  visit(entryPath);

  return { file: portablePath(packageDir, entryPath), entry: entry.size, reachable: sum(sizes) };
}

async function measurePackage(directory) {
  const packageDir = join(root, 'packages', directory);
  const manifest = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'));
  const dist = join(packageDir, 'dist');
  if (!existsSync(dist)) {
    throw new Error(
      `No dist directory for ${manifest.name}. Run corepack pnpm build:packages first.`,
    );
  }
  const paths = listFiles(dist);
  const builtFiles = new Map();
  for (const path of paths) builtFiles.set(path, await measureFile(path));

  const entries = [];
  for (const [subpath, exports] of Object.entries(manifest.exports)) {
    if (typeof exports !== 'object') continue;
    const esm = typeof exports.import === 'string' ? exports.import : exports.import?.default;
    const cjs = typeof exports.require === 'string' ? exports.require : exports.require?.default;
    if (!esm && !cjs) continue;
    entries.push({
      subpath,
      ...(esm && { esm: entryReport(packageDir, builtFiles, esm) }),
      ...(cjs && { cjs: entryReport(packageDir, builtFiles, cjs) }),
    });
  }

  return {
    name: manifest.name,
    version: manifest.version,
    runtime: sum(
      paths.filter((path) => loaders.has(extname(path))).map((path) => builtFiles.get(path).size),
    ),
    dist: sum(Array.from(builtFiles.values(), (file) => file.size)),
    entries,
  };
}

async function measureFonts(fontPackage) {
  const directory = join(root, 'packages', 'fonts', 'fonts');
  const paths = listFiles(directory).filter((path) => extname(path) === '.woff2');
  if (paths.length !== 20) throw new Error(`Expected 20 WOFF2 files, found ${paths.length}`);

  const files = [];
  for (const path of paths) {
    const { size } = await measureFile(path);
    files.push({ file: portablePath(directory, path), ...size });
  }
  const rawSizes = files.map((file) => file.rawBytes);
  return {
    javascriptAndMetrics: fontPackage.runtime,
    woff2: {
      total: sum(files),
      rangeRawBytes: { minimum: Math.min(...rawSizes), maximum: Math.max(...rawSizes) },
      files,
    },
  };
}

const packages = [];
for (const directory of packageDirectories) packages.push(await measurePackage(directory));
const fontPackage = packages.find(({ name }) => name === '@formulaxjs/fonts');
const fonts = await measureFonts(fontPackage);
const withoutFonts = sum(
  packages.filter((pkg) => pkg !== fontPackage).map(({ runtime }) => runtime),
);

console.log(
  JSON.stringify(
    {
      environment: { node: process.version, esbuild: esbuildVersion, zlib: process.versions.zlib },
      methodology: {
        unit: 'bytes',
        runtime:
          'Every shipped dist JS and CSS file across formats, including any prebuilt browser global. Source maps and declarations are excluded.',
        dist: 'All files in dist, including source maps and type declarations.',
        minified:
          'esbuild transforms each JavaScript or CSS file separately; all other files retain their original bytes.',
        compression:
          'Sum of separate gzip or Brotli streams over minified code and unchanged non-code files.',
        gzipLevel,
        brotliQuality,
        entries:
          'Entry file alone and its reachable same-package built files via literal relative JS imports, counted once per entry. External package imports are not expanded and no consumer tree shaking is modeled.',
        scenarios:
          'Sum of the five non-font package runtimes, with an optional addition of the fonts runtime and all WOFF2 files. No package metadata, separately installed peer dependencies, declaration files, maps, or license text are added. Any code already bundled into a dist artifact counts. The AI tools package declares fonts as a dependency even when its bytes are excluded from the size comparison.',
        woff2:
          'Already compressed font assets. The raw column gives the normal payload; further compression is shown for comparison.',
      },
      packages,
      fonts,
      scenarios: {
        withoutFonts,
        withFonts: sum([withoutFonts, fonts.javascriptAndMetrics, fonts.woff2.total]),
      },
    },
    null,
    2,
  ),
);
