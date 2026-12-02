const te = new TextEncoder();

export const KEY_PREFIXES = { publishable: "pk_", secret: "sk_" } as const;

export type KeyType = keyof typeof KEY_PREFIXES;

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", te.encode(input));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomToken(bytes = 32): string {
  const buf = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...buf)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function issueKey(type: KeyType) {
  const full = KEY_PREFIXES[type] + randomToken();
  return { full, hash: await sha256Hex(full), prefix: full.slice(0, 8) };
}

export function publicId(prefix: string, length = 10): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  const buf = crypto.getRandomValues(new Uint8Array(length));
  let id = prefix;
  for (const b of buf) id += alphabet[b % alphabet.length];
  return id;
}
