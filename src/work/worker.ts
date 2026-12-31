import { TASKS, type Task } from './tasks';

self.onmessage = (e: MessageEvent<{ id: number; task: Task; args: unknown[] }>) => {
  const { id, task, args } = e.data;
  try {
    self.postMessage({ id, out: (TASKS[task] as (...a: unknown[]) => unknown)(...args) });
  } catch (err) {
    self.postMessage({ id, error: (err as Error).message });
  }
};
