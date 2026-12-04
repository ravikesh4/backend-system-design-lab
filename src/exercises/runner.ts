import { HARNESS, type RunResult, type TestResult } from './harness';

const WORKER_SRC = `${HARNESS}
self.onmessage = async (e) => {
  try {
    const out = await __run(e.data.code, e.data.tests, (ev) => self.postMessage(ev));
    self.postMessage({ type: 'done', out });
  } catch (err) {
    self.postMessage({ type: 'done', out: { error: String(err), results: [], logs: [] } });
  }
};`;

let workerUrl: string | null = null;

/**
 * Runs the user's code and the tests in a Web Worker, so an infinite loop cannot freeze the page.
 * The worker is stopped after `limitMs`; results that finished before that are kept.
 */
export function runInWorker(code: string, tests: string, limitMs = 6000): Promise<RunResult> {
  workerUrl ??= URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
  return new Promise((resolve) => {
    const worker = new Worker(workerUrl!);
    const t0 = performance.now();
    const results: TestResult[] = [];
    let logs: string[] = [];
    let running = '';
    const finish = (r: Omit<RunResult, 'ms'>) => {
      clearTimeout(timer);
      worker.terminate();
      resolve({ ...r, ms: Math.round(performance.now() - t0) });
    };
    const timer = setTimeout(
      () =>
        finish({
          results,
          logs,
          timedOut: running || '(loading your code)',
          error: `Stopped after ${limitMs / 1000} s${running ? ` while running “${running}”` : ''}. Look for an infinite loop or an approach that is too slow.`,
        }),
      limitMs,
    );
    worker.onmessage = (e: MessageEvent) => {
      const m = e.data;
      if (m.type === 'start') running = m.name;
      else if (m.type === 'result') {
        results.push(m.result);
        logs = m.logs;
        running = '';
      } else if (m.type === 'done') finish(m.out);
    };
    worker.onerror = (e) => {
      e.preventDefault();
      finish({ results, logs, error: e.message || 'The worker failed to start.' });
    };
    worker.postMessage({ code, tests });
  });
}
