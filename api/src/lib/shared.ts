import type { users } from "@entryio/db";
import type { Db } from "@entryio/db";

export type Env = {
  Bindings: {
    DATABASE_URL: string;
    GITHUB_CLIENT_ID?: string;
    GITHUB_CLIENT_SECRET?: string;
    GOOGLE_CLIENT_ID?: string;
    GOOGLE_CLIENT_SECRET?: string;
    CONSOLE_URL?: string;
    RESEND_API_KEY: string;
    CONFIRMATION_FROM: string;
    EMAIL_QUEUE: Queue<{ waitlist_id: string; entry_id: string }>;
    JOIN_LIMIT: RateLimit;
    READ_LIMIT: RateLimit;
    LOGIN_LIMIT: RateLimit;
  };
  Variables: {
    db: Db;
    consoleUser: typeof users.$inferSelect;
  };
};

export function cursorEncode(createdAt: string, id: string): string {
  return btoa(JSON.stringify({ t: createdAt, id }))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function cursorDecode(cursor: string): { t: string; id: string } | null {
  try {
    const padded = cursor.replace(/-/g, "+").replace(/_/g, "/");
    const parsed = JSON.parse(atob(padded)) as { t?: unknown; id?: unknown };
    if (typeof parsed.t !== "string" || typeof parsed.id !== "string") return null;
    if (Number.isNaN(Date.parse(parsed.t))) return null;
    return { t: parsed.t, id: parsed.id };
  } catch {
    return null;
  }
}
