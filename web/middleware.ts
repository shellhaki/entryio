import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Console-subdomain routing: `console.<apex>/<path>` serves `/console/<path>`.
 * The apex host keeps working unchanged (no forced redirect).
 */
export function middleware(req: NextRequest): NextResponse {
  const host = req.headers.get("host") ?? "";
  if (!host.startsWith("console.")) return NextResponse.next();

  const { pathname } = req.nextUrl;
  if (
    pathname.startsWith("/console") ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/api/") ||
    pathname === "/favicon.ico" ||
    /\.[a-zA-Z0-9]+$/.test(pathname.split("/").pop() ?? "")
  ) {
    return NextResponse.next();
  }
  return NextResponse.rewrite(new URL(`/console${pathname}`, req.url));
}

export const config = {
  matcher: ["/((?!_next/|api/|favicon.ico).*)"],
};
