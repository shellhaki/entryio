import { eq } from "drizzle-orm";
import {
  SESSION_TTL_MS,
  newSessionToken,
  sessionPrefix,
  sha256Hex,
} from "@entryio/contracts";
import { sessions, users, type Db } from "@entryio/db";

export async function userFromSessionToken(db: Db, token: string) {
  const tokenHash = await sha256Hex(token);
  const rows = await db
    .select({ user: users, expiresAt: sessions.expiresAt })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(eq(sessions.tokenHash, tokenHash))
    .limit(1);
  const row = rows[0];
  if (!row || row.expiresAt <= new Date()) return null;
  return row.user;
}

export async function createSession(db: Db, userId: string): Promise<string> {
  const token = newSessionToken();
  await db.insert(sessions).values({
    tokenHash: await sha256Hex(token),
    userId,
    prefix: sessionPrefix(token),
    expiresAt: new Date(Date.now() + SESSION_TTL_MS),
  });
  return token;
}

export async function revokeSession(db: Db, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, await sha256Hex(token)));
}

export function bearerToken(header: string | null | undefined): string | null {
  if (!header || !header.toLowerCase().startsWith("bearer ")) return null;
  return header.slice(7);
}
