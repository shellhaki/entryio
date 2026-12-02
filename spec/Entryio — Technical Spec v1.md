# Entryio — Technical Spec v1

Nov 27, 2026 · @Excel

## Overview

Entryio is waitlist-as-a-service: a developer creates a waitlist with custom typed fields in a console, then collects signups from their own site through a small API, so they never build a waitlist backend again. It is a free community project: no paid plans, with optional donations. It is fully open source under the MIT license.

**v1 scope**

- Console: sign up, create and edit waitlists with custom fields, view submissions
- Public join endpoint, called from the developer's frontend
- Submissions endpoint, called from the developer's server
- Automatic confirmation email on join
- Newsletter signup = a waitlist whose only field is email (no separate system)

**Non-goals for v1**

- General-purpose forms (waitlists only, for now)
- Broadcast email sending, webhooks, analytics, billing or paid plans (donations go through an external link, with no payment processing in the product)
- Teams and multi-user organizations

## Stack and deployment

Everything runs as TypeScript on Cloudflare Workers with Neon Postgres as the only database.

| Part | Choice | Role |
| --- | --- | --- |
| API | Hono + `@hono/zod-openapi` | All routes; Zod schemas generate the OpenAPI spec |
| Runtime | Cloudflare Workers | API and queue consumer |
| Database | Neon Postgres | Users, waitlists, entries, keys |
| DB access | Drizzle + Neon serverless driver (or Hyperdrive) | Typed queries and migrations |
| Email queue | Cloudflare Queues | Join handler enqueues; consumer sends |
| Email provider | Resend | Confirmation emails |
| Rate limiting | Cloudflare rate limiting binding | Per key and IP |
| Console auth | Neon Auth (managed Better Auth) | Console routes only |
| Dashboard | Separate frontend app | Calls the console API |

**Repo layout (monorepo)**

- `apps/api`: Hono app, queue consumer entrypoint, `wrangler.toml`
- `apps/dashboard`: console frontend
- `packages/db`: Drizzle schema and migrations
- `packages/contracts`: Zod schemas, field types, OpenAPI output; imported by api and dashboard

Workers have no long-running processes, so nothing in the design may depend on in-memory state or a persistent worker. `pg-boss` is out; use Queues.

## Data model

Fields live as a jsonb array on the waitlist; each submission stores its answers as jsonb keyed by field key.

| Table | Key columns |
| --- | --- |
| `users` | id, email, Neon Auth user ID, created\_at |
| `waitlists` | id (public, random, non-sequential), user\_id, name, fields jsonb, allowed\_origins text\[\], confirmation\_email jsonb, created\_at |
| `entries` | id, waitlist\_id, email, data jsonb, created\_at; unique (waitlist\_id, lower(email)) |
| `api_keys` | id, waitlist\_id, type (`publishable` or `secret`), key\_hash, prefix, created\_at, revoked\_at |

**Field object**

```json
{
  "key": "company_size",
  "label": "Company size",
  "placeholder": "e.g. 10-50",
  "type": "select",
  "required": true,
  "options": ["1-10", "10-50", "50+"]
}
```

**Rules**

- `key`: stable machine name, lowercase snake\_case, unique within the waitlist, never changes after creation. Submissions are stored under it, so renaming a label never orphans data.
- `label`: required. `placeholder`: optional. `required`: boolean, default false.
- `type` enum: `text`, `textarea`, `email`, `number`, `select`, `checkbox`, `url`, `phone`. `options` only for `select`.
- Email is an implicit, always-required field stored in `entries.email`, not in `fields`. It is used for dedupe and confirmation emails.
- Deleting a field hides it and keeps old values in `entries.data`. Never delete submitted data.
- Limits for v1: at most 20 fields per waitlist; `data` payload at most 8 KB.

## API keys and auth

Each waitlist has two key types, because a key placed in frontend code is visible to every visitor and so cannot also protect the submissions.

|  | Publishable key | Secret key |
| --- | --- | --- |
| Prefix | `pk_` | `sk_` |
| Used from | Developer's frontend | Developer's server only |
| Can do | Join the waitlist | Read submissions |
| Origin check | Yes, against `allowed_origins` | No |
| Sent as | `X-API-Key` header | `X-API-Key` header |

- Generate keys with at least 32 random bytes. Show the full key once at creation.
- Store only a SHA-256 hash plus a short display prefix. Look up by hash.
- A key is scoped to one waitlist; using it on another waitlist's ID returns 403.
- Keys can be revoked and regenerated from the console without touching the waitlist.

**Console auth**

Console routes (create waitlist, edit fields, view and export entries, manage keys) use a logged-in session, never API keys. Use Neon Auth: the dashboard signs users in through it and sends the resulting JWT as a bearer token. The API verifies each token against Neon Auth's JWKS endpoint (Hono's jwk middleware or jose), then maps the token's user ID to a row in users, creating it on first sight. Email + password and one OAuth provider are enough for v1. All console routes check that the waitlist belongs to the session user.

## Core flows and endpoints

Three flows carry the product: create a waitlist in the console, join it from a site, and read submissions.

| Flow | Method and path | Auth | Caller |
| --- | --- | --- | --- |
| Create waitlist | `POST /v1/console/waitlists` | Session | Console |
| Update waitlist and fields | `PATCH /v1/console/waitlists/:id` | Session | Console |
| List my waitlists | `GET /v1/console/waitlists` | Session | Console |
| View entries in dashboard | `GET /v1/console/waitlists/:id/entries` | Session | Console |
| Manage keys | `POST /v1/console/waitlists/:id/keys`, `DELETE .../keys/:keyId` | Session | Console |
| Join waitlist | `POST /v1/waitlists/:id/entries` | Publishable key | Visitor's browser via developer's site |
| Read submissions | `GET /v1/waitlists/:id/entries` | Secret key | Developer's server |

**Create waitlist** takes `name`, `fields[]`, `allowed_origins[]` and an optional confirmation email. It returns the waitlist ID and the first publishable key, plus a secret key shown once.

**Join** takes the email and a `data` object keyed by field key:

```json
{ "email": "ada@example.com", "data": { "company_size": "10-50" } }
```

It returns `201` with `{ "id": "...", "status": "joined" }`. Joining twice with the same email returns `200` with `status: "already_joined"` and creates no duplicate.

**Read submissions** returns cursor-paginated JSON: `{ "entries": [...], "next_cursor": "..." }`, with `limit` (default 100, max 500) and `cursor` query params. Entries are ordered newest first. Pagination is required because a large waitlist can exceed Worker response limits.

**Error format** for every route: `{ "error": { "code": "validation_failed", "message": "...", "fields": { "company_size": "Required" } } }`

| Status | Code | When |
| --- | --- | --- |
| 400 | `validation_failed` | Body fails the waitlist's field schema |
| 401 | `invalid_key` | Missing, unknown or revoked key |
| 403 | `wrong_scope` or `origin_not_allowed` | Key used on another waitlist, wrong key type, or disallowed origin |
| 404 | `not_found` | Unknown waitlist ID |
| 429 | `rate_limited` | Limit exceeded; include `Retry-After` |

## Validation

The join body is validated against a Zod schema built from the waitlist's `fields` array on each request.

1. Load the waitlist (fields, allowed origins) by ID. Cache it briefly in Workers KV or the Cache API, and invalidate on edit.
2. Map each field to a Zod type, then wrap it as optional if `required` is false:

| Field type | Zod rule |
| --- | --- |
| `text`, `textarea` | string, trimmed, max 1000 (textarea 5000) |
| `email` | string, valid email |
| `number` | finite number |
| `select` | one of `options` |
| `checkbox` | boolean |
| `url` | valid http or https URL |
| `phone` | string matching a loose E.164 pattern |

3. Build `z.object({ email, data: z.object(shape).strict() })`. Unknown keys in `data` are rejected.
4. On failure, return `400 validation_failed` with the per-field errors.
5. On success, lowercase and trim the email, then insert. Rely on the unique index for dedupe: on conflict return `already_joined`.

The builder lives in `packages/contracts` so the console can reuse it for form preview and for the same validation in the browser.

## Emails, security and rate limiting

**Confirmation emails**

- On a successful new join, the handler enqueues `{ waitlist_id, entry_id }` on Cloudflare Queues and returns immediately. It never sends mail inline.
- The queue consumer loads the entry and the waitlist's `confirmation_email` (subject, body with `{{field_key}}` placeholders, optional reply-to) and sends through Resend.
- Retries use Queues' retry settings with a dead-letter queue. Sending is idempotent per `entry_id`, so a retry never sends twice.
- Sending is off by default until the developer enables it in the console.

**Security**

- Public endpoint: the `Origin` header must match `allowed_origins`. Treat this as a browser guard only, since server-side callers can fake it; the rate limits are the real protection.
- Rate limits: join is limited per key + IP and per waitlist; submissions reads are limited per secret key; console login is limited per IP.
- Optional honeypot field on join, rejected silently with a fake `201`. Cloudflare Turnstile support can follow in v2.
- Cap request body size at 16 KB on the join route.
- All SQL goes through Drizzle parameters. Escape `{{placeholders}}` values in email HTML.
- CORS: allow only `allowed_origins` on the join route; the secret-key route sends no CORS headers so browsers cannot call it.
- Never log key values or full email bodies.

## Agent work breakdown

Task 1 must land first because every other task builds against its output. Tasks 2 to 5 then run in parallel; task 6 comes last.

| # | Task | Depends on | Done when |
| --- | --- | --- | --- |
| 1 | Contracts: monorepo scaffold, Drizzle schema and first migration, Zod schemas for fields, join, entries and errors, generated OpenAPI spec, dynamic field-schema builder with unit tests | none | `pnpm build` passes; OpenAPI lists every endpoint in this spec; builder tests cover each field type and required/optional |
| 2 | Public API: join and read-submissions routes, key hashing and verification, origin check, cursor pagination | 1 | Integration tests pass for join, duplicate join, wrong key type, wrong waitlist, bad origin, validation errors, pagination |
| 3 | Console API: auth, waitlist CRUD, field editing, key create and revoke, dashboard entries listing | 1 | Tests pass for ownership checks (user A cannot touch user B's waitlist) and for key one-time reveal |
| 4 | Email: queue producer in join, consumer, Resend integration, template placeholders, idempotency, dead-letter queue | 1 | A join enqueues exactly one job; a retried job sends one email; placeholders escape HTML |
| 5 | Dashboard: login, waitlist list, form builder, key management, entries table with export, built on the generated API client | 1 | A user can create a waitlist, copy an embed snippet, and see a submission appear |
| 6 | Hardening: rate limiting bindings, body-size cap, honeypot, CORS rules, docs page with embed snippets | 2, 3 | Limits trigger 429 with `Retry-After`; secret-key route returns no CORS headers |

**Rules for every agent**

- The spec and the OpenAPI file are the contract. If a task needs a contract change, change `packages/contracts` first and say so in the commit.
- No new infrastructure beyond what the stack table lists. The repo is public under MIT: add a \`LICENSE\` file at the root, keep all secrets, keys and account IDs out of the repo, take every setting from environment variables or \`wrangler.toml\` placeholders, and document each variable in \`.env.example\`.
- Every route ships with tests. No route returns an error shape other than the one defined above.
- Never log or return raw keys after creation.

## Open questions and v2

**Open**

- [ ] Free-tier caps (entries per waitlist, waitlists per account, emails per day) to keep Workers, Neon and email costs sustainable; v1 enforces none yet.
- [ ] Whether to generalize from waitlists to general forms, since waitlists are usually temporary.
- [ ] Console login method: email + password only, or add an OAuth provider at launch.
- [ ] Whether the developer's confirmation email sends from Entryio's domain or from their own verified domain.

**v2 candidates**

- Webhooks on new entry
- Cloudflare Turnstile on the join route
- Position-in-line and referral tracking
- Broadcast emails to a waitlist
- CSV export, team accounts, custom domains for emails
