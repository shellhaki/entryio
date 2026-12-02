# BRIEF — Entryio v1 de-risk

Decision: lock Task 1–4 implementation choices for Workers + Neon + Queues.
Scope: technical only. No market work.

Q1 auth: How to verify Neon Auth (Better Auth) session JWTs in a Hono Worker?
Q2 db: Neon serverless driver vs Hyperdrive (`pg`) from Workers + Drizzle?
Q3 queue: Cloudflare Queues retry/DLQ/idempotency semantics for join→email?
Q4 ratelimit: Workers Rate Limit binding API, limits, per-key+IP pattern?

Known: spec says Hono+jwks/jose, Drizzle+Neon serverless or Hyperdrive, Queues+DLQ, rate-limit binding.
Changes decision: a blocker (e.g. driver incompatible with Drizzle, binding can't do per-key+IP, JWKS can't run on edge).
