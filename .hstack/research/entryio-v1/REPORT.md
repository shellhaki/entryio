# REPORT — Entryio v1 de-risk

Answer: no blockers. All four spec choices check out against current docs. One decision needed in Task 1: pick exactly one DB path.

| Area | Option A (recommended) | Option B | Verdict |
|---|---|---|---|
| Auth | `jose` + remote JWKS, module-scope cache | Hono JWKS middleware | Either; jose is primary-source documented |
| DB | `@neondatabase/serverless` + Drizzle HTTP, no Hyperdrive | `pg` + Hyperdrive pooling | A for v1 simplicity; B only if volume demands |
| Queue | `{waitlist_id, entry_id}` + idempotency key + DLQ | Inline send | Queue + DLQ as spec'd (never inline) |
| Rate limit | One binding, keys `pk:ip` / `sk` / `ip` | WAF rules / DO counters | Binding for v1; DO only for strict global caps |

Recommendation (confidence high): proceed to Task 1 with jose verify, serverless driver, Queues+DLQ+per-entry_id idempotency, one rate-limit binding. Resolve "(or Hyperdrive)" to serverless-driver-only in contracts.

Biggest risk: per-location approximate rate limits — abuse protection is real but not exact; strict free-tier caps need a different mechanism later.

Could not verify: exact Neon Auth JWKS URL for plain Workers (docs show Functions-injected env); default `max_retries` value (expect 3, confirm in wrangler); Hono middleware version pin.

Next steps (hstack brief): Task 1 — scaffold monorepo, Drizzle schema per spec, Zod builders + OpenAPI, choose serverless driver, tests per field type.
