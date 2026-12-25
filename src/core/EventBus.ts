type Handler<T> = (payload: T) => void;

/** Event bus có kiểu: các hệ thống báo tin cho nhau mà không cần import lẫn nhau. */
export class EventBus<M extends object> {
  private readonly map = new Map<keyof M, Set<Handler<never>>>();
  on<K extends keyof M>(type: K, fn: Handler<M[K]>): () => void {
    let set = this.map.get(type);
    if (!set) this.map.set(type, (set = new Set()));
    set.add(fn as Handler<never>);
    return () => set.delete(fn as Handler<never>);
  }
  emit<K extends keyof M>(type: K, payload: M[K]): void {
    const set = this.map.get(type);
    if (set) for (const fn of set) (fn as Handler<M[K]>)(payload);
  }
}
