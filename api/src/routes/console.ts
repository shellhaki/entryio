import { Hono } from "hono";
import { createRoute, z } from "@hono/zod-openapi";
import { and, desc, eq } from "drizzle-orm";
import {
  apiError,
  createWaitlistSchema,
  entriesQuerySchema,
  updateWaitlistSchema,
  zodToFields,
  type Field,
} from "@entryio/contracts";
import { apiKeys, waitlists } from "@entryio/db";
import { issueKey, publicId, type KeyType } from "../lib/keys";
import { bearerToken, userFromSessionToken } from "../lib/session";
import { pagedEntries } from "./public";
import type { Env } from "../lib/shared";

const errorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    fields: z.record(z.string()).optional(),
  }),
});

const waitlistSchema = z.object({
  id: z.string(),
  name: z.string(),
  fields: z.array(z.unknown()),
  allowed_origins: z.array(z.string()),
  confirmation_email: z.unknown().nullable(),
  created_at: z.string(),
});

const keyReveal = z.object({ id: z.string(), type: z.string(), key: z.string(), prefix: z.string() });

const entrySchema = z.object({
  id: z.string(),
  email: z.string(),
  data: z.record(z.unknown()),
  created_at: z.string(),
});

export const consolePaths = [
  createRoute({
    method: "get",
    path: "/v1/console/waitlists",
    responses: {
      200: { content: { "application/json": { schema: z.object({ waitlists: z.array(waitlistSchema) }) } }, description: "Mine" },
      401: { content: { "application/json": { schema: errorSchema } }, description: "Bad session" },
    },
  }),
  createRoute({
    method: "post",
    path: "/v1/console/waitlists",
    request: { body: { content: { "application/json": { schema: createWaitlistSchema } } } },
    responses: {
      201: {
        content: {
          "application/json": {
            schema: z.object({ waitlist: waitlistSchema, publishable_key: keyReveal, secret_key: keyReveal }),
          },
        },
        description: "Created",
      },
      400: { content: { "application/json": { schema: errorSchema } }, description: "Invalid" },
      401: { content: { "application/json": { schema: errorSchema } }, description: "Bad session" },
    },
  }),
  createRoute({
    method: "patch",
    path: "/v1/console/waitlists/{id}",
    request: {
      params: z.object({ id: z.string() }),
      body: { content: { "application/json": { schema: updateWaitlistSchema } } },
    },
    responses: {
      200: { content: { "application/json": { schema: z.object({ waitlist: waitlistSchema }) } }, description: "Updated" },
      400: { content: { "application/json": { schema: errorSchema } }, description: "Invalid" },
      401: { content: { "application/json": { schema: errorSchema } }, description: "Bad session" },
      404: { content: { "application/json": { schema: errorSchema } }, description: "Missing" },
    },
  }),
  createRoute({
    method: "get",
    path: "/v1/console/waitlists/{id}/entries",
    request: { params: z.object({ id: z.string() }), query: entriesQuerySchema },
    responses: {
      200: {
        content: {
          "application/json": {
            schema: z.object({ entries: z.array(entrySchema), next_cursor: z.string().nullable() }),
          },
        },
        description: "Entries",
      },
      400: { content: { "application/json": { schema: errorSchema } }, description: "Invalid" },
      401: { content: { "application/json": { schema: errorSchema } }, description: "Bad session" },
      404: { content: { "application/json": { schema: errorSchema } }, description: "Missing" },
    },
  }),
  createRoute({
    method: "get",
    path: "/v1/console/waitlists/{id}/keys",
    request: { params: z.object({ id: z.string() }) },
    responses: {
      200: {
        content: {
          "application/json": {
            schema: z.object({
              keys: z.array(
                z.object({
                  id: z.string(),
                  type: z.enum(["publishable", "secret"]),
                  prefix: z.string(),
                  revoked: z.boolean(),
                  created_at: z.string(),
                })
              ),
            }),
          },
        },
        description: "Keys",
      },
      401: { content: { "application/json": { schema: errorSchema } }, description: "Bad session" },
      404: { content: { "application/json": { schema: errorSchema } }, description: "Missing" },
    },
  }),
  createRoute({
    method: "post",
    path: "/v1/console/waitlists/{id}/keys",
    request: {
      params: z.object({ id: z.string() }),
      body: { content: { "application/json": { schema: z.object({ type: z.enum(["publishable", "secret"]) }) } } },
    },
    responses: {
      201: { content: { "application/json": { schema: z.object({ key: keyReveal }) } }, description: "Key" },
      401: { content: { "application/json": { schema: errorSchema } }, description: "Bad session" },
      404: { content: { "application/json": { schema: errorSchema } }, description: "Missing" },
    },
  }),
  createRoute({
    method: "delete",
    path: "/v1/console/waitlists/{id}/keys/{keyId}",
    request: { params: z.object({ id: z.string(), keyId: z.string() }) },
    responses: {
      200: { content: { "application/json": { schema: z.object({ id: z.string(), revoked: z.boolean() }) } }, description: "Revoked" },
      401: { content: { "application/json": { schema: errorSchema } }, description: "Bad session" },
      404: { content: { "application/json": { schema: errorSchema } }, description: "Missing" },
    },
  }),
];

type Db = Env["Variables"]["db"];

function present(w: typeof waitlists.$inferSelect) {
  return {
    id: w.id,
    name: w.name,
    fields: (w.fields as unknown[]) ?? [],
    allowed_origins: w.allowedOrigins ?? [],
    confirmation_email: w.confirmationEmail ?? null,
    created_at: w.createdAt.toISOString(),
  };
}

async function ownWaitlist(db: Db, id: string, userId: string) {
  const rows = await db
    .select()
    .from(waitlists)
    .where(and(eq(waitlists.id, id), eq(waitlists.userId, userId)))
    .limit(1);
  return rows[0] ?? null;
}

export const consoleApp = new Hono<Env>();

consoleApp.use("/v1/console/*", async (c, next) => {
  const db = c.get("db");
  const limiter = c.env.LOGIN_LIMIT;
  if (limiter) {
    try {
      const ip = c.req.header("cf-connecting-ip") ?? "unknown";
      const allowed = await limiter.limit({ key: `console:${ip}` });
      if (!allowed.success) return c.json(apiError("rate_limited", "slow down"), 429, { "Retry-After": "60" });
    } catch (e) {
      console.error("login limit failed", e);
    }
  }
  const token = bearerToken(c.req.header("Authorization"));
  if (!token) return c.json(apiError("invalid_key", "missing session"), 401);
  const user = await userFromSessionToken(db, token);
  if (!user) return c.json(apiError("invalid_key", "bad session"), 401);
  c.set("consoleUser", user);
  await next();
});

consoleApp.get("/v1/console/waitlists", async (c) => {
  const db = c.get("db");
  const user = c.get("consoleUser");
  const rows = await db
    .select()
    .from(waitlists)
    .where(eq(waitlists.userId, user.id))
    .orderBy(desc(waitlists.createdAt));
  return c.json({ waitlists: rows.map(present) });
});

consoleApp.post("/v1/console/waitlists", async (c) => {
  const db = c.get("db");
  const user = c.get("consoleUser");
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(apiError("validation_failed", "body must be json"), 400);
  }
  const input = createWaitlistSchema.safeParse(body);
  if (!input.success) {
    return c.json(apiError("validation_failed", "bad waitlist", zodToFields(input.error)), 400);
  }
  let id = "";
  let createdWaitlist = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    const candidate = publicId("wl_");
    try {
      await db.insert(waitlists).values({
        id: candidate,
        userId: user.id,
        name: input.data.name,
        fields: (input.data.fields ?? []) as Field[],
        allowedOrigins: input.data.allowed_origins ?? [],
        confirmationEmail: (input.data.confirmation_email ?? null) as typeof waitlists.$inferInsert.confirmationEmail,
      });
      id = candidate;
      createdWaitlist = true;
      break;
    } catch (e) {
      const code = (e as { code?: string }).code ?? "";
      if (code !== "23505") throw e;
      // Public-id collision: vanishingly rare, retry with a fresh id.
    }
  }
  if (!createdWaitlist) return c.json(apiError("internal", "could not allocate waitlist id"), 500);
  const keys = [];
  try {
    for (const type of ["publishable", "secret"] as KeyType[]) {
      const issued = await issueKey(type);
      const [saved] = await db
        .insert(apiKeys)
        .values({ waitlistId: id, type, keyHash: issued.hash, prefix: issued.prefix })
        .returning({ id: apiKeys.id });
      keys.push({ id: saved?.id ?? "", type, key: issued.full, prefix: issued.prefix });
    }
  } catch (e) {
    // Compensate: never leave a waitlist with zero/one keys behind.
    try {
      await db.delete(apiKeys).where(eq(apiKeys.waitlistId, id));
      await db.delete(waitlists).where(eq(waitlists.id, id));
    } catch {
      // best effort; original error below is what matters
    }
    throw e;
  }
  return c.json(
    {
      waitlist: {
        id,
        name: input.data.name,
        fields: (input.data.fields ?? []) as unknown[],
        allowed_origins: input.data.allowed_origins ?? [],
        confirmation_email: input.data.confirmation_email ?? null,
        created_at: new Date().toISOString(),
      },
      publishable_key: keys[0],
      secret_key: keys[1],
    },
    201
  );
});

consoleApp.patch("/v1/console/waitlists/:id", async (c) => {
  const db = c.get("db");
  const user = c.get("consoleUser");
  const id = c.req.param("id");
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(apiError("validation_failed", "body must be json"), 400);
  }
  const input = updateWaitlistSchema.safeParse(body);
  if (!input.success) {
    return c.json(apiError("validation_failed", "bad waitlist", zodToFields(input.error)), 400);
  }
  if (Object.keys(input.data).length === 0) {
    return c.json(apiError("validation_failed", "empty patch"), 400);
  }
  if (!(await ownWaitlist(db, id, user.id))) return c.json(apiError("not_found", "unknown waitlist"), 404);
  const patch: Partial<typeof waitlists.$inferInsert> = {};
  if (input.data.name !== undefined) patch.name = input.data.name;
  if (input.data.fields !== undefined) patch.fields = input.data.fields as Field[];
  if (input.data.allowed_origins !== undefined) patch.allowedOrigins = input.data.allowed_origins;
  if (input.data.confirmation_email !== undefined) {
    patch.confirmationEmail = (input.data.confirmation_email ?? null) as typeof patch.confirmationEmail;
  }
  const updated = await db.update(waitlists).set(patch).where(eq(waitlists.id, id)).returning();
  const w = updated[0];
  if (!w) return c.json(apiError("not_found", "unknown waitlist"), 404);
  return c.json({ waitlist: present(w) });
});

consoleApp.get("/v1/console/waitlists/:id/entries", async (c) => {
  const db = c.get("db");
  const user = c.get("consoleUser");
  const id = c.req.param("id");
  if (!(await ownWaitlist(db, id, user.id))) return c.json(apiError("not_found", "unknown waitlist"), 404);
  const query = entriesQuerySchema.safeParse(c.req.query());
  if (!query.success) {
    return c.json(apiError("validation_failed", "bad query", zodToFields(query.error)), 400);
  }
  const result = await pagedEntries(db, id, query.data.limit, query.data.cursor);
  return c.json(result.body, result.status);
});

consoleApp.get("/v1/console/waitlists/:id/keys", async (c) => {
  const db = c.get("db");
  const user = c.get("consoleUser");
  const id = c.req.param("id");
  if (!(await ownWaitlist(db, id, user.id))) return c.json(apiError("not_found", "unknown waitlist"), 404);
  const rows = await db
    .select()
    .from(apiKeys)
    .where(eq(apiKeys.waitlistId, id))
    .orderBy(desc(apiKeys.createdAt));
  return c.json({
    keys: rows.map((k) => ({
      id: k.id,
      type: k.type,
      prefix: k.prefix,
      revoked: k.revokedAt !== null,
      created_at: k.createdAt.toISOString(),
    })),
  });
});

consoleApp.post("/v1/console/waitlists/:id/keys", async (c) => {
  const db = c.get("db");
  const user = c.get("consoleUser");
  const id = c.req.param("id");
  if (!(await ownWaitlist(db, id, user.id))) return c.json(apiError("not_found", "unknown waitlist"), 404);
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(apiError("validation_failed", "body must be json"), 400);
  }
  const parsed = z.object({ type: z.enum(["publishable", "secret"]) }).safeParse(body);
  if (!parsed.success) {
    return c.json(apiError("validation_failed", "bad key type", zodToFields(parsed.error)), 400);
  }
  const issued = await issueKey(parsed.data.type);
  const [saved] = await db
    .insert(apiKeys)
    .values({ waitlistId: id, type: parsed.data.type, keyHash: issued.hash, prefix: issued.prefix })
    .returning({ id: apiKeys.id });
  return c.json({ key: { id: saved?.id ?? "", type: parsed.data.type, key: issued.full, prefix: issued.prefix } }, 201);
});

consoleApp.delete("/v1/console/waitlists/:id/keys/:keyId", async (c) => {
  const db = c.get("db");
  const user = c.get("consoleUser");
  const id = c.req.param("id");
  const keyId = c.req.param("keyId");
  if (!(await ownWaitlist(db, id, user.id))) return c.json(apiError("not_found", "unknown waitlist"), 404);
  const revoked = await db
    .update(apiKeys)
    .set({ revokedAt: new Date() })
    .where(and(eq(apiKeys.id, keyId), eq(apiKeys.waitlistId, id)))
    .returning({ id: apiKeys.id });
  if (!revoked[0]) return c.json(apiError("not_found", "unknown key"), 404);
  return c.json({ id: revoked[0].id, revoked: true });
});
