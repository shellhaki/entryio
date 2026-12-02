"use client";

import { use } from "react";

const cache = new Map<string, Promise<unknown>>();

export function useQuery<T>(key: string, run: () => Promise<T>): T {
  let p = cache.get(key);
  if (!p) {
    p = run().then(
      (v) => v,
      (e: unknown) => {
        cache.delete(key);
        throw e;
      }
    );
    cache.set(key, p);
  }
  return use(p as Promise<T>);
}

export function invalidate(prefix: string): void {
  for (const k of [...cache.keys()]) {
    if (k.startsWith(prefix)) cache.delete(k);
  }
}
