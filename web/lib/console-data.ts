import { waitlistFieldsSchema, type Field } from "@entryio/contracts";
import { api, apiErrorMessage } from "./api";

export type Entry = { id: string; email: string; data: Record<string, unknown>; created_at: string };
export type Confirmation = { enabled: boolean; subject: string; body: string; reply_to?: string };
export type Waitlist = {
  id: string;
  name: string;
  fields: Field[];
  allowed_origins: string[];
  confirmation_email: Confirmation | null;
  created_at: string;
};
export type KeyRow = { id: string; type: "publishable" | "secret"; prefix: string; revoked: boolean; created_at: string };

async function unwrap<T>(p: Promise<{ data?: T; error?: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error || !data) throw new Error(apiErrorMessage(error));
  return data;
}

function toWaitlist(w: {
  id: string;
  name: string;
  fields: unknown[];
  allowed_origins: string[];
  confirmation_email?: unknown;
  created_at: string;
}): Waitlist {
  const fields = waitlistFieldsSchema.safeParse(w.fields);
  if (!fields.success) throw new Error("bad waitlist shape");
  const ce = w.confirmation_email;
  const confirmation =
    ce && typeof ce === "object" && "enabled" in ce
      ? {
          enabled: (ce as { enabled?: unknown }).enabled === true,
          subject: String((ce as { subject?: unknown }).subject ?? ""),
          body: String((ce as { body?: unknown }).body ?? ""),
          ...("reply_to" in ce && typeof (ce as { reply_to?: unknown }).reply_to === "string"
            ? { reply_to: (ce as { reply_to: string }).reply_to }
            : {}),
        }
      : null;
  return {
    id: w.id,
    name: w.name,
    fields: fields.data,
    allowed_origins: w.allowed_origins,
    confirmation_email: confirmation,
    created_at: w.created_at,
  };
}

export function listWaitlists(token: string): Promise<{ waitlists: Waitlist[] }> {
  return unwrap(api(token).GET("/v1/console/waitlists")).then((d) => ({
    waitlists: (d.waitlists ?? []).map(toWaitlist),
  }));
}

export function waitlistById(token: string, id: string): Promise<Waitlist> {
  return listWaitlists(token).then((d) => {
    const found = d.waitlists.find((w) => w.id === id);
    if (!found) throw new Error("unknown waitlist");
    return found;
  });
}

export function entriesPage(
  token: string,
  id: string,
  cursor?: string | null
): Promise<{ entries: Entry[]; next_cursor: string | null }> {
  return unwrap(
    api(token).GET("/v1/console/waitlists/{id}/entries", {
      params: { path: { id } },
      query: cursor ? { limit: 100, cursor } : { limit: 100 },
    })
  );
}

export function listKeys(token: string, id: string): Promise<{ keys: KeyRow[] }> {
  return unwrap(api(token).GET("/v1/console/waitlists/{id}/keys", { params: { path: { id } } })).then((d) => ({
    keys: (d.keys ?? []) as KeyRow[],
  }));
}
