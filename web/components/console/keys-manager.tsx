"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, apiErrorMessage } from "@/lib/api";
import { AsyncBoundary } from "@/lib/async-boundary";
import { invalidate, useQuery } from "@/lib/query";
import { listKeys } from "@/lib/console-data";

type Revealed = { id: string; type: string; key: string; prefix: string };

function ManagerInner({ token, waitlistId }: { token: string; waitlistId: string }) {
  const [v, setV] = useState(0);
  const { keys } = useQuery(`console:keys:${waitlistId}:${v}`, () => listKeys(token, waitlistId));
  const [kind, setKind] = useState<"publishable" | "secret">("publishable");
  const [revealed, setRevealed] = useState<Revealed | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function refresh() {
    invalidate(`console:keys:${waitlistId}`);
    setV((n) => n + 1);
  }

  async function create() {
    setBusy(true);
    setError(null);
    setRevealed(null);
    const { data, error: err } = await api(token).POST("/v1/console/waitlists/{id}/keys", {
      params: { path: { id: waitlistId } },
      body: { type: kind },
    });
    setBusy(false);
    if (err || !data) {
      setError(apiErrorMessage(err));
      return;
    }
    setRevealed(data.key as Revealed);
    refresh();
  }

  async function revoke(id: string) {
    setError(null);
    const { data, error: err } = await api(token).DELETE("/v1/console/waitlists/{id}/keys/{keyId}", {
      params: { path: { id: waitlistId, keyId: id } },
    });
    if (err || !data) {
      setError(apiErrorMessage(err));
      return;
    }
    refresh();
  }

  return (
    <div className="grid gap-3">
      {error && (
        <p role="alert" className="rounded-xl border border-destructive/40 bg-card p-4 text-sm text-destructive">
          {error}
        </p>
      )}
      {revealed && (
        <div className="rounded-xl border border-brand/60 bg-card p-5">
          <p className="text-[13px] font-medium text-brand">Copy now — the full value never shows again.</p>
          <code className="mt-2 block break-all font-mono text-sm">{revealed.key}</code>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Select value={kind} onValueChange={(x) => setKind(x as "publishable" | "secret")}>
          <SelectTrigger className="h-10 w-[160px] bg-card" aria-label="Key type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="publishable">publishable</SelectItem>
            <SelectItem value="secret">secret</SelectItem>
          </SelectContent>
        </Select>
        <Button onClick={create} disabled={busy}>
          {busy ? "Creating…" : "Create key"}
        </Button>
      </div>
      <ul className="grid list-none gap-2 p-0">
        {keys.map((k) => (
          <li
            key={k.id}
            className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card px-5 py-3 text-sm"
          >
            <code className="font-mono text-[13px]">{k.prefix}…</code>
            <span className="text-[13px] text-muted-foreground">{k.type}</span>
            {k.revoked && <span className="text-[13px] text-destructive">revoked</span>}
            <span className="ml-auto text-[13px] text-muted-foreground">
              {new Date(k.created_at).toLocaleDateString()}
            </span>
            {!k.revoked && (
              <Button variant="ghost" size="sm" onClick={() => revoke(k.id)}>
                Revoke
              </Button>
            )}
          </li>
        ))}
      </ul>
      {keys.length === 0 && (
        <p className="text-sm text-muted-foreground">No keys yet — create the pair from the new-waitlist flow or above.</p>
      )}
      <p className="text-[13px] text-muted-foreground">
        Publishable keys join from the browser. Secret keys read submissions from your server only.
      </p>
    </div>
  );
}

export function KeysManager({ token, waitlistId }: { token: string; waitlistId: string }) {
  return (
    <AsyncBoundary pending={<p className="text-sm text-muted-foreground">Loading…</p>}>
      <ManagerInner token={token} waitlistId={waitlistId} />
    </AsyncBoundary>
  );
}
