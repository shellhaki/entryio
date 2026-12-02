import { describe, expect, test } from "bun:test";
import {
  consoleLoginUrl,
  DUMMY_HASH_HEX,
  DUMMY_SALT_HEX,
  errorCodes,
  hashPassword,
  loginSchema,
  newCodeVerifier,
  newOAuthState,
  newSessionToken,
  pkceChallenge,
  sessionPrefix,
  sha256Hex,
  signupSchema,
  timingSafeEqualHex,
  verifyPassword,
} from "./index.js";

const FAST_ITERS = 1000;

describe("password rules", () => {
  test("11 chars fail", () => {
    expect(signupSchema.safeParse({ email: "a@b.com", password: "x".repeat(11) }).success).toBe(false);
  });
  test("12 chars pass", () => {
    expect(signupSchema.safeParse({ email: "a@b.com", password: "x".repeat(12) }).success).toBe(true);
  });
  test("128 chars pass", () => {
    expect(signupSchema.safeParse({ email: "a@b.com", password: "x".repeat(128) }).success).toBe(true);
  });
  test("129 chars fail", () => {
    expect(signupSchema.safeParse({ email: "a@b.com", password: "x".repeat(129) }).success).toBe(false);
  });
  test("login accepts any non-empty password (401, not 400, on mismatch)", () => {
    expect(loginSchema.safeParse({ email: "a@b.com", password: "short" }).success).toBe(true);
    expect(loginSchema.safeParse({ email: "a@b.com", password: "" }).success).toBe(false);
  });
  test("emails normalize to lowercase", () => {
    const r = signupSchema.safeParse({ email: "A@B.com", password: "x".repeat(12) });
    expect(r.success && r.data.email).toBe("a@b.com");
  });
});

describe("error codes", () => {
  test("auth codes present", () => {
    for (const code of ["conflict", "not_configured", "upstream_error"] as const) {
      expect(errorCodes).toContain(code);
    }
  });
});

describe("password hashing (real WebCrypto)", () => {
  test("roundtrip verifies", async () => {
    const salt = "0f".repeat(16);
    const hash = await hashPassword("correct-horse-123", salt, FAST_ITERS);
    expect(await verifyPassword("correct-horse-123", salt, hash, FAST_ITERS)).toBe(true);
  });
  test("wrong password fails", async () => {
    const salt = "0f".repeat(16);
    const hash = await hashPassword("correct-horse-123", salt, FAST_ITERS);
    expect(await verifyPassword("wrong-password-xyz", salt, hash, FAST_ITERS)).toBe(false);
  });
  test("different salts differ", async () => {
    const a = await hashPassword("same-password-123", "aa".repeat(16), FAST_ITERS);
    const b = await hashPassword("same-password-123", "bb".repeat(16), FAST_ITERS);
    expect(a).not.toBe(b);
  });
  test("malformed salt verifies false, never throws", async () => {
    expect(await verifyPassword("whatever-password", "not-hex!!", "00".repeat(32), FAST_ITERS)).toBe(
      false
    );
  });
  test("dummy unknown-user derivation runs and mismatches", async () => {
    const derived = await hashPassword("any-password-123", DUMMY_SALT_HEX, FAST_ITERS);
    expect(timingSafeEqualHex(derived, DUMMY_HASH_HEX)).toBe(false);
    expect(derived.length).toBe(64);
  });
});

describe("timing-safe compare", () => {
  test("equal passes, mismatch and length mismatch fail", () => {
    expect(timingSafeEqualHex("ab".repeat(32), "ab".repeat(32))).toBe(true);
    expect(timingSafeEqualHex("ab".repeat(32), "ac".repeat(32))).toBe(false);
    expect(timingSafeEqualHex("ab", "ab".repeat(32))).toBe(false);
  });
});

describe("session tokens", () => {
  test("32 random bytes, url-safe, prefix is leading chars", () => {
    const t = newSessionToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(newSessionToken()).not.toBe(t);
    expect(sessionPrefix(t)).toBe(t.slice(0, 8));
  });
  test("sha-256 at rest is deterministic hex", async () => {
    expect(await sha256Hex("token")).toBe(await sha256Hex("token"));
    expect(await sha256Hex("token")).toMatch(/^[0-9a-f]{64}$/);
    expect(await sha256Hex("a")).not.toBe(await sha256Hex("b"));
  });
});

describe("oauth state / PKCE (real WebCrypto)", () => {
  test("state is 32 random url-safe bytes", () => {
    expect(newOAuthState()).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(newCodeVerifier()).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
  test("PKCE S256 matches independently computed digest", async () => {
    // BASE64URL(SHA256(ascii("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"))).
    // Cross-checked with sha256sum, python hashlib, and node:crypto — all
    // agree on 13d31e96...f9c3, i.e. the challenge below.
    await expect(
      pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")
    ).resolves.toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });
  test("state hash is deterministic for server-side lookup", async () => {
    const s = newOAuthState();
    expect(await sha256Hex(s)).toBe(await sha256Hex(s));
  });
});

describe("console login url", () => {
  test("origin form appends path, fragment carries token", () => {
    const u = consoleLoginUrl("https://console.example.com", "sess123");
    expect(u).toBe("https://console.example.com/console/login#token=sess123");
    expect(new URL(u).search).toBe("");
  });
  test("full login-page form does not double the path", () => {
    expect(consoleLoginUrl("http://localhost:3000/console/login", "sess123")).toBe(
      "http://localhost:3000/console/login#token=sess123"
    );
  });
});
