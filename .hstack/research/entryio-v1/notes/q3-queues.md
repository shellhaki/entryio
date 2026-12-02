# Q3 — Queues retry / DLQ / idempotency

Q: Cloudflare Queues retry/DLQ/idempotency for join→email?

- **Fact:** Delivery is at-least-once, no ordering guarantee; batch that throws is redelivered whole unless acked per-message; `retry()` can delay up to 24h; after `max_retries` message is deleted or moved to DLQ if set. Source: [Configure Queues](https://developers.cloudflare.com/queues/configuration/configure-queues/) + [DLQ](https://developers.cloudflare.com/queues/configuration/dead-letter-queues/) (DLQ page modified 2026-10-12; accessed 2026-11-27).
- **Fact:** DLQ is just another queue; must share jurisdiction; auto-created if missing; without DLQ, exhausted messages are deleted permanently; DLQ messages persist 4 days without a consumer. Same DLQ source.
- **Fact:** Consumer config: `max_batch_size`, `max_batch_timeout`, `max_retries`, `dead_letter_queue`. Example sets `max_retries: 10`. Same Configure Queues source. Default max_retries commonly 3 (secondary sources); confirm in wrangler/Task 4.
- **Opinion (repeated across prod sources):** only safe handling is idempotent consumer — same message, same effect, once (dedupe key before side effect). Sources: [botnet retries glossary](https://botnet.com/resources/cf-queues-retries-glossary), [fixdevs Queues DLQ](https://www.fixdevs.com/blog/cloudflare-queues-not-working/) (both accessed 2026-11-27).
- Implication: spec's `{waitlist_id, entry_id}` + enqueue-then-return + idempotent-per-entry_id + DLQ is correct. Add sent-flag/processed table keyed by entry_id; check before Resend call.
