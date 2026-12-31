import { Buffer } from 'node:buffer';
import { spawn, spawnSync } from 'node:child_process';
import { execPath } from 'node:process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FRAME_BYTES } from '../src/contracts';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const version = '2025-11-25';

function runCli(command: string, input: string | Buffer, execArgs: readonly string[] = []) {
  const child = spawnSync(execPath, [...execArgs, cli, command], { input, encoding: 'utf8', timeout: 10_000 });
  expect(child.error).toBeUndefined();
  expect(child.signal).toBeNull();
  expect(child.stderr).toBe('');
  if (command === '--help') return { status: child.status, output: child.stdout };
  expect(child.stdout.trimEnd().split('\n')).toHaveLength(1);
  return { status: child.status, output: JSON.parse(child.stdout) as unknown };
}

function message(method: string, id?: string | number, params?: object): string {
  return JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n';
}

function call(id: string | number, name: string, input?: unknown): string {
  return message('tools/call', id, { name, arguments: input });
}

const handshake =
  message('initialize', 'init', { protocolVersion: '9999-01-01', capabilities: {}, clientInfo: { name: 'probe', version: '1' } })
  + message('notifications/initialized');

interface RpcTestResponse {
  jsonrpc: '2.0';
  id?: string | number;
  result?: {
    isError?: boolean;
    content?: { type: string; text: string }[];
    structuredContent?: unknown;
  };
  error?: { code: number; message: string };
}

function runMcp(chunks: readonly (string | Buffer)[], execArgs: readonly string[] = []): Promise<RpcTestResponse[]> {
  return new Promise((resolve, reject) => {
    const child = spawn(execPath, [...execArgs, cli, 'mcp'], { stdio: ['pipe', 'pipe', 'pipe'] });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('MCP test did not finish'));
    }, 12_000);
    child.stdout.on('data', (chunk: Buffer) => stdout.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => stderr.push(chunk));
    child.stdin.on('error', reject);
    child.on('error', reject);
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      try {
        expect(code).toBe(0);
        expect(signal).toBeNull();
        expect(Buffer.concat(stderr).toString()).toBe('');
        const wire = Buffer.concat(stdout).toString('utf8');
        expect(wire.endsWith('\n')).toBe(true);
        const replies = wire.slice(0, -1).split('\n').map(line => JSON.parse(line) as RpcTestResponse);
        expect(replies.every(frame => frame.jsonrpc === '2.0')).toBe(true);
        resolve(replies);
      } catch (error) {
        reject(error);
      }
    });
    for (const chunk of chunks) child.stdin.write(chunk);
    child.stdin.end();
  });
}

function replyTo(frames: readonly RpcTestResponse[], id: string | number) {
  return frames.find(frame => frame.id === id);
}

function payload(frame?: RpcTestResponse): unknown {
  expect(frame?.result?.content).toHaveLength(1);
  const block = frame!.result!.content![0];
  expect(block.type).toBe('text');
  const data: unknown = JSON.parse(block.text);
  if (!frame?.result?.isError) expect(frame?.result?.structuredContent).toEqual(data);
  return data;
}

const delayWorker = 'data:text/javascript,' + encodeURIComponent(
  'import { isMainThread, workerData } from "node:worker_threads";'
  + 'if (!isMainThread && workerData?.input?.latex === "slowTest") {'
  + 'Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 8000); }',
);

describe('built CLI process', () => {
  it('returns status 1 for a timed-out calculation', () => {
    expect(runCli('validate_latex', '{"latex":"slowTest"}', ['--import', delayWorker]))
      .toMatchObject({ status: 1, output: { error: { code: 'TIMEOUT' } } });
  }, 10_000);
  it('runs each tool, prints help, and emits exactly one JSON line per result', () => {
    expect(runCli('--help', '')).toMatchObject({ status: 0, output: expect.stringContaining('mcp') });
    expect(runCli('validate_latex', '{"latex":"x"}')).toMatchObject({
      status: 0, output: { ok: true, normalizedLatex: 'x', display: 'inline' },
    });
    expect(runCli('render_formula_svg', '{"latex":"x","maxWidth":320}')).toMatchObject({
      status: 0, output: { ok: true, width: expect.any(Number), svg: expect.stringContaining('data:font/woff2;base64,') },
    });
    expect(runCli('analyze_numbering', '{"formulas":[],"references":[{"targetId":"none"}]}')).toMatchObject({
      status: 0, output: { ok: true, entries: [], references: [{ status: 'missing' }] },
    });
  }, 10_000);

  it('returns status 2 for invalid input, LaTeX, unknown commands and body/resource limits', () => {
    expect(runCli('validate_latex', 'not JSON')).toMatchObject({ status: 2, output: { error: { code: 'INVALID_INPUT' } } });
    expect(runCli('validate_latex', Buffer.from([0xff]))).toMatchObject({
      status: 2, output: { error: { code: 'INVALID_INPUT' } },
    });
    expect(runCli('validate_latex', '{"latex":"\\\\badCommand"}')).toMatchObject({
      status: 2, output: { error: { code: 'INVALID_LATEX' } },
    });
    expect(runCli('read_file', '{}')).toMatchObject({
      status: 2, output: { error: { code: 'INVALID_INPUT' } },
    });
    expect(runCli('validate_latex', ' '.repeat(FRAME_BYTES + 1))).toMatchObject({
      status: 2, output: { error: { code: 'LIMIT_EXCEEDED' } },
    });
  }, 10_000);
});

describe('built MCP process', () => {
  it('negotiates the protocol, lists its three schemas and returns both forms of each result', async () => {
    const frames = await runMcp([
      message('ping', 'before'), message('tools/list', 'notReady'), handshake, message('tools/list', 'list'),
      call('v', 'validate_latex', { latex: 'x' }),
      call('s', 'render_formula_svg', { latex: 'x' }),
      call(3, 'analyze_numbering', { formulas: [{ id: 'fx_ab12', latex: 'x', display: 'block' }] }),
    ]);
    expect(replyTo(frames, 'before')).toMatchObject({ result: {} });
    expect(replyTo(frames, 'notReady')).toMatchObject({ error: { code: -32600 } });
    expect(replyTo(frames, 'init')).toMatchObject({
      result: { protocolVersion: version, capabilities: { tools: {} }, serverInfo: { name: 'formulax-ai', version: '0.1.0' } },
    });
    expect(replyTo(frames, 'list')).toMatchObject({
      result: { tools: [
        { name: 'validate_latex', inputSchema: { type: 'object', required: ['latex'], additionalProperties: false } },
        { name: 'render_formula_svg', inputSchema: { type: 'object', properties: { maxWidth: { minimum: 16, maximum: 4096 } } } },
        { name: 'analyze_numbering', inputSchema: { required: ['formulas'], properties: { formulas: { maxItems: 256 } } } },
      ] },
    });
    expect(payload(replyTo(frames, 'v'))).toMatchObject({ ok: true, normalizedLatex: 'x' });
    expect(payload(replyTo(frames, 's'))).toMatchObject({ ok: true, svg: expect.stringContaining('<svg ') });
    expect(payload(replyTo(frames, 3))).toMatchObject({ ok: true, entries: [{ id: 'fx_ab12', primary: { text: '(1)' } }] });
    expect(frames).toHaveLength(7);
  }, 10_000);

  it('distinguishes request errors, tool errors and notifications before recovering', async () => {
    const frames = await runMcp([
      '{"jsonrpc":"2.0","id":null,"method":"ping"}\n',
      message('initialize', 1, { protocolVersion: version }),
      handshake, message('initialize', 2), message('tools/list', 3, { cursor: 'invalid' }),
      call('missing', 'not_a_tool'), message('unknown_method', 'unknown'),
      message('tools/call', 'malformed', {}), message('tools/call'), message('notifications/initialized'),
      call('badArgs', 'validate_latex', { latex: 1 }), call('badLatex', 'validate_latex', { latex: '\\badCommand' }),
      call('recovered', 'validate_latex', { latex: 'a' }),
    ]);
    expect(frames[0]).toMatchObject({ error: { code: -32600 } });
    expect(frames[0]).not.toHaveProperty('id');
    for (const id of [1, 3, 'missing', 'malformed']) expect(replyTo(frames, id)).toMatchObject({ error: { code: -32602 } });
    expect(replyTo(frames, 2)).toMatchObject({ error: { code: -32600 } });
    expect(replyTo(frames, 'unknown')).toMatchObject({ error: { code: -32601 } });
    expect(replyTo(frames, 'badArgs')).toMatchObject({ result: { isError: true } });
    expect(payload(replyTo(frames, 'badArgs'))).toMatchObject({ error: { code: 'INVALID_INPUT' } });
    expect(payload(replyTo(frames, 'badLatex'))).toMatchObject({ error: { code: 'INVALID_LATEX' } });
    expect(payload(replyTo(frames, 'recovered'))).toMatchObject({ ok: true, normalizedLatex: 'a' });
    expect(frames).toHaveLength(11);
  }, 10_000);

  it('handles CRLF, exact frame limits, malformed UTF-8, malformed JSON and oversized-frame recovery', async () => {
    const ping = message('ping', 'atLimit').trimEnd();
    const utf8 = Buffer.from(call('名', 'validate_latex', { latex: 'x' }));
    const chinese = utf8.indexOf(Buffer.from('名'));
    const frames = await runMcp([
      ' '.repeat(FRAME_BYTES - ping.length) + ping + '\r', '\n',
      '{"bad"\n', Buffer.from([0xc3, 0x0a]), '[]\n',
      ' '.repeat(FRAME_BYTES + 8), 'discarded\n',
      handshake, utf8.subarray(0, chinese + 1), utf8.subarray(chinese + 1),
      message('ping', 'last'), '{"unterminated"',
    ]);
    expect(replyTo(frames, 'atLimit')).toMatchObject({ result: {} });
    expect(replyTo(frames, 'last')).toMatchObject({ result: {} });
    expect(payload(replyTo(frames, '名'))).toMatchObject({ normalizedLatex: 'x' });
    const protocolErrors = frames.filter(frame => frame.id === undefined).map(frame => frame.error?.code);
    expect(protocolErrors).toEqual([-32700, -32700, -32600, -32000, -32700]);
  }, 10_000);

  it('times out an active calculation and accepts later queued work', async () => {
    const frames = await runMcp([
      handshake, call('slow', 'validate_latex', { latex: 'slowTest' }), call('done', 'validate_latex', { latex: 'y' }),
    ], ['--import', delayWorker]);
    expect(payload(replyTo(frames, 'slow'))).toMatchObject({ error: { code: 'TIMEOUT' } });
    expect(payload(replyTo(frames, 'done'))).toMatchObject({ ok: true, normalizedLatex: 'y' });
  }, 10_000);

  it('cancels queued and active calculations, rejects a full queue, and drains at EOF', async () => {
    const pending = Array.from({ length: 8 }, (_, index) => call(index, 'validate_latex', { latex: 'x' }));
    const frames = await runMcp([
      handshake, call('active', 'validate_latex', { latex: 'slowTest' }), ...pending,
      call('overflow', 'validate_latex', { latex: 'z' }),
      message('notifications/cancelled', undefined, { requestId: 0 }),
      message('notifications/cancelled', undefined, { requestId: 'active' }),
      message('ping', 'good'),
    ], ['--import', delayWorker]);
    expect(replyTo(frames, 'active')).toBeUndefined();
    expect(replyTo(frames, 0)).toBeUndefined();
    expect(payload(replyTo(frames, 'overflow'))).toMatchObject({ error: { code: 'LIMIT_EXCEEDED' } });
    expect(replyTo(frames, 'good')).toMatchObject({ result: {} });
    for (let id = 1; id < 8; id++) expect(payload(replyTo(frames, id))).toMatchObject({ ok: true, normalizedLatex: 'x' });
  }, 10_000);
});
