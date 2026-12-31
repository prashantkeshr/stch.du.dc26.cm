// Sends slow work to a background thread, so the page keeps answering while it runs.
import { TASKS, type Task } from './tasks';

interface Waiting { done: (out: never) => void; fail: (e: Error) => void; here: () => void }
let worker: Worker | null = null;
let count = 0;
const waiting = new Map<number, Waiting>();

function start(): Worker {
  const made = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  made.onmessage = (e: MessageEvent<{ id: number; out?: unknown; error?: string }>) => {
    const job = waiting.get(e.data.id);
    waiting.delete(e.data.id);
    if (e.data.error) job?.fail(new Error(e.data.error));
    else job?.done(e.data.out as never);
  };
  // A worker that cannot start must not lose the work: it is done in the page instead.
  made.onerror = () => {
    worker = null;
    const left = [...waiting.values()];
    waiting.clear();
    left.forEach((job) => job.here());
  };
  return made;
}

export function run<K extends Task>(task: K, ...args: Parameters<(typeof TASKS)[K]>): Promise<ReturnType<(typeof TASKS)[K]>> {
  type Out = ReturnType<(typeof TASKS)[K]>;
  return new Promise<Out>((done, fail) => {
    const here = () => { try { done((TASKS[task] as (...a: unknown[]) => Out)(...args)); } catch (e) { fail(e as Error); } };
    if (typeof Worker === 'undefined') return here();
    worker ??= start();
    const id = ++count;
    waiting.set(id, { done: done as (out: never) => void, fail, here });
    worker.postMessage({ id, task, args });
  });
}

/** For previews: one job at a time, and of those that arrive meanwhile only the newest. */
export function latestOnly() {
  let busy = false, next: (() => Promise<void>) | null = null;
  const go = (job: () => Promise<void>) => {
    if (busy) { next = job; return; }
    busy = true;
    void job().finally(() => {
      busy = false;
      const waitingJob = next;
      next = null;
      if (waitingJob) go(waitingJob);
    });
  };
  return go;
}
