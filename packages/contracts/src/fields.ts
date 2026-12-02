import { z } from "zod";

export const fieldTypes = [
  "text",
  "textarea",
  "email",
  "number",
  "select",
  "checkbox",
  "url",
  "phone",
] as const;

export type FieldType = (typeof fieldTypes)[number];

export const fieldSchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]*$/).max(64),
  label: z.string().min(1).max(200),
  placeholder: z.string().max(200).optional(),
  type: z.enum(fieldTypes),
  required: z.boolean().default(false),
  options: z.array(z.string().min(1).max(100)).max(50).optional(),
}).refine(
  (f) => (f.type === "select" ? (f.options?.length ?? 0) > 0 : f.options === undefined),
  { message: "options required for select, forbidden otherwise" }
);

export type Field = z.infer<typeof fieldSchema>;

export const waitlistFieldsSchema = z
  .array(fieldSchema)
  .max(20)
  .superRefine((fields, ctx) => {
    const seen = new Set<string>();
    for (const f of fields) {
      if (seen.has(f.key)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `duplicate field key: ${f.key}` });
        break;
      }
      seen.add(f.key);
    }
  });

const E164 = /^\+?[1-9]\d{6,14}$/;

export function zodForField(field: Field): z.ZodTypeAny {
  switch (field.type) {
    case "text":
      return z.string().trim().min(1).max(1000);
    case "textarea":
      return z.string().trim().min(1).max(5000);
    case "email":
      return z.string().trim().email().max(320);
    case "number":
      return z.number().finite();
    case "select":
      return z.enum(field.options as [string, ...string[]]);
    case "checkbox":
      return z.boolean();
    case "url":
      return z.string().trim().url().max(2000).refine(
        (u) => u.startsWith("http://") || u.startsWith("https://"),
        { message: "only http/https urls allowed" }
      );
    case "phone":
      return z.string().trim().regex(E164, { message: "must be E.164" });
  }
}

export function joinDataSchema(fields: Field[]) {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const field of fields) {
    const base = zodForField(field);
    shape[field.key] = field.required ? base : base.optional();
  }
  return z.object(shape).strict();
}
