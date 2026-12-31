import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const engine = '>=22.24.0 <23 || >=24.24.0 <25 || >=26.15.0';
for (const file of ['package.json', 'packages/ai-tools/package.json']) {
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(manifest.engines.node, engine, file);
}
const expected = process.env.FORMULAX_EXPECTED_NODE;
if (expected) {
  assert.ok(['22.24.0', '24.24.0', '26.15.0'].includes(expected));
  assert.equal(process.versions.node, expected);
}

const cli = resolve('packages/ai-tools/dist/cli.js');
function run(command, input) {
  return execFileSync(process.execPath, [cli, command], { input, encoding: 'utf8', timeout: 15000 });
}
const cliResult = JSON.parse(run('validate_latex', JSON.stringify({ latex: 'x^2' })));
assert.equal(cliResult.ok, true);
const input = [
  { jsonrpc: '2.0', id: 1, method: 'initialize', params: {
    protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'FormulaX smoke', version: '1.0' },
  } },
  { jsonrpc: '2.0', method: 'notifications/initialized' },
  { jsonrpc: '2.0', id: 2, method: 'tools/list' },
].map((message) => JSON.stringify(message)).join('\n') + '\n';
const replies = run('mcp', input).trim().split(/\r?\n/u).map((line) => JSON.parse(line));
assert.equal(replies.find(({ id }) => id === 1)?.result.protocolVersion, '2025-11-25');
assert.ok(replies.find(({ id }) => id === 2)?.result.tools.some(({ name }) => name === 'validate_latex'));
console.log('Canonical engine ranges and CLI/MCP smoke passed on ' + process.version);
