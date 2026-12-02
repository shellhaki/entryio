import createClient, { type Client } from "openapi-fetch";
import type { paths } from "./api-types";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8787";

export type Api = Client<paths, `${string}/${string}`>;

export function api(token: string | null): Api {
  if (!token) throw new Error("signed out");
  return createClient<paths>({
    baseUrl: API_URL,
    headers: { Authorization: `Bearer ${token}` },
  });
}

export function apiErrorMessage(data: unknown): string {
  if (data && typeof data === "object" && "error" in data) {
    const e = (data as { error: { message?: unknown; fields?: Record<string, string> } }).error;
    const extra = e.fields ? `: ${Object.entries(e.fields).map(([k, v]) => `${k} ${v}`).join("; ")}` : "";
    return `${e.message ?? "request failed"}${extra}`;
  }
  return "request failed";
}
