import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 4-I3 探针：内核入口在无 DOM lib 下可编译（AC30「内核入口类型面不要求 DOM lib」）。
 *
 * 判据（ds-pro 设计，2026-12-09）：
 * 1. 正例：scripts/domfree/kernel.ts 只 import `.` 入口公开类型/函数，
 *    lib 限 ES2022（显式无 dom/DOM/DOM.Iterable），tsc -p tsconfig.kernel.json
 *    必须 exit 0 —— 内核 dist 的类型面不依赖 DOM lib。
 * 2. 判别对照组：同配置 import `./browser`（HTMLElement）与 `./readonly`
 *    （Document/SVGElement）必须编译报错，且报错点名 DOM 全局名——
 *    证明探针真能区分，防假阴性（路径错误之类的失败不算）。
 *
 * 消费的是 packages/formula-editor/dist 产物（tsconfig paths 直接指向 dist 的
 * .d.ts，而不是安装链接——根 node_modules 不依赖该包，无符号链接可用；
 * exports/安装链路的解析已由 AC30 干净安装探针（ds-flash install 消费件）覆盖）。
 * 跑之前 dist 必须已构建（corepack pnpm --filter @formulaxjs/formula-editor build）。
 */

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const domfreeDir = path.join(repoRoot, 'scripts', 'domfree');
const distDir = path.join(repoRoot, 'packages', 'formula-editor', 'dist');
const tscBin = path.join(repoRoot, 'node_modules', 'typescript', 'bin', 'tsc');

const requiredDistFiles = ['index.d.ts', 'browser.d.ts', 'readonly.d.ts'];
const missing = requiredDistFiles.filter(
  (file) => !fs.existsSync(path.join(distDir, file)),
);
if (missing.length > 0) {
  console.error('kernel dist is missing type declarations:', missing.join(', '));
  console.error('build first: corepack pnpm --filter @formulaxjs/formula-editor build');
  process.exit(1);
}

function runTsc(project) {
  const projectPath = path.join(domfreeDir, project);
  try {
    const output = execSync(`"${process.execPath}" "${tscBin}" -p "${projectPath}"`, {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { ok: true, output };
  } catch (error) {
    return { ok: false, output: (error.stdout || '') + (error.stderr || '') };
  }
}

const errors = [];

const kernel = runTsc('tsconfig.kernel.json');
if (kernel.ok) {
  console.log('[pass] kernel entry (.) compiles with lib=ES2022 only (no DOM lib).');
} else {
  errors.push('kernel entry (.) should compile without DOM lib, but tsc failed:');
  errors.push(...kernel.output.trim().split('\n').map((line) => `  ${line}`));
}

const controls = runTsc('tsconfig.controls.json');
if (!controls.ok) {
  const output = controls.output.trim();
  const domGlobalPattern =
    /TS2304|TS2580|Cannot find (?:name|type|namespace) '(HTMLElement|Document|SVGElement|Element|Node|Window)'/;
  if (domGlobalPattern.test(output)) {
    console.log('[pass] control group fails as expected, naming DOM globals (./browser and ./readonly need DOM types).');
  } else {
    errors.push(
      'control group failed for an unexpected reason (no DOM global named) — not a valid discrimination:',
    );
    errors.push(...output.split('\n').slice(0, 12).map((line) => `  ${line}`));
  }
} else {
  errors.push(
    'control group (./browser, ./readonly) compiled WITHOUT DOM lib — the probe cannot discriminate; expected a compile failure.',
  );
}

if (errors.length > 0) {
  console.error('verify-kernel-domfree: FAIL');
  for (const error of errors) {
    console.error(`- ${error}`);
  }
  process.exit(1);
}

console.log('verify-kernel-domfree: PASS — kernel entry types are DOM-free.');
