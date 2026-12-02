import { describe, expect, test } from "bun:test";
import { waitlistFieldsSchema } from "./fields.js";
import { createWaitlistSchema } from "./schemas.js";

const textField = (key: string) => ({ key, label: "L", type: "text" as const });

describe("waitlist field keys", () => {
  test("duplicate keys fail", () => {
    expect(waitlistFieldsSchema.safeParse([textField("a"), textField("a")]).success).toBe(false);
  });
  test("distinct keys pass", () => {
    expect(waitlistFieldsSchema.safeParse([textField("a"), textField("b")]).success).toBe(true);
  });
});

describe("confirmation email conditions", () => {
  test("disabled without subject/body passes", () => {
    const r = createWaitlistSchema.safeParse({
      name: "N",
      confirmation_email: { enabled: false },
    });
    expect(r.success).toBe(true);
  });
  test("enabled without subject/body fails", () => {
    const r = createWaitlistSchema.safeParse({
      name: "N",
      confirmation_email: { enabled: true },
    });
    expect(r.success).toBe(false);
  });
  test("enabled with subject/body and snake reply_to passes", () => {
    const r = createWaitlistSchema.safeParse({
      name: "N",
      confirmation_email: { enabled: true, subject: "Hi", body: "Hello", reply_to: "a@b.com" },
    });
    expect(r.success).toBe(true);
  });
  test("bad reply_to fails", () => {
    const r = createWaitlistSchema.safeParse({
      name: "N",
      confirmation_email: { enabled: true, subject: "Hi", body: "Hello", reply_to: "nope" },
    });
    expect(r.success).toBe(false);
  });
});

describe("allowed origins", () => {
  const base = { name: "N" };
  test("empty string fails", () => {
    expect(createWaitlistSchema.safeParse({ ...base, allowed_origins: [""] }).success).toBe(false);
  });
  test("garbage fails", () => {
    expect(createWaitlistSchema.safeParse({ ...base, allowed_origins: ["not-a-url"] }).success).toBe(false);
  });
  test("origin with path fails", () => {
    expect(
      createWaitlistSchema.safeParse({ ...base, allowed_origins: ["https://example.com/join"] }).success
    ).toBe(false);
  });
  test("host with port passes", () => {
    expect(
      createWaitlistSchema.safeParse({ ...base, allowed_origins: ["http://localhost:3000"] }).success
    ).toBe(true);
  });
});
