"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api, apiErrorMessage } from "@/lib/api";
import { AsyncBoundary } from "@/lib/async-boundary";
import { entriesPage, type Entry } from "@/lib/console-data";
import { useQuery } from "@/lib/query";

function toCsv(entries: Entry[]): string {
  const keys = [...new Set(entries.flatMap((e) => Object.keys(e.data)))].sort();
  const head = ["email", "created_at", ...keys];
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = entries.map((e) =>
    [e.email, e.created_at, ...keys.map((k) => e.data[k])].map(esc).join(",")
  );
  return [head.join(","), ...lines].join("\n");
}

function Row({ entry }: { entry: Entry }) {
  return (
    <li className="rounded-xl border border-border bg-card px-5 py-3 text-sm">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-medium">{entry.email}</span>
        <span className="ml-auto text-[13px] text-muted-foreground">
          {new Date(entry.created_at).toLocaleString()}
        </span>
      </div>
      {Object.keys(entry.data).length > 0 && (
        <dl className="mt-2 grid gap-1 text-[13px] text-muted-foreground">
          {Object.entries(entry.data).map(([k, v]) => (
            <div key={k} className="flex gap-2">
              <dt className="font-mono">{k}</dt>
              <dd className="truncate">{String(v)}</dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  );
}

function TableInner({ token, waitlistId }: { token: string; waitlistId: string }) {
  const first = useQuery(`console:entries:${waitlistId}:first`, () => entriesPage(token, waitlistId));
  const [extra, setExtra] = useState<Entry[][]>([]);
  const [cursor, setCursor] = useState<string | null>(first.next_cursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const entries = [...first.entries, ...extra.flat()];

  async function loadMore() {
    if (!cursor) return;
    setLoadingMore(true);
    setError(null);
    try {
      const page = await entriesPage(token, waitlistId, cursor);
      setExtra((prev) => [...prev, page.entries]);
      setCursor(page.next_cursor);
    } catch (e) {
      setError(e instanceof Error ? e.message : "load failed");
    }
    setLoadingMore(false);
  }

  async function exportAll() {
    setExporting(true);
    setError(null);
    try {
      const all: Entry[] = [];
      let next: string | null | undefined;
      do {
        const { data, error: err } = await api(token).GET("/v1/console/waitlists/{id}/entries", {
          params: { path: { id: waitlistId } },
          query: next ? { limit: 500, cursor: next } : { limit: 500 },
        });
        if (err || !data) throw new Error(apiErrorMessage(err));
        all.push(...(data.entries as Entry[]));
        next = data.next_cursor;
      } while (next);
      const blob = new Blob([toCsv(all)], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${waitlistId}-entries.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "export failed");
    }
    setExporting(false);
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {entries.length} loaded · newest first
        </p>
        <Button variant="outline" size="sm" onClick={exportAll} disabled={exporting || entries.length === 0}>
          {exporting ? "Exporting…" : "Export CSV"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-destructive/40 bg-card p-4 text-sm text-destructive">
          {error}
        </p>
      )}
      {entries.length === 0 && (
        <div className="rounded-xl border border-dashed border-border p-8 text-center">
          <p className="font-medium">No submissions yet.</p>
          <p className="mt-1 text-sm text-muted-foreground">Share the embed snippet to start collecting.</p>
        </div>
      )}
      {entries.length > 0 && (
        <ul className="grid list-none gap-2 p-0">
          {entries.map((e) => (
            <Row key={e.id} entry={e} />
          ))}
        </ul>
      )}
      <div className="mt-4">
        {loadingMore && <p className="text-sm text-muted-foreground">Loading…</p>}
        {!loadingMore && cursor && (
          <Button variant="outline" onClick={loadMore}>
            Load more
          </Button>
        )}
      </div>
    </div>
  );
}

export function EntriesTable({ token, waitlistId }: { token: string; waitlistId: string }) {
  return (
    <AsyncBoundary pending={<p className="text-sm text-muted-foreground">Loading…</p>}>
      <TableInner token={token} waitlistId={waitlistId} />
    </AsyncBoundary>
  );
}
