import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

/**
 * 4-I3 探针：内核入口在无 DOM lib 下可编译（AC30「内核入口类型面不要求 DOM lib」）。
 * 消费 packages/formula-editor/dist 产物（tsconfig paths 直接指向 dist 的 .d.ts）。
 * 跑之前 dist 必须已构建：corepack pnpm --filter @formulaxjs/formula-editor build。
 *
 * 判据（glm 技术负责人钉死，HANDOVER-PHASE-4 检查点 4 + b55ba7e1 补充）：
 * 1. 正例：scripts/domfree/kernel.ts 只 import `.` 入口公开类型/函数，lib 限 ES2022
 *    （显式无 dom/DOM/DOM.Iterable），必须 exit 0 —— 内核 dist 类型面不依赖 DOM lib。
 * 2. 判别对照（逐入口独立）：`./browser` 与 `./readonly` 各自在无 DOM lib 下必须
 *    编译失败，且失败诊断全部「纯预期」——每条 error 行同时满足
 *    (a) 点名该入口 DOM 名集合，且 (b) 位于对应发布产物声明
 *        （packages/formula-editor/dist/browser.d.ts / readonly.d.ts）。
 *    任何无关错误（TS2307 / Cannot find 'process' / 未知名）、单入口通过编译、或
 *    预期 DOM 名却落在夹具自身（而非发布 d.ts）→ 探针 FAIL。
 * 3. 夹具去 DOM 化：browser.ts / readonly.ts 只 re-export 发布入口符号，自身不出现
 *    任何 DOM 全局名，确保 DOM 名错误只能源自发布产物声明本身。
 * 4. 自测：先对判定函数跑合成用例（纯预期→PASS；混合输出→FAIL；无关名→FAIL；
 *    预期名落夹具→FAIL），任一不符即探针 FAIL，防止判定逻辑本身退化。
 */

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const domfreeDir = path.join(repoRoot, 'scripts', 'domfree');
const distDir = path.join(repoRoot, 'packages', 'formula-editor', 'dist');
const tscBin = path.join(repoRoot, 'node_modules', 'typescript', 'bin', 'tsc');

// Only names required by this entry and its actual public declarations may pass the control.
// HTMLSpanElement is the optional accessible sibling returned by synchronous readonly rendering.
const ENTRY_DOM_NAMES = {
  browser: new Set(['HTMLElement', 'AbortSignal', 'Document']),
  readonly: new Set(['Document', 'SVGElement', 'Element', 'HTMLElement', 'HTMLSpanElement']),
};
const ENTRY_DTS = {
  browser: path.join('packages', 'formula-editor', 'dist', 'browser.d.ts'),
  readonly: path.join('packages', 'formula-editor', 'dist', 'readonly.d.ts'),
};

const requiredDistFiles = ['index.d.ts', 'browser.d.ts', 'readonly.d.ts', 'layout.d.ts'];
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
    const output = execSync(
      `"${process.execPath}" "${tscBin}" -p "${projectPath}" --pretty false`,
      { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    );
    return { ok: true, output };
  } catch (error) {
    return { ok: false, output: (error.stdout || '') + (error.stderr || '') };
  }
}

/**
 * 从 tsc 输出中逐 error 行解析出 { file, names, raw }。
 * file：定位该 error 的文件（含路径前缀），归一化反斜杠；无定位（如 TS5053/TS18003）→ ''。
 * names：该行点名的所有「Cannot find (name|type|namespace) 'X'」全局名；无关错误→空数组。
 */
function parseErrorLines(output) {
  return output
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /error TS\d+/.test(line))
    .map((line) => {
      const fileMatch = line.match(/^(.+?)\(\d+,\d+\):\s*error/);
      const names = [...line.matchAll(/Cannot find (?:name|type|namespace) '([^']+)'/g)].map(
        (match) => match[1],
      );
      return {
        file: fileMatch ? fileMatch[1].replace(/\\/g, '/') : '',
        names,
        raw: line,
      };
    });
}

/**
 * 「纯预期」判定：输出必须至少含一条 error 行，且每一条 error 行都同时
 * (a) 点名 domNames 中的某个 DOM 全局名，且 (b) 位于发布产物 dtsRel 的本地声明依赖图内。
 * 任一 error 行不满足任一条件即返回 fail + detail。
 */
function declarationGraph(entry, visited = new Set()) {
  if (visited.has(entry)) return visited;
  visited.add(entry);
  const source = fs.readFileSync(entry, 'utf8');
  for (const { fileName } of ts.preProcessFile(source, true).importedFiles) {
    if (!fileName.startsWith('./') || !fileName.endsWith('.js')) continue;
    const child = path.resolve(path.dirname(entry), fileName.replace(/\.js$/, '.d.ts'));
    if (path.dirname(child) === distDir) declarationGraph(child, visited);
  }
  return visited;
}

function isPureExpected(output, domNames, dtsRel) {
  const lines = parseErrorLines(output);
  if (lines.length === 0) {
    return {
      pass: false,
      detail: 'no TS error diagnostics (compilation succeeded or emitted no diagnostics)',
    };
  }
  const violations = [];
  // AC30 追加（检查点 5 补充）：诊断落点须与对应 FormulaX dist 声明依赖图内，
  // 拒绝其它目录的同名声明（packages/other/dist/browser.d.ts）混过后缀匹配。
  const expected = declarationGraph(path.resolve(repoRoot, dtsRel));
  for (const line of lines) {
    if (!line.names.some((name) => domNames.has(name))) {
      violations.push(
        `diagnostic names no allowed DOM global (${line.names.join(', ') || 'none'}): ${line.raw}`,
      );
    }
    const absFile = line.file ? path.resolve(repoRoot, line.file) : '';
    if (!expected.has(absFile)) {
      violations.push(
        `diagnostic not located in ${dtsRel} (file=${line.file || 'unknown'}): ${line.raw}`,
      );
    }
  }
  return violations.length === 0
    ? { pass: true }
    : { pass: false, detail: violations.join(' | ') };
}

const failures = [];

function selfTest() {
  const expectFail = (
    label,
    synthetic,
    domNames = ENTRY_DOM_NAMES.browser,
    dtsRel = ENTRY_DTS.browser,
  ) => {
    if (isPureExpected(synthetic, domNames, dtsRel).pass) {
      failures.push(`self-test: ${label} should be judged FAIL but was judged PASS`);
    }
  };

  const pure = [
    "packages/formula-editor/dist/browser.d.ts(27,9): error TS2304: Cannot find name 'HTMLElement'.",
  ].join('\n');
  if (!isPureExpected(pure, ENTRY_DOM_NAMES.browser, ENTRY_DTS.browser).pass) {
    failures.push('self-test: pure-expected browser diagnostic should be judged PASS but was not');
  }

  expectFail(
    'mixed output (expected HTMLElement + unrelated Cannot find module)',
    [
      "packages/formula-editor/dist/browser.d.ts(27,9): error TS2304: Cannot find name 'HTMLElement'.",
      "scripts/domfree/browser.ts(1,8): error TS2307: Cannot find module 'x' or its corresponding type declarations.",
    ].join('\n'),
  );

  expectFail(
    "unrelated name 'UnrelatedType'",
    "scripts/domfree/browser.ts(1,8): error TS2304: Cannot find name 'UnrelatedType'.",
  );

  expectFail(
    'HTMLElement named but located in fixture (wrong file)',
    "scripts/domfree/browser.ts(3,9): error TS2304: Cannot find name 'HTMLElement'.",
  );

  expectFail('no diagnostics at all', '');

  // AC30 追加（检查点 5 补充）：其它目录的同名声明即使点名 DOM 名也不得通过。
  expectFail(
    'same-name wrong directory (browser)',
    "packages/other/dist/browser.d.ts(27,9): error TS2304: Cannot find name 'HTMLElement'.",
    ENTRY_DOM_NAMES.browser,
    ENTRY_DTS.browser,
  );
  expectFail(
    'same-name wrong directory (readonly)',
    "packages/other/dist/readonly.d.ts(5,5): error TS2304: Cannot find name 'Document'.",
    ENTRY_DOM_NAMES.readonly,
    ENTRY_DTS.readonly,
  );
}

selfTest();

function checkDomfree(entry, project) {
  const result = runTsc(project);
  if (result.ok) {
    console.log(`[pass] ${entry} compiles with lib=ES2022 only (no DOM lib).`);
    return;
  }
  failures.push(`${entry} should compile without DOM lib, but tsc failed:`);
  failures.push(...result.output.trim().split('\n').map((line) => `  ${line}`));
}

function checkControl(entry) {
  const result = runTsc(`tsconfig.${entry}.json`);
  if (result.ok) {
    failures.push(
      `${entry} entry compiled WITHOUT DOM lib — probe cannot discriminate; expected a compile failure.`,
    );
    return;
  }
  const check = isPureExpected(result.output, ENTRY_DOM_NAMES[entry], ENTRY_DTS[entry]);
  if (check.pass) {
    // 回传证据：列出实际观察到的诊断名与其落点，供 flash1017 独立复测比对。
    const observed = parseErrorLines(result.output);
    const names = [...new Set(observed.flatMap((line) => line.names))].join(', ');
    const files = [...new Set(observed.map((line) => line.file))].join(', ');
    console.log(
      `[pass] ${entry} entry fails as expected; observed ${observed.length} diagnostic(s) naming ${names} in ${files}.`,
    );
    return;
  }
  failures.push(`./${entry} control failed for unexpected/mixed reason: ${check.detail}`);
}

checkDomfree('.', 'tsconfig.kernel.json');
checkDomfree('./layout', 'tsconfig.layout.json');
checkControl('browser');
checkControl('readonly');

if (failures.length > 0) {
  console.error('verify-kernel-domfree: FAIL');
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log(
  'verify-kernel-domfree: PASS — . and ./layout types are DOM-free; ./browser and ./readonly each independently require DOM types.',
);