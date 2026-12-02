# Backend correctness review

Scope: backend only (`api/src/`, `packages/contracts/src/`, `packages/db/src/`).
Method: re-read every backend file, then probed the risky spots with `bun -e`
(cursor codec, contract schemas, email template). Typecheck passes; contracts unit
tests 15/15 pass — but they cover only `fields.ts` happy paths, so most findings
below have zero automated coverage.

## Verified defects (observed by execution or direct code read)

### 1. `reply_to` is silently dropped — confirmation emails lose Reply-To
Contracts, OpenAPI, and web all use snake case (`reply_to` in
`packages/contracts/src/schemas.ts`, `api/openapi.json`, `web/app/console/[id]/page.tsx`),
but the DB type (`packages/db/src/schema.ts`) and the queue consumer
(`api/src/queue.ts:21,34`) read camel case `confirmation.replyTo`.
A waitlist saved with `{reply_to: "x@y.z"}` therefore sends with no `reply_to`
at all. Fix: rename one side and backfill stored `confirmation_email` JSON.

### 2. Duplicate join returns `"id": ""`
`api/src/routes/public.ts:179` catches the unique violation and returns
`{id: "", status: "already_joined"}` — there is no entry id to return because the
insert threw. Clients cannot distinguish "empty" from a real id. Fix: select the
existing entry id, or contractually document `""` (current behavior looks like a
placeholder that escaped).

### 3. Subject line gets HTML-escaped
`renderTemplate` in `api/src/lib/email.ts:7` escapes `&<>"'` for every use.
Observed: `renderTemplate("Hi {{name}}", {name:"A&B"})` → `"Hi A&amp;B"`.
Correct for the HTML body, wrong for the email subject (`queue.ts:33` uses the
same function for both). Fix: plain-text interpolation for subject, escaped only
for HTML body.

### 4. Duplicate field keys accepted — one field silently shadows the other
Observed: `waitlistFieldsSchema.safeParse([{key:"a",...},{key:"a",...}])` →
`true`. `joinDataSchema` builds `shape[key] = ...`, so the second definition
overwrites the first and submissions validate against only one of them.
Spec says keys are stable machine names unique within the waitlist. Fix:
`superRefine` rejecting duplicate keys.

### 5. Disabling confirmation email requires subject + body anyway
Observed: `createWaitlistSchema.safeParse({name, confirmation_email:{enabled:false}})`
→ `false` (subject/body are `min(1)` even when `enabled: false`).
Console must send dummy subject/body just to turn email off. Fix: require
subject/body only when `enabled` is true.

### 6. `allowed_origins` accepts `""` and arbitrary garbage
Observed: `allowed_origins: [""]` and `["not-a-url"]` both pass.
Empty string never matches a real `Origin` header, so a typo silently blocks all
browser joins (fail-closed but confusing); garbage passes validation with no
hint. Fix: validate origin shape (`scheme://host[:port]`, no path).

### 7. Empty PATCH body passes validation, then hits `update().set({})`
Observed: `updateWaitlistSchema.safeParse({})` → `true`; `console.ts:267-274`
builds `patch = {}` and calls `db.update(waitlists).set({})`. Drizzle generates
invalid/no-op SQL, which bubbles to `onError` → misleading `400
validation_failed`. Fix: reject `{}` with 400 explicitly.

### 8. Cursor accepts non-date `t` — `Invalid Date` reaches the query
Observed: `cursorDecode(cursorEncode("not-a-date","abc"))` →
`{t:"not-a-date",id:"abc"}` (no date check in `shared.ts:28`), then
`pagedEntries` builds `lt(createdAt, new Date("not-a-date"))` =
`Invalid Date`. At best the DB errors (surfaced as 400 via `onError`), at worst
driver-dependent behavior. Fix: validate `!isNaN(Date.parse(t))` in
`cursorDecode`, return 400 on failure. (Padding itself is fine — 30/30
roundtrips pass in Bun.)

### 9. Corrupt `confirmation_email` row retries until DLQ instead of acking
Observed: `renderTemplate(123, ...)` throws (`template.replace is not a
function`). `queue.ts:42` catches and calls `msg.retry()` — a permanently
malformed row (e.g. `subject: 42` via manual SQL) burns all 5 retries and lands
in `entryio-email-dlq`, alerting on what is really bad data. Fix: validate
`subject`/`body` are strings; ack + log when they are not.

### 10. `onError` reports everything as `400 validation_failed`
`api/src/index.ts:25` maps every uncaught exception (DB down, queue failure,
programming error) to 400. Clients retrying on 4xx semantics get the wrong
signal, and real 500s are invisible. Fix: return 500 (same envelope, new code
or `validation_failed` with 500 status) for non-validation throws.

## Inferred defects (code-read, need a DB/Workers env to confirm)

- **Duplicate-email crash window.** `queue.ts` sends via Resend *then* sets
  `emailSentAt`. A crash between the two resends on retry (no Resend idempotency
  key per `entry_id`). Fix: pass `Idempotency-Key: entry_id` or set a
  "sending" marker first.
- **Waitlist creation is not atomic.** `console.ts:217-234` inserts the waitlist,
  then two key inserts with no transaction. A failure midway leaves a waitlist
  with zero/one keys. (Neon HTTP has no interactive transactions; at minimum
  compensate by deleting partial rows or retrying key inserts.)
- **`waitlistId` collision unhandled.** `publicId("wl_")` is 10 base-36 chars
  (~3.6e15 space) with no existence check; on collision the insert throws PK
  violation → 400 via `onError`. Retry-on-conflict loop is the standard fix.
- **Queue failure fails the join.** `public.ts:172` awaits
  `EMAIL_QUEUE.send` inside the request; if the binding is misconfigured the
  entry is already inserted but the client sees 400. Consider send-before-insert
  ordering or catching queue errors separately (entry created, email pending).
- **Email-uniqueness is app-level only.** Migration index is on raw
  `(waitlist_id, email)`, spec wants `(waitlist_id, lower(email))`. Safe today
  only because `emailSchema` lowercases before insert; any non-normalized writer
  creates `Ada@x` + `ada@x` duplicates. Fix: `lower(email)` expression index.
- **Content-length cap bypass.** `public.ts:127` checks the header only;
  chunked bodies without it skip the 16 KB cap (the 8 KB `data` cap still
  applies, but headers/strings outside `data` are unbounded).
- **Wrong-type/cross-waitlist keys return 401, spec/tests say 403.**
  `loadKey` folds everything into `null` → `401 invalid_key`; `wrong_scope`
  exists in `errorCodes` but is never emitted. Decide one contract and update
  code + `httptests/public-api.http` together.
- **OAuth-email collision locks users out.** `session.ts` inserts
  `(email, authUserId)`; a second provider with the same email but different
  `sub` hits the `email` unique constraint (upsert targets `authUserId` only),
  throws → 401 `bad session` for a legitimate user. Needs an email-conflict
  policy.
- **JWT audience not verified.** `session.ts` verifies signature + issuer only.
  If Neon Auth issues multiple audiences, tokens cross-accept. Add `audience`
  when the Auth setup defines one.
- **No CORS / no console-login limit.** Spec requires join CORS restricted to
  `allowed_origins` (absent CORS sends none) and console login throttled per IP
  (only `JOIN_LIMIT` 100/60s and `READ_LIMIT` 1000/60s exist in
  `wrangler.toml`).
- **Rate-limit key uses the raw secret** (`secret:${rawKey}` in
  `public.ts:195`). Prefer a hash — full key material should not fan out into
  limiter namespaces/logs.

## What is correct (worth keeping)

- Key storage: hash + prefix only, per-waitlist scoping, revocation honored,
  one-time full-key reveal on create — matches spec.
- Honeypot returns fake 201 without storing or enqueueing — correct.
- Keyset pagination direction/tiebreak (`createdAt desc, id desc` with
  `lt`/`or`/`and`) is sound; `next_cursor` null-termination correct.
- `emailSentAt` idempotency guard, `max_retries: 5` + DLQ wiring, no inline
  send in the request path — right shape, subject to the crash-window note.
- Strict `data` object (unknown keys rejected), per-field Zod mapping, 8 KB data
  cap, email lowercasing at the boundary — all per spec.

## Suggested fix order

1. `reply_to` unification + backfill (data loss today).
2. `wrong_scope` contract decision (spec/tests/code disagree).
3. Subject escaping split + duplicate-id + Resend idempotency key.
4. Validation hardening: unique field keys, conditional subject/body,
   origin format, empty PATCH, cursor date check, corrupt-row ack.
5. Robustness: `onError` 500 path, atomic creation, `lower(email)` index,
   body-byte cap, CORS + console-login limit, queue-failure isolation.
