# Q4 — Workers Rate Limit binding

Q: Workers Rate Limit binding API, limits, per-key+IP pattern?

- **Fact:** Add `[[ratelimits]]` binding (`name`, integer `namespace_id`, `simple: { limit, period }`); use `env.MY_RATE_LIMITER.limit({ key })`, returns `{ success }`; key is any string (common: actorID + route). Sources: [Rate Limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) (accessed 2026-11-27; requires Wrangler ≥4.36.0).
- **Fact:** Limits are approximate, per Cloudflare location; counts update in background so requests can exceed configured limit. Same source.
- **Fact:** `limit()` takes `{ key, delta? }`; `period` must be 10 or 60 (seconds). Same source.
- Implication: spec's join per key+IP (`key = pkHash:ip`), reads per secret key, login per IP all map to one binding with different key prefixes. Return 429 + `Retry-After` on `!success`. For strict global caps (free-tier), binding alone is insufficient — needs Durable Object or DB counter (v2 / caps question).
