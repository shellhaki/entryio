"use client";

import { useSyncExternalStore } from "react";
import { API_URL } from "./api";

const KEY = "entryio_token";
const listeners = new Set<() => void>();

function getSnapshot(): string | null {
  return localStorage.getItem(KEY);
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function setStoredToken(t: string | null): void {
  if (t) localStorage.setItem(KEY, t);
  else localStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}

export function useSession() {
  const token = useSyncExternalStore(subscribe, getSnapshot, () => null);
  return { token, setToken: setStoredToken };
}

/** Clear the local session; best-effort server logout (failures ignored). */
export async function signOut(): Promise<void> {
  const token = localStorage.getItem(KEY);
  if (token) {
    try {
      await fetch(`${API_URL}/v1/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // Best effort: a failed logout must never keep the user signed in.
    }
  }
  setStoredToken(null);
}
