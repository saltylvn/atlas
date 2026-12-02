// A small in-memory memo with a time limit, held per server instance.
//
// For a read that is large, changes rarely and is asked for again within minutes (the cleaned
// postings behind the Market tabs). It is not a shared cache: another instance reads for itself,
// and what is held is gone when the instance stops. That is the point: nothing to invalidate
// across machines, and nothing stored anywhere new.
//
// Callers that ask at the same time share one read. A read that fails is not kept.

export interface TtlMemo<T> {
  /** The held value for a key, or `load()` when there is none or it is older than the limit. */
  get(key: string, load: () => Promise<T>, now?: number): Promise<T>;
  /** Drops every key that starts with `prefix`, or everything. */
  forget(prefix?: string): void;
  size(): number;
}

export function ttlMemo<T>(ttlMs: number, maxKeys = 20): TtlMemo<T> {
  const held = new Map<string, { at: number; value: Promise<T> }>();
  return {
    get(key, load, now = Date.now()) {
      const hit = held.get(key);
      if (hit && now - hit.at < ttlMs) return hit.value;
      const value = load();
      held.delete(key);
      held.set(key, { at: now, value });
      // A failed read is not kept: the next caller tries again.
      value.catch(() => {
        if (held.get(key)?.value === value) held.delete(key);
      });
      // Oldest first out, so the memo cannot grow without limit.
      while (held.size > maxKeys) held.delete(held.keys().next().value as string);
      return value;
    },
    forget(prefix) {
      if (prefix === undefined) return held.clear();
      for (const k of [...held.keys()]) if (k.startsWith(prefix)) held.delete(k);
    },
    size: () => held.size,
  };
}
