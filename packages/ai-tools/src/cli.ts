#!/usr/bin/env node
import process, { argv, stdin, stdout } from 'node:process';
import { failure } from './contracts';
import { readJsonBody } from './framing';
import { parseJson } from './json';
import { serveMcp } from './mcp';
import { WorkerQueue } from './queue';
import type { ToolResult } from './tools';
import { descriptions, isToolName } from './tools';

function writeResult(result: ToolResult): void {
  stdout.write(JSON.stringify(result) + '\n');
  if (result.ok) return;
  const { code } = result.error;
  process.exitCode = code === 'TIMEOUT' || code === 'INTERNAL_ERROR' ? 1 : 2;
}

async function main(args: readonly string[]): Promise<void> {
  if (args.length !== 1) {
    writeResult(failure('INVALID_INPUT'));
    return;
  }
  const [command] = args;
  if (command === '--help') {
    stdout.write('Usage: formulax-ai <' + descriptions.map(tool => tool.name).join(' | ') + ' | mcp>\n'
      + 'Tools read one JSON object from stdin and write one JSON result.\n');
    return;
  }
  if (command === 'mcp') {
    await serveMcp();
    return;
  }
  if (!isToolName(command)) {
    writeResult(failure('INVALID_INPUT'));
    return;
  }
  const body = await readJsonBody(stdin);
  if (!body) {
    writeResult(failure('LIMIT_EXCEEDED'));
    return;
  }
  let input: unknown;
  try {
    input = parseJson(body);
  } catch {
    writeResult(failure('INVALID_INPUT'));
    return;
  }
  writeResult((await new WorkerQueue().submit(0, { name: command, input })) ?? failure('INTERNAL_ERROR'));
}

stdout.on('error', () => { process.exitCode = 1; });
const args = argv.slice(2);
void main(args).catch(() => {
  if (args.length === 1 && args[0] === 'mcp') process.exitCode = 1;
  else writeResult(failure('INTERNAL_ERROR'));
});
