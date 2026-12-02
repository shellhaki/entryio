"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, apiErrorMessage } from "@/lib/api";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";

type Revealed = { id: string; type: string; key: string; prefix: string };

export default function NewWaitlist() {
  const { token } = useSession();
  const [name, setName] = useState("");
  const [origins, setOrigins] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ id: string; keys: Revealed[] } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!token) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { data, error: err } = await api(token).POST("/v1/console/waitlists", {
      body: {
        name: name.trim(),
        fields: [],
        allowed_origins: origins.split("\n").map((o) => o.trim()).filter(Boolean),
      },
    });
    setBusy(false);
    if (err || !data) {
      setError(apiErrorMessage(err));
      return;
    }
    setCreated({
      id: data.waitlist.id,
      keys: [data.publishable_key, data.secret_key] as Revealed[],
    });
  }

  if (created) {
    return (
      <div className="max-w-[640px]">
        <h1 className="text-4xl font-semibold tracking-[-0.01em]">Keys, once.</h1>
        <p className="mt-2 text-muted-foreground">
          Copy these now — the full values never show again. Metadata stays on the keys tab.
        </p>
        <div className="mt-6 grid gap-3">
          {created.keys.map((k) => (
            <div key={k.id} className="rounded-xl border border-border bg-card p-5">
              <p className="text-[13px] font-medium text-brand">{k.type}</p>
              <code className="mt-2 block break-all font-mono text-sm">{k.key}</code>
            </div>
          ))}
        </div>
        <Link href={`/console/${created.id}`} className={cn(buttonVariants({ size: "lg" }), "mt-6 min-h-11")}>
          Open {created.id} <ArrowRight aria-hidden />
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-[640px]">
      <h1 className="text-4xl font-semibold tracking-[-0.01em]">New waitlist.</h1>
      <p className="mt-2 text-muted-foreground">Fields come next — start with a name and origins.</p>
      <form onSubmit={submit} className="mt-8 grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor="wl-name">Name</Label>
          <Input id="wl-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Beta" required className="h-11 bg-card" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="wl-origins">Allowed origins, one per line</Label>
          <Textarea
            id="wl-origins"
            value={origins}
            onChange={(e) => setOrigins(e.target.value)}
            placeholder={"https://example.com"}
            rows={3}
            className="bg-card font-mono text-[13px]"
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" disabled={busy || !name.trim()} className="min-h-11 justify-self-start">
          {busy ? "Creating…" : "Create waitlist"}
        </Button>
      </form>
    </div>
  );
}
