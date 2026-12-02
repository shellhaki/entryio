import { OpenAPIHono } from "@hono/zod-openapi";
import { apiError } from "@entryio/contracts";
import { createDb } from "@entryio/db";
import { publicApp, publicPaths } from "./routes/public";
import { consoleApp, consolePaths } from "./routes/console";
import { authApp, authPaths } from "./routes/auth";
import { handleEmailBatch } from "./queue";
import type { Env } from "./lib/shared";

const app = new OpenAPIHono<Env>();

function consoleOrigins(env: Env["Bindings"]): string[] {
  const origins = ["http://localhost:3000"];
  try {
    origins.push(new URL(env.CONSOLE_URL ?? "http://localhost:3000/console/login").origin);
  } catch {
    // Malformed CONSOLE_URL: fall back to the localhost default.
  }
  return [...new Set(origins)];
}

// CORS for the console-facing API (auth + console routes): the deployed
// console host plus the local dev host. Bearer auth, never credentials, so
// no Allow-Credentials header. Scoped narrowly so the public join route keeps
// its own per-waitlist origin behavior.
app.use("/v1/auth/*", async (c, next) => {
  const origin = c.req.header("Origin");
  const allowed = origin !== undefined && consoleOrigins(c.env).includes(origin);
  if (c.req.method === "OPTIONS") {
    if (allowed) {
      c.header("Access-Control-Allow-Origin", origin);
      c.header("Vary", "Origin");
      c.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      c.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
      c.header("Access-Control-Max-Age", "86400");
    }
    return c.body(null, 204);
  }
  await next();
  if (allowed) {
    c.header("Access-Control-Allow-Origin", origin);
    c.header("Vary", "Origin");
  }
});

app.use("/v1/console/*", async (c, next) => {
  const origin = c.req.header("Origin");
  const allowed = origin !== undefined && consoleOrigins(c.env).includes(origin);
  await next();
  if (allowed) {
    c.header("Access-Control-Allow-Origin", origin);
    c.header("Vary", "Origin");
  }
});

app.use("*", async (c, next) => {
  c.set("db", createDb(c.env.DATABASE_URL));
  await next();
});

app.route("/", publicApp);
app.route("/", consoleApp);
app.route("/", authApp);

for (const path of [...publicPaths, ...consolePaths, ...authPaths]) {
  app.openAPIRegistry.registerPath(path);
}

app.doc("/doc", { openapi: "3.0.0", info: { title: "Entryio API", version: "1.0.0" } });

app.onError((e, c) => {
  console.error(e);
  return c.json(apiError("internal", "unexpected error"), 500);
});

export default {
  fetch: app.fetch,
  async queue(batch: MessageBatch<{ waitlist_id: string; entry_id: string }>, env: Env["Bindings"]) {
    await handleEmailBatch(batch, env);
  },
};
