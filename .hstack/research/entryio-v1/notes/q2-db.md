# Q2 — Neon driver on Workers: serverless vs Hyperdrive

Q: Neon serverless driver vs Hyperdrive (`pg`) from Workers + Drizzle?

- **Fact:** Neon decision guide: Cloudflare Workers → `@neondatabase/serverless` (HTTP/WS, no pooling); Cloudflare + Hyperdrive → `pg` (node-postgres) with Hyperdrive pooling. Sources: [Choosing your connection method](https://neon.com/docs/connect/choose-connection) (updated 2026-11-06); [Neon FAQ best backend for Workers](https://neon.com/faqs/best-backend-cloudflare-workers-edge).
- **Fact:** Hyperdrive gives no benefit with the Neon serverless driver (it uses WS/HTTP, bypasses TCP pooling). Use `neon()` for single queries; use Hyperdrive + `pg`/Postgres.js for pooled TCP. Sources: [Cloudflare connecting to databases](https://developers.cloudflare.com/workers/databases/connecting-to-databases/); community skill note citing Neon repo + CF docs (accessed 2026-11-27).
- **Fact:** Neon serverless driver = one HTTPS request per query, no pool to size; same code from Worker or Lambda. Source: [Cloudless Labs Hyperdrive notes](https://cloudlesslabs.com/stack/cloudflare-hyperdrive/) (accessed 2026-11-27).
- Implication: pick ONE, not both: simplest v1 = `@neondatabase/serverless` + Drizzle HTTP (no Hyperdrive binding). Choose Hyperdrive + `pg` only if high-volume/low-latency needs pooling. Spec's "(or Hyperdrive)" must be resolved to one path in Task 1.
