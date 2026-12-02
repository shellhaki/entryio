"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8787";

export function EmbedSnippet({ waitlistId }: { waitlistId: string }) {
  const [copied, setCopied] = useState<string | null>(null);

  const html = `<form id="waitlist-form">
  <input type="email" name="email" required placeholder="you@example.com" />
  <button type="submit">Join the waitlist</button>
  <p id="waitlist-msg"></p>
</form>
<script>
document.getElementById("waitlist-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = new FormData(e.target).get("email");
  const res = await fetch("${API_URL}/v1/waitlists/${waitlistId}/entries", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-API-Key": "pk_YOUR_KEY" },
    body: JSON.stringify({ email, data: {} })
  });
  const body = await res.json();
  document.getElementById("waitlist-msg").textContent =
    body.status === "joined" ? "You are in." : "You were already in.";
});
</script>`;

  const curl = `curl -X POST ${API_URL}/v1/waitlists/${waitlistId}/entries \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: pk_YOUR_KEY" \\
  -d '{"email":"ada@example.com","data":{}}'`;

  async function copy(text: string, which: string) {
    await navigator.clipboard.writeText(text);
    setCopied(which);
    setTimeout(() => setCopied(null), 1500);
  }

  return (
    <div className="grid gap-4">
      <p className="max-w-[640px] text-sm text-muted-foreground">
        Drop the form into any page and swap in a publishable key from the keys tab. Add answers
        under <code className="font-mono text-[13px] text-foreground">data</code> keyed by field key.
      </p>
      {(
        [
          ["Browser form", html],
          ["curl", curl],
        ] as const
      ).map(([title, text]) => (
        <div key={title} className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-4 py-2">
            <p className="text-[13px] font-medium">{title}</p>
            <Button variant="ghost" size="sm" onClick={() => copy(text, title)}>
              {copied === title ? "Copied" : "Copy"}
            </Button>
          </div>
          <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-6">
            <code>{text}</code>
          </pre>
        </div>
      ))}
    </div>
  );
}
