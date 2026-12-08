// Pool de workers de génération (requêtes asynchrones avec promesses).
import type { WorkerRequest, WorkerResult } from './terrainBuild';

type Pending = { resolve: (r: WorkerResult) => void };
type Req = WorkerRequest extends infer R ? (R extends { id: number } ? Omit<R, 'id'> : never) : never;

export class WorkerPool {
  private workers: Worker[] = [];
  private load: number[] = [];
  private pending = new Map<number, Pending & { w: number }>();
  private nextId = 1;

  constructor(seed: number, count = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 1))) {
    for (let i = 0; i < count; i++) {
      const w = new Worker(new URL('./chunkWorker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<WorkerResult>) => {
        const p = this.pending.get(e.data.id);
        if (!p) return;
        this.pending.delete(e.data.id);
        this.load[p.w]--;
        p.resolve(e.data);
      };
      w.postMessage({ type: 'init', seed } satisfies WorkerRequest);
      this.workers.push(w);
      this.load.push(0);
    }
  }

  get busy(): number { return this.pending.size; }
  get size(): number { return this.workers.length; }

  request<T extends WorkerResult>(req: Req): Promise<T> {
    let best = 0;
    for (let i = 1; i < this.workers.length; i++) if (this.load[i] < this.load[best]) best = i;
    const id = this.nextId++;
    this.load[best]++;
    return new Promise<T>((resolve) => {
      this.pending.set(id, { resolve: resolve as (r: WorkerResult) => void, w: best });
      this.workers[best].postMessage({ ...req, id });
    });
  }

  dispose(): void {
    for (const w of this.workers) w.terminate();
    this.workers = [];
    this.pending.clear();
  }
}
