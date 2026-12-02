// Pure auth helpers shared by the API. WebCrypto only (SubtleCrypto +
// getRandomValues), so this runs unchanged in Workers and in bun/node.
// Nothing here touches bindings, env, or the database.

export const PASSWORD_ITERATIONS = 600_000;
export const PASSWORD_SALT_BYTES = 16;
export const PASSWORD_KEYLEN_BYTES = 32;

export const SESSION_TOKEN_BYTES = 32;
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export const OAUTH_STATE_BYTES = 32;
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

// Fixed salt for the unknown-user login path. The derived value is thrown
// away; its only purpose is to burn the same PBKDF2 cost as a real check so
// unknown emails are not measurably faster than wrong passwords.
export const DUMMY_SALT_HEX = "00000000000000000000000000000000";
export const DUMMY_HASH_HEX =
  "0000000000000000000000000000000000000000000000000000000000000000";

const te = new TextEncoder();

export function base64UrlEncode(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function base64UrlDecode(s: string): Uint8Array {
  const padded = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function hexToBytes(hex: string): Uint8Array {
  if (!/^[0-9a-fA-F]*$/.test(hex) || hex.length % 2 !== 0) {
    throw new Error("bad hex");
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export async function sha256Hex(input: string | Uint8Array): Promise<string> {
  const data = typeof input === "string" ? te.encode(input) : input;
  const digest = await crypto.subtle.digest("SHA-256", data as BufferSource);
  return bytesToHex(new Uint8Array(digest));
}

async function pbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", te.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations },
    key,
    PASSWORD_KEYLEN_BYTES * 8
  );
  return new Uint8Array(bits);
}

export async function hashPassword(
  password: string,
  saltHex: string,
  iterations = PASSWORD_ITERATIONS
): Promise<string> {
  const out = await pbkdf2(password, hexToBytes(saltHex), iterations);
  return bytesToHex(out);
}

export function randomSaltHex(): string {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(PASSWORD_SALT_BYTES)));
}

// Constant-time comparison over hex strings. Returns false (in equal time
// for equal-length inputs) rather than throwing on mismatch so password and
// token checks do not leak prefix information through timing.
export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyPassword(
  password: string,
  saltHex: string,
  expectedHex: string,
  iterations = PASSWORD_ITERATIONS
): Promise<boolean> {
  let candidate: string;
  try {
    candidate = await hashPassword(password, saltHex, iterations);
  } catch {
    return false;
  }
  return timingSafeEqualHex(candidate, expectedHex);
}

export function newSessionToken(): string {
  return base64UrlEncode(crypto.getRandomValues(new Uint8Array(SESSION_TOKEN_BYTES)));
}

export function sessionPrefix(token: string): string {
  return token.slice(0, 8);
}

export function newOAuthState(): string {
  return base64UrlEncode(crypto.getRandomValues(new Uint8Array(OAUTH_STATE_BYTES)));
}

export function newCodeVerifier(): string {
  return base64UrlEncode(crypto.getRandomValues(new Uint8Array(SESSION_TOKEN_BYTES)));
}

// PKCE S256 challenge: BASE64URL-ENCODE(SHA256(ascii(verifier))).
export async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", te.encode(verifier));
  return base64UrlEncode(new Uint8Array(digest));
}

// Console login target. Accepts either the console origin
// (https://console.example.com) or the full login page URL
// (https://console.example.com/console/login); the session id always travels
// in the fragment, never in the query string.
export function consoleLoginUrl(consoleUrl: string, sessionId: string): string {
  const base = consoleUrl.replace(/\/+$/, "");
  const page = base.endsWith("/console/login") ? base : `${base}/console/login`;
  return `${page}#token=${sessionId}`;
}
