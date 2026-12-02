import { eq } from "drizzle-orm";
import { createDb, entries, waitlists } from "@entryio/db";
import { renderTemplate, renderTextTemplate, sendResendEmail } from "./lib/email";
import type { Env } from "./lib/shared";

type Job = { waitlist_id: string; entry_id: string };
type Bindings = Env["Bindings"];

export async function handleEmailBatch(
  batch: MessageBatch<Job>,
  env: Bindings
): Promise<void> {
  const db = createDb(env.DATABASE_URL);
  for (const msg of batch.messages) {
    try {
      const wlRows = await db.select().from(waitlists).where(eq(waitlists.id, msg.body.waitlist_id)).limit(1);
      const wl = wlRows[0];
      const entryRows = await db.select().from(entries).where(eq(entries.id, msg.body.entry_id)).limit(1);
      const entry = entryRows[0];
      const confirmation = wl?.confirmationEmail as
        | {
            enabled?: boolean;
            subject?: unknown;
            body?: unknown;
            reply_to?: unknown;
            replyTo?: unknown;
          }
        | null
        | undefined;
      if (!wl || !entry || confirmation?.enabled !== true || entry.emailSentAt) {
        msg.ack();
        continue;
      }
      if (typeof confirmation.subject !== "string" || typeof confirmation.body !== "string") {
        // Permanently malformed row (e.g. manual SQL edit): ack so it does
        // not burn retries and land in the DLQ.
        console.error("email confirmation misconfigured", { waitlist_id: msg.body.waitlist_id });
        msg.ack();
        continue;
      }
      const replyTo =
        typeof confirmation.reply_to === "string"
          ? confirmation.reply_to
          : typeof confirmation.replyTo === "string"
            ? confirmation.replyTo
            : undefined;
      const vars = { email: entry.email, ...(entry.data as Record<string, unknown>) };
      const ok = await sendResendEmail(
        env.RESEND_API_KEY,
        {
          from: env.CONFIRMATION_FROM,
          to: entry.email,
          subject: renderTextTemplate(confirmation.subject, vars),
          html: renderTemplate(confirmation.body, vars),
          replyTo,
        },
        entry.id
      );
      if (!ok) {
        msg.retry();
        continue;
      }
      await db.update(entries).set({ emailSentAt: new Date() }).where(eq(entries.id, entry.id));
      msg.ack();
    } catch {
      msg.retry();
    }
  }
}
