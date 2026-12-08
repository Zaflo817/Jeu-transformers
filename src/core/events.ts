// Bus d'événements typé : le gameplay émet, l'audio / les VFX / l'UI écoutent.
export class EventBus<E extends Record<string, unknown>> {
  private map = new Map<keyof E, Set<(p: never) => void>>();
  on<K extends keyof E>(k: K, fn: (p: E[K]) => void): () => void {
    let s = this.map.get(k);
    if (!s) this.map.set(k, (s = new Set()));
    s.add(fn as (p: never) => void);
    return () => s!.delete(fn as (p: never) => void);
  }
  emit<K extends keyof E>(k: K, p: E[K]): void {
    const s = this.map.get(k);
    if (s) for (const fn of s) (fn as (p: E[K]) => void)(p);
  }
  clear(): void { this.map.clear(); }
}
