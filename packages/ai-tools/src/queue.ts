import { Worker } from 'node:worker_threads';
import { failure } from './contracts';
import type { ToolName, ToolResult } from './tools';

export const QUEUE_LIMIT = 8;
const EXECUTION_MS = 3000;

export interface ToolWork {
  readonly name: ToolName;
  readonly input: unknown;
}

type RequestId = string | number;

interface Job extends ToolWork {
  readonly id: RequestId;
  readonly resolve: (result: ToolResult | undefined) => void;
}

interface ActiveJob {
  readonly id: RequestId;
  readonly finish: (result: ToolResult | undefined) => void;
}

export class WorkerQueue {
  readonly #pending: Job[] = [];
  #active: ActiveJob | undefined;

  submit(id: RequestId, work: ToolWork): Promise<ToolResult | undefined> {
    if (this.#pending.length >= QUEUE_LIMIT) return Promise.resolve(failure('LIMIT_EXCEEDED'));
    return new Promise(resolve => {
      this.#pending.push({ ...work, id, resolve });
      this.#startNext();
    });
  }

  cancel(id: RequestId): void {
    const next = this.#pending.findIndex(job => job.id === id);
    if (next !== -1) {
      this.#pending.splice(next, 1)[0].resolve(undefined);
    } else if (this.#active?.id === id) {
      this.#active.finish(undefined);
    }
  }

  #startNext(): void {
    if (this.#active) return;
    const job = this.#pending.shift();
    if (!job) return;

    let worker: Worker;
    try {
      worker = new Worker(new URL('./worker.js', import.meta.url), {
        workerData: { name: job.name, input: job.input },
        resourceLimits: { maxOldGenerationSizeMb: 96, stackSizeMb: 4 },
        stdout: true,
        stderr: true,
      });
    } catch {
      job.resolve(failure('INTERNAL_ERROR'));
      this.#startNext();
      return;
    }

    worker.stdout.resume();
    worker.stderr.resume();
    let settled = false;
    const release = () => {
      this.#active = undefined;
      this.#startNext();
    };
    const finish = (result: ToolResult | undefined) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      job.resolve(result);
      void worker.terminate().then(release, release);
    };
    const timer = setTimeout(() => finish(failure('TIMEOUT')), EXECUTION_MS);
    this.#active = { id: job.id, finish };
    worker.once('message', (result: ToolResult) => finish(result));
    worker.once('messageerror', () => finish(failure('INTERNAL_ERROR')));
    worker.once('error', (error: NodeJS.ErrnoException) =>
      finish(failure(error.code === 'ERR_WORKER_OUT_OF_MEMORY' ? 'LIMIT_EXCEEDED' : 'INTERNAL_ERROR')));
    worker.once('exit', () => finish(failure('INTERNAL_ERROR')));
  }
}
