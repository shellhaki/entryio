"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { API_URL, apiErrorMessage } from "@/lib/api";
import { useSession } from "@/lib/session";

type Mode = "signin" | "signup";
type Providers = { github: boolean; google: boolean };

function looksLikeToken(t: string): boolean {
  return t.length >= 20;
}

function ProviderButton({
  provider,
  label,
  enabled,
  pending,
}: {
  provider: "github" | "google";
  label: string;
  enabled: boolean;
  pending: boolean;
}) {
  if (pending) {
    return (
      <Button type="button" variant="outline" size="lg" disabled className="min-h-11 flex-1" aria-label={`${label}, checking availability`}>
        {label} ···
      </Button>
    );
  }
  if (!enabled) {
    return (
      <Button type="button" variant="outline" size="lg" disabled className="min-h-11 flex-1">
        {label} · Soon
      </Button>
    );
  }
  return (
    <a
      href={`${API_URL}/v1/auth/oauth/${provider}`}
      className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-border bg-card px-4 text-sm font-medium transition-colors hover:border-brand/60"
    >
      Continue with {label}
    </a>
  );
}

export default function LoginPage() {
  const { setToken } = useSession();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [providers, setProviders] = useState<Providers | null>(null);

  // OAuth callback intake: #token=… or #access_token=… (hash cleared after).
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const t = hash.get("token") ?? hash.get("access_token");
    if (t && looksLikeToken(t)) {
      setToken(t);
      window.history.replaceState(null, "", window.location.pathname);
      router.replace("/console");
    }
  }, [setToken, router]);

  useEffect(() => {
    let live = true;
    fetch(`${API_URL}/v1/auth/providers`)
      .then((r) => (r.ok ? r.json() : { github: false, google: false }))
      .then((p: Partial<Providers>) => {
        if (live) setProviders({ github: p.github === true, google: p.google === true });
      })
      .catch(() => {
        if (live) setProviders({ github: false, google: false });
      });
    return () => {
      live = false;
    };
  }, []);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const mail = email.trim();
    if (!mail) {
      setError("Enter your email address.");
      return;
    }
    if (!password) {
      setError("Enter your password.");
      return;
    }
    if (mode === "signup" && (password.length < 12 || password.length > 128)) {
      setError("Password must be 12–128 characters.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`${API_URL}/v1/auth/${mode === "signup" ? "signup" : "login"}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: mail, password }),
      });
      const body: unknown = await res.json().catch(() => null);
      if (!res.ok || !body || typeof body !== "object" || !("token" in body)) {
        setError(apiErrorMessage(body));
        return;
      }
      const token = (body as { token: unknown }).token;
      if (typeof token !== "string" || !looksLikeToken(token)) {
        setError("The server returned an invalid session. Try again.");
        return;
      }
      setToken(token);
      router.replace("/console");
    } catch {
      setError("Could not reach the API. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-[480px] py-16">
      <h1 className="text-4xl font-semibold tracking-[-0.01em]">
        {mode === "signin" ? "Sign in." : "Create your account."}
      </h1>
      <p className="mt-3 text-muted-foreground">
        {mode === "signin"
          ? "Welcome back. Sign in to manage your waitlists."
          : "Sign up with an email and password to get started."}
      </p>

      <Tabs
        value={mode}
        onValueChange={(v) => switchMode(v as Mode)}
        className="mt-8"
      >
        <TabsList aria-label="Sign in or sign up" className="grid w-full grid-cols-2 group-data-horizontal/tabs:h-12">
          <TabsTrigger value="signin">Sign in</TabsTrigger>
          <TabsTrigger value="signup">Sign up</TabsTrigger>
        </TabsList>
      </Tabs>

      <form onSubmit={submit} className="mt-6 grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 bg-card"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            placeholder={mode === "signup" ? "12+ characters" : "Your password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-11 bg-card"
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" disabled={busy} className="min-h-11">
          {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Sign up"}
        </Button>
      </form>

      <div className="mt-8">
        <div className="flex items-center gap-3 text-[13px] text-muted-foreground">
          <span aria-hidden className="h-px flex-1 bg-border" />
          or continue with
          <span aria-hidden className="h-px flex-1 bg-border" />
        </div>
        <div className="mt-4 flex gap-3">
          <ProviderButton provider="github" label="GitHub" enabled={providers?.github === true} pending={providers === null} />
          <ProviderButton provider="google" label="Google" enabled={providers?.google === true} pending={providers === null} />
        </div>
      </div>
    </div>
  );
}
