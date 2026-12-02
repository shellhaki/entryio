DROP INDEX "entries_waitlist_email_unique";--> statement-breakpoint
CREATE UNIQUE INDEX "entries_waitlist_email_unique" ON "entries" USING btree ("waitlist_id",lower("email"));