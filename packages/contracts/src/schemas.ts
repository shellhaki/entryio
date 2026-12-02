import { z } from "zod";
import { joinDataSchema, waitlistFieldsSchema, type Field } from "./fields.js";

export const emailSchema = z.string().trim().toLowerCase().email().max(320);

export function joinBodySchema(fields: Field[]) {
  return z.object({
    email: emailSchema,
    data: joinDataSchema(fields),
  });
}

const originSchema = z
  .string()
  .trim()
  .min(1)
  .max(253)
  .refine(
    (v) => {
      try {
        const u = new URL(v);
        return (
          (u.protocol === "http:" || u.protocol === "https:") &&
          !u.username &&
          !u.password &&
          u.pathname === "/" &&
          !u.search &&
          !u.hash
        );
      } catch {
        return false;
      }
    },
    {
      message: "must be a valid http(s) origin (scheme://host[:port], no path)",
    }
  );

export const createWaitlistSchema = z.object({
  name: z.string().trim().min(1).max(200),
  fields: waitlistFieldsSchema.default([]),
  allowed_origins: z.array(originSchema).max(20).default([]),
  confirmation_email: z
    .object({
      enabled: z.boolean().default(false),
      subject: z.string().min(1).max(200).optional(),
      body: z.string().min(1).max(20000).optional(),
      reply_to: z.string().trim().email().max(320).optional(),
    })
    .optional()
    .refine((v) => !v || !v.enabled || (!!v.subject && !!v.body), {
      message: "subject and body required when enabled",
    }),
});

export const updateWaitlistSchema = createWaitlistSchema.partial();

export const entriesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(100),
  cursor: z.string().max(500).optional(),
});

export const passwordSchema = z.string().min(12).max(128);

export const signupSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

export const authUserSchema = z.object({
  id: z.string(),
  email: z.string(),
});

export const authTokenSchema = z.object({
  token: z.string(),
  user: authUserSchema,
});

export const errorCodes = [
  "validation_failed",
  "invalid_key",
  "wrong_scope",
  "origin_not_allowed",
  "not_found",
  "conflict",
  "not_configured",
  "upstream_error",
  "rate_limited",
  "internal",
] as const;

export type ErrorCode = (typeof errorCodes)[number];

export type ErrorBody = {
  error: { code: string; message: string; fields?: Record<string, string> };
};

export function apiError(code: ErrorCode, message: string, fields?: Record<string, string>): ErrorBody {
  const error: ErrorBody["error"] = { code, message };
  if (fields) error.fields = fields;
  return { error };
}

export function zodToFields(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    fields[issue.path.join(".") || "body"] = issue.message;
  }
  return fields;
}
