import { Hono } from "hono";
import { createRoute, z } from "@hono/zod-openapi";
import { and, desc, eq, lt, or } from "drizzle-orm";
import {
  apiError,
  entriesQuerySchema,
  joinBodySchema,
  zodToFields,
  type Field,
} from "@entryio/contracts";
import { apiKeys, entries, waitlists } from "@entryio/db";
import { sha256Hex } from "../lib/keys";
import { cursorDecode, cursorEncode, type Env } from "../lib/shared";

const errorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    fields: z.record(z.string()).optional(),
  }),
});

const joinResponse = z.object({ id: z.string(), status: z.enum(["joined", "already_joined"]) });

const entrySchema = z.object({
  id: z.string(),
  email: z.string(),
  data: z.record(z.unknown()),
  created_at: z.string(),
});

const entriesResponse = z.object({
  entries: z.array(entrySchema),
  next_cursor: z.string().nullable(),
});

const joinDoc = createRoute({
  method: "post",
  path: "/v1/waitlists/{id}/entries",
  request: {
    params: z.object({ id: z.string() }),
    body: { content: { "application/json": { schema: z.object({ email: z.string(), data: z.record(z.unknown()) }) } } },
  },
  responses: {
    200: { content: { "application/json": { schema: joinResponse } }, description: "Already joined" },
    201: { content: { "application/json": { schema: joinResponse } }, description: "Joined" },
    400: { content: { "application/json": { schema: errorSchema } }, description: "Invalid" },
    401: { content: { "application/json": { schema: errorSchema } }, description: "Bad key" },
    403: { content: { "application/json": { schema: errorSchema } }, description: "Forbidden" },
    429: { content: { "application/json": { schema: errorSchema } }, description: "Limited" },
  },
});

const readDoc = createRoute({
  method: "get",
  path: "/v1/waitlists/{id}/entries",
  request: { params: z.object({ id: z.string() }), query: entriesQuerySchema },
  responses: {
    200: { content: { "application/json": { schema: entriesResponse } }, description: "Entries" },
    400: { content: { "application/json": { schema: errorSchema } }, description: "Invalid" },
    401: { content: { "application/json": { schema: errorSchema } }, description: "Bad key" },
    403: { content: { "application/json": { schema: errorSchema } }, description: "Forbidden" },
    404: { content: { "application/json": { schema: errorSchema } }, description: "Missing" },
    429: { content: { "application/json": { schema: errorSchema } }, description: "Limited" },
  },
});

export const publicPaths = [joinDoc, readDoc];

type Db = Env["Variables"]["db"];
type KeyRow = { key: typeof apiKeys.$inferSelect; waitlist: typeof waitlists.$inferSelect };

async function loadKey(
  db: Db,
  raw: string | null,
  waitlistId: string,
  type: "publishable" | "secret"
): Promise<{ row: KeyRow } | { scope: "missing" | "wrong_scope" }> {
  if (!raw) return { scope: "missing" };
  const rows = await db
    .select({ key: apiKeys, waitlist: waitlists })
    .from(apiKeys)
    .innerJoin(waitlists, eq(apiKeys.waitlistId, waitlists.id))
    .where(eq(apiKeys.keyHash, await sha256Hex(raw)))
    .limit(1);
  const row = rows[0];
  if (!row || row.key.revokedAt) return { scope: "missing" };
  if (row.key.type !== type || row.key.waitlistId !== waitlistId) return { scope: "wrong_scope" };
  return { row: row as KeyRow };
}

function applyJoinCors(c: { header: (n: string, v: string) => void; req: { header: (n: string) => string | undefined } }, allowed: string[]) {
  const origin = c.req.header("Origin");
  if (!origin) return;
  if (allowed.length === 0) {
    c.header("Access-Control-Allow-Origin", "*");
  } else if (allowed.includes(origin)) {
    c.header("Access-Control-Allow-Origin", origin);
    c.header("Vary", "Origin");
  }
}

export async function pagedEntries(db: Db, waitlistId: string, limit: number, cursor?: string) {
  const decoded = cursor ? cursorDecode(cursor) : null;
  if (cursor && !decoded) return { status: 400 as const, body: apiError("validation_failed", "bad cursor") };
  const where = decoded
    ? and(
        eq(entries.waitlistId, waitlistId),
        or(
          lt(entries.createdAt, new Date(decoded.t)),
          and(eq(entries.createdAt, new Date(decoded.t)), lt(entries.id, decoded.id))
        )
      )
    : eq(entries.waitlistId, waitlistId);
  const rows = await db
    .select()
    .from(entries)
    .where(where)
    .orderBy(desc(entries.createdAt), desc(entries.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    status: 200 as const,
    body: {
      entries: page.map((r) => ({
        id: r.id,
        email: r.email,
        data: r.data as Record<string, unknown>,
        created_at: r.createdAt.toISOString(),
      })),
      next_cursor: rows.length > limit && last ? cursorEncode(last.createdAt.toISOString(), last.id) : null,
    },
  };
}

export const publicApp = new Hono<Env>();

publicApp.options("/v1/waitlists/:id/entries", async (c) => {
  const id = c.req.param("id");
  const origin = c.req.header("Origin");
  if (origin) {
    try {
      const db = c.get("db");
      const wl = await db.select().from(waitlists).where(eq(waitlists.id, id)).limit(1);
      const allowed = (wl[0]?.allowedOrigins ?? []) as string[];
      if (wl[0] && (allowed.length === 0 || allowed.includes(origin))) {
        c.header("Access-Control-Allow-Origin", allowed.length === 0 ? "*" : origin);
        if (allowed.length > 0) c.header("Vary", "Origin");
        c.header("Access-Control-Allow-Methods", "POST, OPTIONS");
        c.header("Access-Control-Allow-Headers", "Content-Type, X-API-Key");
        c.header("Access-Control-Max-Age", "86400");
      }
    } catch {
      // Preflight must never fail the actual request; fall through headerless.
    }
  }
  return c.body(null, 204);
});

publicApp.post("/v1/waitlists/:id/entries", async (c) => {
  const id = c.req.param("id");
  const db = c.get("db");
  const rawKey = c.req.header("X-API-Key") ?? null;
  const loaded = await loadKey(db, rawKey, id, "publishable");
  if ("scope" in loaded) {
    if (loaded.scope === "wrong_scope") {
      return c.json(apiError("wrong_scope", "key is not a publishable key for this waitlist"), 403);
    }
    return c.json(apiError("invalid_key", "missing, unknown or revoked key"), 401);
  }
  const row = loaded.row;
  const keyHash = await sha256Hex(rawKey ?? "");
  const ip = c.req.header("cf-connecting-ip") ?? "unknown";
  const limited = await c.env.JOIN_LIMIT.limit({ key: `${keyHash}:${ip}` });
  if (!limited.success) return c.json(apiError("rate_limited", "slow down"), 429, { "Retry-After": "60" });
  const wlLimited = await c.env.JOIN_LIMIT.limit({ key: `waitlist:${id}` });
  if (!wlLimited.success) return c.json(apiError("rate_limited", "slow down"), 429, { "Retry-After": "60" });

  const origin = c.req.header("Origin");
  if (origin && row.waitlist.allowedOrigins.length > 0 && !row.waitlist.allowedOrigins.includes(origin)) {
    return c.json(apiError("origin_not_allowed", "origin not allowed"), 403);
  }

  let rawText: string;
  try {
    rawText = await c.req.text();
  } catch {
    return c.json(apiError("validation_failed", "body must be json"), 400);
  }
  if (new TextEncoder().encode(rawText).length > 16384) {
    return c.json(apiError("validation_failed", "body too large"), 400);
  }
  let body: unknown;
  try {
    body = rawText ? (JSON.parse(rawText) as unknown) : null;
  } catch {
    return c.json(apiError("validation_failed", "body must be json"), 400);
  }
  const parsed = body as { data?: unknown };
  if (
    parsed &&
    typeof parsed === "object" &&
    parsed.data &&
    typeof parsed.data === "object" &&
    (parsed.data as Record<string, unknown>).website
  ) {
    applyJoinCors(c, row.waitlist.allowedOrigins as string[]);
    return c.json({ id: crypto.randomUUID(), status: "joined" }, 201);
  }
  const schema = joinBodySchema((row.waitlist.fields as Field[]) ?? []);
  const valid = schema.safeParse(body);
  if (!valid.success) {
    return c.json(apiError("validation_failed", "body fails the waitlist schema", zodToFields(valid.error)), 400);
  }
  if (JSON.stringify(valid.data.data).length > 8192) {
    return c.json(apiError("validation_failed", "data over 8kb"), 400);
  }
  try {
    const created = await db
      .insert(entries)
      .values({ waitlistId: id, email: valid.data.email, data: valid.data.data })
      .returning({ id: entries.id });
    const entryId = created[0]?.id;
    if (entryId && (row.waitlist.confirmationEmail as { enabled?: boolean } | null)?.enabled) {
      try {
        await c.env.EMAIL_QUEUE.send({ waitlist_id: id, entry_id: entryId });
      } catch (e) {
        // Join already succeeded; a queue outage must not turn it into a
        // client-visible failure. The entry exists without a queued email.
        console.error("queue send failed", e);
      }
    }
    applyJoinCors(c, row.waitlist.allowedOrigins as string[]);
    return c.json({ id: entryId ?? crypto.randomUUID(), status: "joined" }, 201);
  } catch (e) {
    const code = (e as { code?: string }).code ?? "";
    const message = e instanceof Error ? e.message : "";
    if (code === "23505" || message.includes("unique")) {
      const existing = await db
        .select({ id: entries.id })
        .from(entries)
        .where(and(eq(entries.waitlistId, id), eq(entries.email, valid.data.email)))
        .limit(1);
      applyJoinCors(c, row.waitlist.allowedOrigins as string[]);
      return c.json({ id: existing[0]?.id ?? "", status: "already_joined" }, 200);
    }
    throw e;
  }
});

publicApp.get("/v1/waitlists/:id/entries", async (c) => {
  // Secret-key route: never emit CORS headers so browsers cannot call it.
  const id = c.req.param("id");
  const db = c.get("db");
  const rawKey = c.req.header("X-API-Key") ?? null;
  const loaded = await loadKey(db, rawKey, id, "secret");
  if ("scope" in loaded) {
    const exists = await db.select({ id: waitlists.id }).from(waitlists).where(eq(waitlists.id, id)).limit(1);
    if (!exists[0]) return c.json(apiError("not_found", "unknown waitlist"), 404);
    if (loaded.scope === "wrong_scope") {
      return c.json(apiError("wrong_scope", "key is not a secret key for this waitlist"), 403);
    }
    return c.json(apiError("invalid_key", "missing, unknown or revoked key"), 401);
  }
  const keyHash = await sha256Hex(rawKey ?? "");
  const limited = await c.env.READ_LIMIT.limit({ key: `secret:${keyHash}` });
  if (!limited.success) return c.json(apiError("rate_limited", "slow down"), 429, { "Retry-After": "60" });
  const query = entriesQuerySchema.safeParse(c.req.query());
  if (!query.success) {
    return c.json(apiError("validation_failed", "bad query", zodToFields(query.error)), 400);
  }
  const result = await pagedEntries(db, id, query.data.limit, query.data.cursor);
  return c.json(result.body, result.status);
});
