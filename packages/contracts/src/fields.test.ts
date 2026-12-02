import { describe, expect, test } from "bun:test";
import {
  fieldSchema,
  joinDataSchema,
  waitlistFieldsSchema,
  zodForField,
  type Field,
} from "./fields.js";
import { joinBodySchema } from "./schemas.js";

const select: Field = {
  key: "company_size",
  label: "Company size",
  type: "select",
  required: true,
  options: ["1-10", "10-50", "50+"],
};

describe("field definitions", () => {
  test("select without options fails", () => {
    const r = fieldSchema.safeParse({ key: "a", label: "A", type: "select", required: true });
    expect(r.success).toBe(false);
  });
  test("options on non-select fails", () => {
    const r = fieldSchema.safeParse({ key: "a", label: "A", type: "text", options: ["x"] });
    expect(r.success).toBe(false);
  });
  test("bad key fails", () => {
    const r = fieldSchema.safeParse({ key: "Bad Key", label: "A", type: "text" });
    expect(r.success).toBe(false);
  });
  test("21 fields fail", () => {
    const many = Array.from({ length: 21 }, (_, i) => ({ key: `f${i}`, label: "F", type: "text" as const }));
    expect(waitlistFieldsSchema.safeParse(many).success).toBe(false);
  });
  test("required defaults to false", () => {
    const r = fieldSchema.safeParse({ key: "a", label: "A", type: "text" });
    expect(r.success && r.data.required).toBe(false);
  });
});

describe("per-type rules", () => {
  test("text trims and caps at 1000", () => {
    const s = zodForField({ key: "a", label: "A", type: "text", required: true });
    expect(s.parse("  hi  ")).toBe("hi");
    expect(() => s.parse("x".repeat(1001))).toThrow();
  });
  test("textarea caps at 5000", () => {
    const s = zodForField({ key: "a", label: "A", type: "textarea", required: true });
    expect(() => s.parse("x".repeat(5001))).toThrow();
  });
  test("email rejects garbage", () => {
    const s = zodForField({ key: "a", label: "A", type: "email", required: true });
    expect(() => s.parse("nope")).toThrow();
  });
  test("number rejects NaN and Infinity", () => {
    const s = zodForField({ key: "a", label: "A", type: "number", required: true });
    expect(() => s.parse(NaN)).toThrow();
    expect(() => s.parse(Infinity)).toThrow();
    expect(s.parse(2.75)).toBe(2.75);
  });
  test("select only allows options", () => {
    const s = zodForField(select);
    expect(s.parse("10-50")).toBe("10-50");
    expect(() => s.parse("huge")).toThrow();
  });
  test("url requires http/https", () => {
    const s = zodForField({ key: "a", label: "A", type: "url", required: true });
    expect(s.parse("https://example.com")).toBe("https://example.com");
    expect(() => s.parse("ftp://example.com")).toThrow();
  });
  test("phone requires E.164", () => {
    const s = zodForField({ key: "a", label: "A", type: "phone", required: true });
    expect(s.parse("+14155552671")).toBe("+14155552671");
    expect(() => s.parse("555-1234")).toThrow();
  });
});

describe("join body", () => {
  test("optional fields may be missing, unknown keys rejected", () => {
    const schema = joinBodySchema([
      select,
      { key: "note", label: "Note", type: "text", required: false },
    ]);
    const ok = schema.safeParse({ email: "Ada@Example.com", data: { company_size: "10-50" } });
    expect(ok.success).toBe(true);
    const bad = schema.safeParse({ email: "a@b.com", data: { company_size: "10-50", extra: 1 } });
    expect(bad.success).toBe(false);
  });
  test("missing required field fails", () => {
    const schema = joinBodySchema([select]);
    expect(schema.safeParse({ email: "a@b.com", data: {} }).success).toBe(false);
  });
  test("email lowercases", () => {
    const schema = joinBodySchema([]);
    const r = schema.safeParse({ email: "Ada@Example.com", data: {} });
    expect(r.success && r.data.email).toBe("ada@example.com");
  });
});
