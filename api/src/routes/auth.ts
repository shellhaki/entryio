import { Hono } from "hono";
import { createRoute, z } from "@hono/zod-openapi";
import { and, eq } from "drizzle-orm";
import {
  DUMMY_SALT_HEX,
  OAUTH_STATE_TTL_MS,
  apiError,
  authTokenSchema,
  authUserSchema,
  consoleLoginUrl,
  hashPassword,
  loginSchema,
  newCodeVerifier,
  newOAuthState,
  pkceChallenge,
  randomSaltHex,
  sha256Hex,
  signupSchema,
  verifyPassword,
  zodToFields,
} from "@entryio/contracts";
import { oauthAccounts, oauthStates, users } from "@entryio/db";
import { bearerToken, createSession, revokeSession, userFromSessionToken } from "../lib/session";
import type { Env } from "../lib/shared";

const errorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    fields: z.record(z.string()).optional(),
  }),
});

const userResponse = z.object({ user: authUserSchema });
const providersResponse = z.object({ github: z.boolean(), google: z.boolean() });
const logoutResponse = z.object({ ok: z.boolean() });

export const authPaths = [
  createRoute({
    method: "post",
    path: "/v1/auth/signup",
    request: { body: { content: { "application/json": { schema: signupSchema } } } },
    responses: {
      201: { content: { "application/json": { schema: authTokenSchema } }, description: "Signed up" },
      400: { content: { "application/json": { schema: errorSchema } }, description: "Invalid" },
      409: { content: { "application/json": { schema: errorSchema } }, description: "Taken" },
      429: { content: { "application/json": { schema: errorSchema } }, description: "Limited" },
    },
  }),
  createRoute({
    method: "post",
    path: "/v1/auth/login",
    request: { body: { content: { "application/json": { schema: loginSchema } } } },
    responses: {
      200: { content: { "application/json": { schema: authTokenSchema } }, description: "Logged in" },
      400: { content: { "application/json": { schema: errorSchema } }, description: "Invalid" },
      401: { content: { "application/json": { schema: errorSchema } }, description: "Bad credentials" },
      429: { content: { "application/json": { schema: errorSchema } }, description: "Limited" },
    },
  }),
  createRoute({
    method: "post",
    path: "/v1/auth/logout",
    responses: {
      200: { content: { "application/json": { schema: logoutResponse } }, description: "Logged out" },
    },
  }),
  createRoute({
    method: "get",
    path: "/v1/auth/me",
    responses: {
      200: { content: { "application/json": { schema: userResponse } }, description: "Me" },
      401: { content: { "application/json": { schema: errorSchema } }, description: "Bad session" },
    },
  }),
  createRoute({
    method: "get",
    path: "/v1/auth/providers",
    responses: {
      200: { content: { "application/json": { schema: providersResponse } }, description: "Providers" },
    },
  }),
  createRoute({
    method: "get",
    path: "/v1/auth/oauth/{provider}",
    request: { params: z.object({ provider: z.string() }) },
    responses: {
      302: { description: "Redirect to provider" },
      404: { content: { "application/json": { schema: errorSchema } }, description: "Unknown provider" },
      501: { content: { "application/json": { schema: errorSchema } }, description: "Not configured" },
    },
  }),
  createRoute({
    method: "get",
    path: "/v1/auth/oauth/{provider}/callback",
    request: {
      params: z.object({ provider: z.string() }),
      query: z.object({ code: z.string().optional(), state: z.string().optional() }),
    },
    responses: {
      302: { description: "Redirect to console" },
      400: { content: { "application/json": { schema: errorSchema } }, description: "Bad state" },
      404: { content: { "application/json": { schema: errorSchema } }, description: "Unknown provider" },
      409: { content: { "application/json": { schema: errorSchema } }, description: "Taken" },
      501: { content: { "application/json": { schema: errorSchema } }, description: "Not configured" },
      502: { content: { "application/json": { schema: errorSchema } }, description: "Provider failed" },
    },
  }),
];

type Db = Env["Variables"]["db"];

function present(user: { id: string; email: string }) {
  return { id: user.id, email: user.email };
}

async function authRateLimit(
  c: { env: Env["Bindings"]; req: { header(n: string): string | undefined } },
  scope: "auth:signup" | "auth:login"
): Promise<boolean> {
  const limiter = c.env.LOGIN_LIMIT;
  if (!limiter) return true;
  try {
    const ip = c.req.header("cf-connecting-ip") ?? "unknown";
    const allowed = await limiter.limit({ key: `${scope}:${ip}` });
    return allowed.success;
  } catch (e) {
    console.error("auth limit failed", e);
    return true;
  }
}

function isUniqueViolation(e: unknown): boolean {
  const code = (e as { code?: string }).code ?? "";
  if (code === "23505") return true;
  const message = e instanceof Error ? e.message : "";
  return message.includes("unique");
}

type Provider = "github" | "google";

function providerConfig(env: Env["Bindings"], provider: Provider) {
  if (provider === "github") {
    return { id: env.GITHUB_CLIENT_ID ?? "", secret: env.GITHUB_CLIENT_SECRET ?? "" };
  }
  return { id: env.GOOGLE_CLIENT_ID ?? "", secret: env.GOOGLE_CLIENT_SECRET ?? "" };
}

function configuredProviders(env: Env["Bindings"]) {
  return {
    github: (env.GITHUB_CLIENT_ID ?? "").length > 0,
    google: (env.GOOGLE_CLIENT_ID ?? "").length > 0,
  };
}

function callbackUrl(req: Request, provider: Provider): string {
  const url = new URL(req.url);
  url.pathname = `/v1/auth/oauth/${provider}/callback`;
  url.search = "";
  url.hash = "";
  return url.toString();
}

async function exchangeGitHub(
  code: string,
  verifier: string,
  redirectUri: string,
  clientId: string,
  clientSecret: string
): Promise<{ sub: string; email: string; emailVerified: boolean }> {
  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    }),
  });
  if (!tokenRes.ok) throw new Error(`github token ${tokenRes.status}`);
  const tok = (await tokenRes.json()) as { access_token?: string; error?: string };
  if (!tok.access_token) throw new Error(`github token ${tok.error ?? "denied"}`);
  const headers = {
    Authorization: `Bearer ${tok.access_token}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "entryio-api",
  };
  const meRes = await fetch("https://api.github.com/user", { headers });
  if (!meRes.ok) throw new Error(`github user ${meRes.status}`);
  const me = (await meRes.json()) as { id: number | string; email?: string | null };
  let email = me.email ?? null;
  let verified = false;
  try {
    const emailsRes = await fetch("https://api.github.com/user/emails", { headers });
    if (emailsRes.ok) {
      const list = (await emailsRes.json()) as { email: string; primary: boolean; verified: boolean }[];
      const chosen = list.find((e) => e.primary) ?? list[0];
      if (chosen) {
        email = chosen.email;
        verified = chosen.verified;
      }
    }
  } catch {
    // Fall through with whatever /user gave us (unverified).
  }
  if (!email) email = `github-${me.id}@users.local`;
  return { sub: String(me.id), email, emailVerified: verified };
}

async function exchangeGoogle(
  code: string,
  verifier: string,
  redirectUri: string,
  clientId: string,
  clientSecret: string
): Promise<{ sub: string; email: string; emailVerified: boolean }> {
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      code_verifier: verifier,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) throw new Error(`google token ${tokenRes.status}`);
  const tok = (await tokenRes.json()) as { access_token?: string; error?: string };
  if (!tok.access_token) throw new Error(`google token ${tok.error ?? "denied"}`);
  const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tok.access_token}` },
  });
  if (!infoRes.ok) throw new Error(`google userinfo ${infoRes.status}`);
  const info = (await infoRes.json()) as { sub?: string; email?: string; email_verified?: boolean };
  if (!info.sub || !info.email) throw new Error("google profile incomplete");
  return { sub: info.sub, email: info.email, emailVerified: info.email_verified === true };
}

async function resolveOAuthUser(
  db: Db,
  provider: Provider,
  profile: { sub: string; email: string; emailVerified: boolean }
): Promise<{ id: string; email: string } | { conflict: true }> {
  const linked = await db
    .select()
    .from(oauthAccounts)
    .where(and(eq(oauthAccounts.provider, provider), eq(oauthAccounts.providerSub, profile.sub)))
    .limit(1);
  if (linked[0]) {
    const owner = await db.select().from(users).where(eq(users.id, linked[0].userId)).limit(1);
    if (owner[0]) return present(owner[0]);
  }
  const email = profile.email.toLowerCase();
  const byEmail = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (byEmail[0]) {
    // Same-email account exists: link only when the provider asserts a
    // verified email, otherwise the claimant may not own the address.
    if (!profile.emailVerified) return { conflict: true };
    try {
      await db.insert(oauthAccounts).values({ userId: byEmail[0].id, provider, providerSub: profile.sub });
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
    }
    return present(byEmail[0]);
  }
  try {
    const created = await db.insert(users).values({ email }).returning();
    const user = created[0];
    if (!user) throw new Error("user insert returned nothing");
    try {
      await db.insert(oauthAccounts).values({ userId: user.id, provider, providerSub: profile.sub });
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
      const again = await db
        .select()
        .from(oauthAccounts)
        .where(and(eq(oauthAccounts.provider, provider), eq(oauthAccounts.providerSub, profile.sub)))
        .limit(1);
      if (again[0]) {
        const owner = await db.select().from(users).where(eq(users.id, again[0].userId)).limit(1);
        if (owner[0]) return present(owner[0]);
      }
      throw e;
    }
    return present(user);
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    // Lost a race: someone else owns the email or the (provider, sub) now.
    const raced = await db
      .select()
      .from(oauthAccounts)
      .where(and(eq(oauthAccounts.provider, provider), eq(oauthAccounts.providerSub, profile.sub)))
      .limit(1);
    if (raced[0]) {
      const owner = await db.select().from(users).where(eq(users.id, raced[0].userId)).limit(1);
      if (owner[0]) return present(owner[0]);
    }
    return { conflict: true };
  }
}

export const authApp = new Hono<Env>();

authApp.post("/v1/auth/signup", async (c) => {
  const db = c.get("db");
  if (!(await authRateLimit(c, "auth:signup"))) {
    return c.json(apiError("rate_limited", "slow down"), 429, { "Retry-After": "60" });
  }
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(apiError("validation_failed", "body must be json"), 400);
  }
  const input = signupSchema.safeParse(body);
  if (!input.success) {
    return c.json(apiError("validation_failed", "bad signup", zodToFields(input.error)), 400);
  }
  const email = input.data.email;
  const taken = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  // Generic message on purpose: the address may belong to a password or an
  // OAuth account, and the response must not reveal which.
  if (taken[0]) return c.json(apiError("conflict", "email taken"), 409);
  const salt = randomSaltHex();
  const passwordHash = await hashPassword(input.data.password, salt);
  let created: { id: string } | undefined;
  try {
    const rows = await db.insert(users).values({ email, passwordHash, salt }).returning({ id: users.id });
    created = rows[0];
  } catch (e) {
    if (isUniqueViolation(e)) return c.json(apiError("conflict", "email taken"), 409);
    throw e;
  }
  if (!created) return c.json(apiError("internal", "signup failed"), 500);
  const token = await createSession(db, created.id);
  return c.json({ token, user: { id: created.id, email } }, 201);
});

authApp.post("/v1/auth/login", async (c) => {
  const db = c.get("db");
  if (!(await authRateLimit(c, "auth:login"))) {
    return c.json(apiError("rate_limited", "slow down"), 429, { "Retry-After": "60" });
  }
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json(apiError("validation_failed", "body must be json"), 400);
  }
  const input = loginSchema.safeParse(body);
  if (!input.success) {
    return c.json(apiError("validation_failed", "bad login", zodToFields(input.error)), 400);
  }
  const rows = await db.select().from(users).where(eq(users.email, input.data.email)).limit(1);
  const user = rows[0] ?? null;
  if (!user || !user.passwordHash || !user.salt) {
    // Unknown user (or OAuth-only account): burn the same PBKDF2 cost as a
    // real check so the timing does not reveal whether the email exists.
    await hashPassword(input.data.password, DUMMY_SALT_HEX);
    return c.json(apiError("invalid_key", "bad email or password"), 401);
  }
  const ok = await verifyPassword(input.data.password, user.salt, user.passwordHash);
  if (!ok) return c.json(apiError("invalid_key", "bad email or password"), 401);
  const token = await createSession(db, user.id);
  return c.json({ token, user: present(user) }, 200);
});

authApp.post("/v1/auth/logout", async (c) => {
  const db = c.get("db");
  const token = bearerToken(c.req.header("Authorization"));
  // Always 200, even for bad/expired tokens: there is nothing to reveal and
  // the client is signed out either way.
  if (token) {
    try {
      await revokeSession(db, token);
    } catch (e) {
      console.error("logout revoke failed", e);
    }
  }
  return c.json({ ok: true }, 200);
});

authApp.get("/v1/auth/me", async (c) => {
  const db = c.get("db");
  const token = bearerToken(c.req.header("Authorization"));
  if (!token) return c.json(apiError("invalid_key", "missing session"), 401);
  const user = await userFromSessionToken(db, token);
  if (!user) return c.json(apiError("invalid_key", "bad session"), 401);
  return c.json({ user: present(user) }, 200);
});

authApp.get("/v1/auth/providers", async (c) => {
  return c.json(configuredProviders(c.env), 200);
});

authApp.get("/v1/auth/oauth/:provider", async (c) => {
  const db = c.get("db");
  const name = c.req.param("provider");
  if (name !== "github" && name !== "google") {
    return c.json(apiError("not_found", "unknown provider"), 404);
  }
  const provider = name as Provider;
  const config = providerConfig(c.env, provider);
  if (!config.id || !config.secret) {
    return c.json(apiError("not_configured", `${provider} oauth is not configured`), 501);
  }
  const state = newOAuthState();
  const verifier = newCodeVerifier();
  const redirectUri = callbackUrl(c.req.raw, provider);
  await db.insert(oauthStates).values({
    stateHash: await sha256Hex(state),
    codeVerifier: verifier,
    redirectUri,
    expiresAt: new Date(Date.now() + OAUTH_STATE_TTL_MS),
  });
  const challenge = await pkceChallenge(verifier);
  const target =
    provider === "github"
      ? `https://github.com/login/oauth/authorize?client_id=${encodeURIComponent(config.id)}` +
        `&redirect_uri=${encodeURIComponent(redirectUri)}` +
        `&scope=${encodeURIComponent("user:email")}` +
        `&state=${encodeURIComponent(state)}` +
        `&code_challenge=${encodeURIComponent(challenge)}&code_challenge_method=S256`
      : `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(config.id)}` +
        `&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code` +
        `&scope=${encodeURIComponent("openid email profile")}` +
        `&state=${encodeURIComponent(state)}` +
        `&code_challenge=${encodeURIComponent(challenge)}&code_challenge_method=S256`;
  return c.redirect(target, 302);
});

authApp.get("/v1/auth/oauth/:provider/callback", async (c) => {
  const db = c.get("db");
  const name = c.req.param("provider");
  if (name !== "github" && name !== "google") {
    return c.json(apiError("not_found", "unknown provider"), 404);
  }
  const provider = name as Provider;
  const code = c.req.query("code");
  const state = c.req.query("state");
  if (!code || !state) {
    return c.json(apiError("validation_failed", "missing code or state"), 400);
  }
  const stateHash = await sha256Hex(state);
  const saved = await db.select().from(oauthStates).where(eq(oauthStates.stateHash, stateHash)).limit(1);
  // Single-use: consume the state before anything else can replay it.
  if (saved[0]) {
    try {
      await db.delete(oauthStates).where(eq(oauthStates.stateHash, stateHash));
    } catch (e) {
      console.error("oauth state consume failed", e);
    }
  }
  if (!saved[0] || saved[0].expiresAt <= new Date()) {
    return c.json(apiError("validation_failed", "bad or expired state"), 400);
  }
  const config = providerConfig(c.env, provider);
  if (!config.id || !config.secret) {
    return c.json(apiError("not_configured", `${provider} oauth is not configured`), 501);
  }
  let profile: { sub: string; email: string; emailVerified: boolean };
  try {
    profile =
      provider === "github"
        ? await exchangeGitHub(code, saved[0].codeVerifier, saved[0].redirectUri, config.id, config.secret)
        : await exchangeGoogle(code, saved[0].codeVerifier, saved[0].redirectUri, config.id, config.secret);
  } catch (e) {
    console.error("oauth exchange failed", e);
    return c.json(apiError("upstream_error", `${provider} login failed`), 502);
  }
  const resolved = await resolveOAuthUser(db, provider, profile);
  if ("conflict" in resolved) {
    return c.json(apiError("conflict", "email taken"), 409);
  }
  const token = await createSession(db, resolved.id);
  const consoleUrl = c.env.CONSOLE_URL ?? "http://localhost:3000/console/login";
  return c.redirect(consoleLoginUrl(consoleUrl, token), 302);
});

