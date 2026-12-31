import { stdin, stdout } from 'node:process';
import type { Readable, Writable } from 'node:stream';
import { version } from '../package.json';
import { failure, isJsonObject, RESPONSE_BYTES } from './contracts';
import { stdioFrames } from './framing';
import { fitsJson, parseJson } from './json';
import { QUEUE_LIMIT, WorkerQueue } from './queue';
import type { ToolResult } from './tools';
import { descriptions, isToolName } from './tools';

const PROTOCOL_VERSION = '2025-11-25';
const JSON_RPC = '2.0';
type RpcId = string | number;

function requestId(value: unknown): value is RpcId {
  return typeof value === 'string' || (typeof value === 'number' && Number.isSafeInteger(value));
}

function rpcError(code: number, message: string, id?: RpcId) {
  return { jsonrpc: JSON_RPC, ...(id === undefined ? {} : { id }), error: { code, message } };
}

function reply(id: RpcId, result: object) {
  return { jsonrpc: JSON_RPC, id, result };
}

function toolReply(id: RpcId, payload: ToolResult) {
  const content = [{ type: 'text', text: JSON.stringify(payload) }];
  return reply(id, payload.ok ? { content, structuredContent: payload } : { content, isError: true });
}

function canInitialize(params: Record<string, unknown> | undefined): boolean {
  return params !== undefined && typeof params.protocolVersion === 'string'
    && isJsonObject(params.capabilities) && isJsonObject(params.clientInfo)
    && typeof params.clientInfo.name === 'string' && typeof params.clientInfo.version === 'string';
}

export async function serveMcp(input: Readable = stdin, output: Writable = stdout): Promise<void> {
  let state: 'new' | 'initializing' | 'ready' = 'new';
  let outputFailed = false;
  const jobs = new WorkerQueue();
  const inFlight = new Map<RpcId, Promise<void>>();

  function failOutput() {
    outputFailed = true;
    for (const id of inFlight.keys()) jobs.cancel(id);
    input.destroy();
  }

  function send(message: object): Promise<void> {
    if (outputFailed) return Promise.resolve();
    return new Promise(resolve => output.write(JSON.stringify(message) + '\n', (error) => {
      if (error) failOutput();
      resolve();
    }));
  }

  function handle(message: unknown): Promise<void> | undefined {
    if (!isJsonObject(message)) return send(rpcError(-32600, 'Invalid request.'));
    const id = requestId(message.id) ? message.id : undefined;
    if (message.jsonrpc !== JSON_RPC || (Object.hasOwn(message, 'id') && id === undefined)) {
      return send(rpcError(-32600, 'Invalid request.', id));
    }
    if (typeof message.method !== 'string') {
      // The server does not initiate requests. An unsolicited response has no waiting caller.
      if (id !== undefined && (isJsonObject(message.result) || isJsonObject(message.error))) return;
      return send(rpcError(-32600, 'Invalid request.', id));
    }

    const method = message.method;
    const params = isJsonObject(message.params) ? message.params : undefined;
    const invalidParams = Object.hasOwn(message, 'params') && (params === undefined
      || (Object.hasOwn(params, '_meta') && !isJsonObject(params._meta)));
    if (id === undefined) {
      if (invalidParams) return;
      if (method === 'notifications/initialized' && state === 'initializing') state = 'ready';
      if (method === 'notifications/cancelled' && state === 'ready' && params && requestId(params.requestId)
        && (!Object.hasOwn(params, 'reason') || typeof params.reason === 'string')) {
        jobs.cancel(params.requestId);
      }
      return;
    }

    if (inFlight.has(id) || method.startsWith('notifications/')) {
      return send(rpcError(-32600, 'Invalid request.', id));
    }
    if (invalidParams) return send(rpcError(-32602, 'Invalid parameters.', id));

    if (method === 'ping') return send(reply(id, {}));
    if (method === 'initialize') {
      if (state !== 'new') return send(rpcError(-32600, 'Session already initialized.', id));
      if (!canInitialize(params)) return send(rpcError(-32602, 'Invalid initialization parameters.', id));
      state = 'initializing';
      return send(reply(id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name: 'formulax-ai', version },
      }));
    }
    if (method !== 'tools/list' && method !== 'tools/call') {
      return send(rpcError(-32601, 'Method not found.', id));
    }
    if (state !== 'ready') return send(rpcError(-32600, 'Session is not ready.', id));
    if (method === 'tools/list') {
      if (params && Object.hasOwn(params, 'cursor')) return send(rpcError(-32602, 'Invalid cursor.', id));
      return send(reply(id, { tools: descriptions }));
    }

    if (typeof params?.name !== 'string' || Object.hasOwn(params, 'task')) {
      return send(rpcError(-32602, 'Invalid tool parameters.', id));
    }
    const name = params.name;
    if (!isToolName(name)) return send(rpcError(-32602, 'Unknown tool.', id));
    if (inFlight.size >= QUEUE_LIMIT + 1) return send(toolReply(id, failure('LIMIT_EXCEEDED')));
    const work = jobs.submit(id, { name, input: params.arguments }).then(async (result) => {
      if (!result) return;
      const response = toolReply(id, result);
      await send(fitsJson(response, RESPONSE_BYTES) ? response : toolReply(id, failure('LIMIT_EXCEEDED')));
    }).catch(async () => {
      await send(rpcError(-32603, 'Internal error.', id));
    }).finally(() => {
      inFlight.delete(id);
    });
    inFlight.set(id, work);
  }

  output.on('error', failOutput);
  try {
    for await (const frame of stdioFrames(input)) {
      if (frame.kind === 'overflow') {
        await send(rpcError(-32000, 'LIMIT_EXCEEDED'));
      } else if (frame.kind === 'incomplete') {
        await send(rpcError(-32700, 'Parse error.'));
      } else {
        let message: unknown;
        try {
          message = parseJson(frame.bytes);
        } catch {
          await send(rpcError(-32700, 'Parse error.'));
          continue;
        }
        await handle(message);
      }
    }
  } catch {
    if (!outputFailed) await send(rpcError(-32603, 'Internal error.'));
  } finally {
    await Promise.allSettled(inFlight.values());
    output.off('error', failOutput);
  }
}
