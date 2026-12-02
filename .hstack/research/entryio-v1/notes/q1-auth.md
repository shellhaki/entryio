# Q1 — Neon Auth JWT verify in Workers

Q: How to verify Neon Auth session JWTs in a Hono Worker?

- **Fact:** Managed Better Auth injects `NEON_AUTH_JWKS_URL` + `NEON_AUTH_BASE_URL`; verify with `jose` `createRemoteJWKSet` + `jwtVerify(token, jwks, { issuer })`, issuer = Better Auth URL origin. Build keyset once at module scope. Source: [Neon Functions authentication](https://neon.com/docs/compute/functions/authentication) (updated 2026-11-18).
- **Fact:** Tokens are EdDSA-signed, short-lived (~15 min); function only verifies, see JWT plugin for refresh. Same source, same date.
- **Fact:** Hono ships JWT middleware including JWKS helpers (`verifyWithJwks` / `verifyFromJwks`). Source: [Hono JSR jwt docs](https://jsr.io/@hono/hono/doc/jwt) (v4.13.22 listing; accessed 2026-11-27).
- Implication: spec's "Hono jwk middleware or jose, map sub→users row, create on first sight" is sound. Cache JWKS at module scope; no Worker incompatibility. Still unverified: exact Neon Auth JWKS URL shape for console (docs show Functions-injected env; for plain Workers read same values from env/secrets).
