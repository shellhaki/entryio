"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { HeroBeams } from "@/components/hero-beams";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

const FIELD_TYPES = [
  "text",
  "textarea",
  "email",
  "number",
  "select",
  "checkbox",
  "url",
  "phone",
] as const;

const QUEUE_ROWS = [
  { email: "ada@example.com", note: "company_size" },
  { email: "grace@example.com", note: "use_case" },
  { email: "linus@example.com", note: "company_size" },
  { email: "margaret@example.com", note: "use_case" },
] as const;

const CURL = `curl -X POST API_BASE/v1/waitlists/WAITLIST_ID/entries \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: pk_YOUR_KEY" \\
  -d '{"email":"ada@example.com","data":{}}'`;

function CopyCurl() {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(CURL);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-4 py-2">
        <p className="text-[13px] font-medium">curl</p>
        <Button variant="ghost" size="sm" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-6">
        <code>{CURL}</code>
      </pre>
    </div>
  );
}

function ConsoleLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-block py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground hover:underline"
    >
      {children}
    </Link>
  );
}

export default function Home() {
  return (
    <div className="flex min-h-full flex-col bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b border-border bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-8 px-6">
          <a href="#top" className="flex shrink-0 items-center" aria-label="Entryio home">
            <Image
              src="/logo-lockup.png"
              alt="Entryio"
              width={230}
              height={65}
              className="h-8 w-auto"
              priority
            />
          </a>
          <nav className="hidden items-center gap-6 md:flex" aria-label="Site">
            <a
              href="#product"
              className="py-2 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground hover:underline"
            >
              Product
            </a>
            <span className="py-2 text-[13px] font-medium text-muted-foreground/60">
              Docs [NEED: url]
            </span>
            <span className="py-2 text-[13px] font-medium text-muted-foreground/60">
              GitHub [NEED: url]
            </span>
          </nav>
          <div className="ml-auto">
            <Link href="/console" className={cn(buttonVariants({ size: "sm" }), "min-h-11")}>
              Open the console
            </Link>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        <section className="relative overflow-hidden">
          <HeroBeams />
          <div className="relative mx-auto max-w-[1200px] px-6 py-24 md:py-36">
            <p className="mb-4 inline-block rounded-full border border-border bg-card px-3 py-1 text-[13px] font-medium text-muted-foreground">
              Free · Open source · <span className="text-foreground">MIT</span>
            </p>
            <h1 className="max-w-[16ch] text-6xl leading-[1.0] font-semibold tracking-[-0.03em] md:text-[96px]">
              Waitlists without the{" "}
              <span className="text-brand">backend.</span>
            </h1>
            <p className="mt-6 max-w-[34em] text-lg text-muted-foreground">
              Entryio is a free, open-source waitlist API. Define your fields,
              collect signups from your own site, read submissions from your
              server.
            </p>
            <div className="mt-8">
              <Link href="/console" className={cn(buttonVariants({ size: "lg" }), "min-h-11")}>
                Open the console
                <ArrowRight data-icon="inline-end" />
              </Link>
            </div>
            <div className="mt-16 max-w-[640px]">
              <div className="overflow-hidden rounded-xl border border-border bg-card">
                <div className="border-b border-border px-5 py-3">
                  <p className="text-[13px] font-medium">The line</p>
                </div>
                <ul className="grid list-none gap-0 p-0">
                  {QUEUE_ROWS.map((row, i) => (
                    <li
                      key={row.email}
                      className="flex flex-wrap items-baseline gap-x-3 border-b border-border px-5 py-3 text-sm last:border-b-0"
                    >
                      <span className="w-6 shrink-0 font-mono text-[13px] text-brand">
                        {i + 1}
                      </span>
                      <span className="font-medium">{row.email}</span>
                      <span className="font-mono text-[13px] text-muted-foreground">
                        {row.note}
                      </span>
                      <span className="ml-auto text-[13px] text-muted-foreground">
                        joined
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="mt-3 text-[13px] text-muted-foreground">
                The shape of the entries view in the console, with sample
                addresses. The API answers joined or already_joined.
              </p>
            </div>
          </div>
        </section>

        <section id="product" className="mx-auto max-w-[1200px] scroll-mt-16 px-6 py-24 md:py-32">
          <h2 className="max-w-[20ch] text-4xl leading-[1.15] font-semibold tracking-[-0.01em] md:text-[48px]">
            Built from the console.
          </h2>
          <p className="mt-4 max-w-[640px] text-lg text-muted-foreground">
            Each block below follows the part it describes. Open the console
            to use the real one.
          </p>

          <div className="mt-16 grid gap-24">
            <div>
              <h3 className="text-2xl leading-[1.3] font-semibold tracking-[-0.01em]">
                Custom fields
              </h3>
              <p className="mt-2 max-w-[640px] text-base text-muted-foreground">
                Eight typed fields, up to 20 per waitlist. Email is always
                collected and deduplicated, so it never appears here.
              </p>
              <div className="mt-6 rounded-xl border border-border bg-card p-5">
                <div className="flex flex-wrap gap-2">
                  {FIELD_TYPES.map((t) => (
                    <Badge key={t} variant="secondary">
                      {t}
                    </Badge>
                  ))}
                </div>
                <p className="mt-4 text-[13px] text-muted-foreground">
                  label, key, type, required. Select fields carry their own
                  options.
                </p>
              </div>
              <p className="mt-4">
                <ConsoleLink href="/console/new">Define fields in the console</ConsoleLink>
              </p>
            </div>

            <div>
              <h3 className="text-2xl leading-[1.3] font-semibold tracking-[-0.01em]">
                Entries, newest first
              </h3>
              <p className="mt-2 max-w-[640px] text-base text-muted-foreground">
                Submissions arrive newest first over cursor pages, and leave
                as CSV whenever you want them out.
              </p>
              <div className="mt-6 overflow-hidden rounded-xl border border-border bg-card">
                <ul className="grid list-none gap-0 p-0">
                  {QUEUE_ROWS.slice(0, 3).map((row, i) => (
                    <li
                      key={row.email}
                      className="flex flex-wrap items-baseline gap-x-3 border-b border-border px-5 py-3 text-sm last:border-b-0"
                    >
                      <span className="w-6 shrink-0 font-mono text-[13px] text-brand">
                        {i + 1}
                      </span>
                      <span className="font-medium">{row.email}</span>
                      <span className="font-mono text-[13px] text-muted-foreground">
                        {row.note}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="flex items-center justify-between border-t border-border px-5 py-3">
                  <p className="text-[13px] text-muted-foreground">
                    cursor pages · CSV export
                  </p>
                </div>
              </div>
              <p className="mt-4">
                <ConsoleLink href="/console">Read entries in the console</ConsoleLink>
              </p>
            </div>

            <div>
              <h3 className="text-2xl leading-[1.3] font-semibold tracking-[-0.01em]">
                Two keys, two jobs
              </h3>
              <p className="mt-2 max-w-[640px] text-base text-muted-foreground">
                Publishable keys join from the browser. Secret keys read
                submissions from your server only. The full value shows once,
                then never again.
              </p>
              <ul className="mt-6 grid list-none gap-2 p-0">
                <li className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-border bg-card px-5 py-3 text-sm">
                  <code className="font-mono text-[13px]">pk_…</code>
                  <span className="text-[13px] text-muted-foreground">publishable</span>
                  <span className="w-full text-[13px] text-muted-foreground sm:ml-auto sm:w-auto">
                    joins from the browser
                  </span>
                </li>
                <li className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-border bg-card px-5 py-3 text-sm">
                  <code className="font-mono text-[13px]">sk_…</code>
                  <span className="text-[13px] text-muted-foreground">secret</span>
                  <span className="w-full text-[13px] text-muted-foreground sm:ml-auto sm:w-auto">
                    reads from your server
                  </span>
                </li>
              </ul>
              <p className="mt-4">
                <ConsoleLink href="/console">Manage keys in the console</ConsoleLink>
              </p>
            </div>

            <div id="embed" className="scroll-mt-24">
              <h3 className="text-2xl leading-[1.3] font-semibold tracking-[-0.01em]">
                Paste the snippet
              </h3>
              <p className="mt-2 max-w-[640px] text-base text-muted-foreground">
                One endpoint for every signup: POST /v1/waitlists/:id/entries
                with your key in the header.
              </p>
              <div className="mt-6">
                <CopyCurl />
              </div>
              <p className="mt-4">
                <ConsoleLink href="/console">Get your snippet in the console</ConsoleLink>
              </p>
            </div>
          </div>
        </section>

        <section className="border-t border-border">
          <div className="mx-auto max-w-[1200px] px-6 py-24 md:py-32">
            <h2 className="max-w-[20ch] text-4xl leading-[1.15] font-semibold tracking-[-0.01em] md:text-[48px]">
              Three steps to a waitlist.
            </h2>
            <div className="mt-12">
              <div className="border-t border-border py-8">
                <h3 className="text-xl leading-[1.3] font-semibold tracking-[-0.01em]">
                  Define your fields
                </h3>
                <p className="mt-2 max-w-[640px] text-base text-muted-foreground">
                  Create a waitlist in the console and pick up to 20 typed
                  fields for the answers you need.
                </p>
                <p className="mt-3">
                  <ConsoleLink href="/console/new">Create a waitlist</ConsoleLink>
                </p>
              </div>
              <div className="border-t border-border py-8">
                <h3 className="text-xl leading-[1.3] font-semibold tracking-[-0.01em]">
                  Collect signups
                </h3>
                <p className="mt-2 max-w-[640px] text-base text-muted-foreground">
                  Post email and data from your own site with a publishable
                  key. Duplicates answer already_joined.
                </p>
                <p className="mt-3">
                  <ConsoleLink href="#embed">See the snippet</ConsoleLink>
                </p>
              </div>
              <div className="border-y border-border py-8">
                <h3 className="text-xl leading-[1.3] font-semibold tracking-[-0.01em]">
                  Read submissions
                </h3>
                <p className="mt-2 max-w-[640px] text-base text-muted-foreground">
                  Pull entries from your server with a secret key, or export
                  CSV straight from the console.
                </p>
                <p className="mt-3">
                  <ConsoleLink href="/console">Open the console</ConsoleLink>
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="border-t border-border">
          <div className="mx-auto flex max-w-[1200px] flex-col items-center px-6 py-24 text-center md:py-32">
            <Image
              src="/mark.png"
              alt=""
              width={160}
              height={160}
              className="h-12 w-auto"
            />
            <h2 className="mt-8 max-w-[20ch] text-4xl leading-[1.15] font-semibold tracking-[-0.01em] md:text-[48px]">
              Start collecting signups.
            </h2>
            <p className="mt-4 max-w-[640px] text-lg text-muted-foreground">
              Create a waitlist, paste the snippet, read the entries. Free and
              open source under MIT.
            </p>
            <div className="mt-8">
              <Link href="/console" className={cn(buttonVariants({ size: "lg" }), "min-h-11")}>
                Open the console
                <ArrowRight data-icon="inline-end" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto max-w-[1200px] px-6 py-16">
          <div className="grid gap-12 md:grid-cols-[1fr_2fr]">
            <div>
              <Image
                src="/logo-lockup.png"
                alt="Entryio"
                width={138}
                height={39}
                style={{ height: 24, width: "auto" }}
              />
              <p className="mt-4 max-w-[32ch] text-[13px] text-muted-foreground">
                Waitlist-as-a-service. MIT-licensed community project.
              </p>
            </div>
            <nav className="grid grid-cols-2 gap-8 sm:grid-cols-3" aria-label="Footer">
              <div>
                <p className="text-[13px] font-medium">Product</p>
                <ul className="mt-3 grid list-none gap-2 p-0">
                  <li>
                    <ConsoleLink href="/console">Console</ConsoleLink>
                  </li>
                  <li>
                    <ConsoleLink href="/console/new">New waitlist</ConsoleLink>
                  </li>
                </ul>
              </div>
              <div>
                <p className="text-[13px] font-medium">Resources</p>
                <ul className="mt-3 grid list-none gap-2 p-0">
                  <li className="text-sm text-muted-foreground/60">
                    Docs [NEED: url]
                  </li>
                  <li className="text-sm text-muted-foreground/60">
                    API reference [NEED: url]
                  </li>
                </ul>
              </div>
              <div>
                <p className="text-[13px] font-medium">Project</p>
                <ul className="mt-3 grid list-none gap-2 p-0">
                  <li className="text-sm text-muted-foreground/60">
                    GitHub [NEED: url]
                  </li>
                  <li className="text-sm text-muted-foreground">
                    MIT License
                  </li>
                </ul>
              </div>
            </nav>
          </div>
          <Separator className="mt-12" />
          <p className="mt-6 text-[13px] text-muted-foreground">
            © 2026 Entryio · Free · Open source · MIT
          </p>
        </div>
      </footer>
    </div>
  );
}
