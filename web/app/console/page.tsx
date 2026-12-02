"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { AsyncBoundary } from "@/lib/async-boundary";
import { listWaitlists } from "@/lib/console-data";
import { useQuery } from "@/lib/query";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";

function ListInner({ token }: { token: string }) {
  const { waitlists } = useQuery(`console:wls:${token.slice(-8)}`, () => listWaitlists(token));
  if (waitlists.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border p-8 text-center">
        <p className="font-medium">No waitlists yet.</p>
        <p className="mt-1 text-sm text-muted-foreground">Create one to get its API keys.</p>
      </div>
    );
  }
  return (
    <ul className="grid list-none gap-3 p-0">
      {waitlists.map((w) => (
        <li key={w.id}>
          <Link
            href={`/console/${w.id}`}
            className="flex items-baseline gap-3 rounded-xl border border-border bg-card p-5 transition-colors duration-150 hover:border-brand/60"
          >
            <span className="font-medium">{w.name}</span>
            <code className="font-mono text-[13px] text-muted-foreground">{w.id}</code>
            <span className="ml-auto text-[13px] text-muted-foreground">
              {new Date(w.created_at).toLocaleDateString()}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function ConsoleHome() {
  const { token } = useSession();
  if (!token) return null;

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-semibold tracking-[-0.01em]">Waitlists.</h1>
          <p className="mt-2 text-muted-foreground">Everything you collect lives here.</p>
        </div>
        <Link href="/console/new" className={cn(buttonVariants({ size: "lg" }), "min-h-11")}>
          New waitlist <ArrowRight aria-hidden />
        </Link>
      </div>
      <AsyncBoundary pending={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <ListInner token={token} />
      </AsyncBoundary>
    </div>
  );
}
