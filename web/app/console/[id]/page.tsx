"use client";

import Link from "next/link";
import { use, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { api, apiErrorMessage } from "@/lib/api";
import { AsyncBoundary } from "@/lib/async-boundary";
import { invalidate, useQuery } from "@/lib/query";
import { useSession } from "@/lib/session";
import { waitlistById, type Waitlist } from "@/lib/console-data";
import type { Field } from "@entryio/contracts";
import { EmbedSnippet } from "@/components/console/embed-snippet";
import { EntriesTable } from "@/components/console/entries-table";
import { FieldsEditor } from "@/components/console/fields-editor";
import { KeysManager } from "@/components/console/keys-manager";

function DetailInner({ token, id }: { token: string; id: string }) {
  const found = useQuery(`console:wl:${id}`, () => waitlistById(token, id));
  const [saved, setSaved] = useState<Waitlist | null>(null);
  const wl = saved ?? found;

  const [name, setName] = useState(wl.name);
  const [origins, setOrigins] = useState(wl.allowed_origins.join("\n"));
  const [confirmEnabled, setConfirmEnabled] = useState(wl.confirmation_email?.enabled ?? false);
  const [subject, setSubject] = useState(wl.confirmation_email?.subject ?? "");
  const [body, setBody] = useState(wl.confirmation_email?.body ?? "");
  const [replyTo, setReplyTo] = useState(wl.confirmation_email?.reply_to ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  async function patch(patch: Record<string, unknown>, what: string) {
    setSaving(true);
    setError(null);
    const { data, error: err } = await api(token).PATCH("/v1/console/waitlists/{id}", {
      params: { path: { id } },
      body: patch as { name?: string },
    });
    setSaving(false);
    if (err || !data) {
      setError(apiErrorMessage(err));
      return;
    }
    const updated = data.waitlist as unknown as Waitlist;
    setSaved(updated);
    setName(updated.name);
    setOrigins(updated.allowed_origins.join("\n"));
    setConfirmEnabled(updated.confirmation_email?.enabled ?? false);
    setSubject(updated.confirmation_email?.subject ?? "");
    setBody(updated.confirmation_email?.body ?? "");
    setReplyTo(updated.confirmation_email?.reply_to ?? "");
    invalidate("console:wls:");
    setSavedAt(what);
    setTimeout(() => setSavedAt(null), 2000);
  }

  function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    patch(
      {
        name: name.trim(),
        allowed_origins: origins.split("\n").map((o) => o.trim()).filter(Boolean),
        confirmation_email: {
          enabled: confirmEnabled,
          subject,
          body,
          ...(replyTo.trim() ? { reply_to: replyTo.trim() } : {}),
        },
      },
      "settings"
    );
  }

  function saveFields(fields: Field[]) {
    patch({ fields }, "fields");
  }

  return (
    <div>
      <p className="text-sm text-muted-foreground">
        <Link href="/console" className="hover:text-foreground hover:underline">
          Waitlists
        </Link>{" "}
        / <code className="font-mono text-[13px]">{id}</code>
      </p>
      <h1 className="mt-2 text-4xl font-semibold tracking-[-0.01em]">{wl.name}</h1>
      {error && (
        <p role="alert" className="mt-4 rounded-xl border border-destructive/40 bg-card p-4 text-sm text-destructive">
          {error}
        </p>
      )}
      {savedAt && <p className="mt-4 text-sm text-muted-foreground">Saved {savedAt}.</p>}

      <section aria-label="Settings" className="mt-10">
        <h2 className="text-2xl font-semibold tracking-[-0.01em]">Settings</h2>
        <form onSubmit={saveSettings} className="mt-4 grid max-w-[640px] gap-4">
          <div className="grid gap-2">
            <Label htmlFor="s-name">Name</Label>
            <Input id="s-name" value={name} onChange={(e) => setName(e.target.value)} className="h-11 bg-card" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="s-origins">Allowed origins, one per line</Label>
            <Textarea id="s-origins" value={origins} onChange={(e) => setOrigins(e.target.value)} rows={3} className="bg-card font-mono text-[13px]" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="s-enabled">Confirmation email</Label>
            <Select value={confirmEnabled ? "on" : "off"} onValueChange={(v) => setConfirmEnabled(v === "on")}>
              <SelectTrigger id="s-enabled" className="h-11 w-full bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="off">Off</SelectItem>
                <SelectItem value="on">On</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {confirmEnabled && (
            <>
              <div className="grid gap-2">
                <Label htmlFor="s-subject">Subject</Label>
                <Input id="s-subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="h-11 bg-card" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="s-body">Body, {"{{field_key}}"} placeholders</Label>
                <Textarea id="s-body" value={body} onChange={(e) => setBody(e.target.value)} rows={5} className="bg-card font-mono text-[13px]" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="s-reply">Reply-to, optional</Label>
                <Input id="s-reply" value={replyTo} onChange={(e) => setReplyTo(e.target.value)} className="h-11 bg-card" />
              </div>
            </>
          )}
          <Button type="submit" disabled={saving} className="min-h-11 justify-self-start">
            {saving ? "Saving…" : "Save settings"}
          </Button>
        </form>
      </section>

      <Separator className="my-12" />

      <section aria-label="Fields">
        <h2 className="text-2xl font-semibold tracking-[-0.01em]">Fields</h2>
        <div className="mt-4 max-w-[880px]">
          <FieldsEditor initial={wl.fields} onSave={saveFields} busy={saving} />
        </div>
      </section>

      <Separator className="my-12" />

      <section aria-label="Submissions">
        <h2 className="text-2xl font-semibold tracking-[-0.01em]">Submissions</h2>
        <div className="mt-4 max-w-[880px]">
          <EntriesTable token={token} waitlistId={id} />
        </div>
      </section>

      <Separator className="my-12" />

      <section aria-label="Keys">
        <h2 className="text-2xl font-semibold tracking-[-0.01em]">Keys</h2>
        <div className="mt-4 max-w-[880px]">
          <KeysManager token={token} waitlistId={id} />
        </div>
      </section>

      <Separator className="my-12" />

      <section aria-label="Embed">
        <h2 className="text-2xl font-semibold tracking-[-0.01em]">Embed</h2>
        <div className="mt-4 max-w-[880px]">
          <EmbedSnippet waitlistId={id} />
        </div>
      </section>
    </div>
  );
}

export default function DetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { token } = useSession();
  const { id } = use(params);
  if (!token) return null;
  return (
    <AsyncBoundary pending={<p className="text-sm text-muted-foreground">Loading…</p>}>
      <DetailInner token={token} id={id} />
    </AsyncBoundary>
  );
}
