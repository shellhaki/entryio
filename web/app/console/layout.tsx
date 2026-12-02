"use client";

import Image from "next/image";
import Link from "next/link";
import { redirect, usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { signOut, useSession } from "@/lib/session";

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const { token } = useSession();
  const pathname = usePathname();
  const onLogin = pathname === "/console/login";

  if (!token && !onLogin) redirect("/console/login");
  if (token && onLogin) redirect("/console");

  return (
    <div className="flex min-h-full flex-col bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b border-border bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-6 px-6">
          <Link href="/console" className="flex items-center">
            <Image src="/logo-lockup.png" alt="Entryio" width={138} height={39} className="h-6 w-auto" priority />
          </Link>
          {token && (
            <nav className="ml-2 flex items-center gap-6" aria-label="Console">
              <Link href="/console" className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground hover:underline">
                Waitlists
              </Link>
            </nav>
          )}
          <div className="ml-auto flex items-center gap-3">
            {token ? (
              <Button variant="ghost" size="sm" onClick={() => void signOut()}>
                Sign out
              </Button>
            ) : (
              <Link href="/" className="text-sm font-medium text-muted-foreground hover:text-foreground hover:underline">
                Back to site
              </Link>
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-6 py-12">{children}</main>
      <footer className="border-t border-border">
        <Separator />
        <p className="mx-auto max-w-[1200px] px-6 py-6 text-[13px] text-muted-foreground">
          Entryio console · MIT-licensed community project
        </p>
      </footer>
    </div>
  );
}
