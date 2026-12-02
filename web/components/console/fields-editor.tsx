"use client";

import { useState } from "react";
import { fieldTypes, waitlistFieldsSchema, type Field, type FieldType } from "@entryio/contracts";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

function slug(label: string) {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 64);
}

type Draft = Field & { keyManuallySet?: boolean };

export function FieldsEditor({
  initial,
  onSave,
  busy,
}: {
  initial: Field[];
  onSave: (fields: Field[]) => void;
  busy: boolean;
}) {
  const [rows, setRows] = useState<Draft[]>(initial);
  const [error, setError] = useState<string | null>(null);

  function set(i: number, patch: Partial<Draft>) {
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  }

  function save() {
    const cleaned: Field[] = rows.map((f) => ({
      key: f.key,
      label: f.label,
      placeholder: f.placeholder,
      type: f.type,
      required: f.required,
      options: f.type === "select" ? (f.options ?? []).map((o) => o.trim()).filter(Boolean) : undefined,
    }));
    const parsed = waitlistFieldsSchema.safeParse(cleaned);
    if (!parsed.success) {
      setError(parsed.error.issues.map((i) => `${i.path.join(".") || "fields"} ${i.message}`).join("; "));
      return;
    }
    const keys = parsed.data.map((f) => (f as Field).key);
    if (new Set(keys).size !== keys.length) {
      setError("field keys must be unique");
      return;
    }
    setError(null);
    onSave(parsed.data as Field[]);
  }

  return (
    <div className="grid gap-3">
      {rows.map((f, i) => (
        <div key={i} className="grid gap-3 rounded-xl border border-border bg-card p-4 md:grid-cols-[1fr_1fr_160px_auto]">
          <div className="grid gap-1.5">
            <Label htmlFor={`f-label-${i}`}>Label</Label>
            <Input
              id={`f-label-${i}`}
              value={f.label}
              onChange={(e) => {
                const label = e.target.value;
                set(i, f.keyManuallySet ? { label } : { label, key: slug(label) });
              }}
              className="h-10 bg-background"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`f-key-${i}`}>Key</Label>
            <Input
              id={`f-key-${i}`}
              value={f.key}
              onChange={(e) => set(i, { key: e.target.value, keyManuallySet: true })}
              className="h-10 bg-background font-mono text-[13px]"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`f-type-${i}`}>Type</Label>
            <Select value={f.type} onValueChange={(v) => set(i, { type: v as FieldType })}>
              <SelectTrigger id={`f-type-${i}`} className="h-10 w-full bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {fieldTypes.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end gap-2">
            <span className="flex h-10 items-center gap-2 text-sm text-muted-foreground">
              <Checkbox
                checked={f.required ?? false}
                onCheckedChange={(v) => set(i, { required: v === true })}
                aria-label="Required"
              />
              Required
            </span>
            <Button variant="ghost" size="sm" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>
              Remove
            </Button>
          </div>
          {f.type === "select" && (
            <div className="grid gap-1.5 md:col-span-4">
              <Label htmlFor={`f-opts-${i}`}>Options, comma separated</Label>
              <Input
                id={`f-opts-${i}`}
                value={(f.options ?? []).join(", ")}
                onChange={(e) => set(i, { options: e.target.value.split(",") })}
                className="h-10 bg-background"
              />
            </div>
          )}
        </div>
      ))}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button
          variant="outline"
          onClick={() =>
            setRows((rs) => [...rs, { key: `field_${rs.length + 1}`, label: "", type: "text", required: false }])
          }
        >
          Add field
        </Button>
        <Button onClick={save} disabled={busy}>
          {busy ? "Saving…" : "Save fields"}
        </Button>
      </div>
      <p className="text-[13px] text-muted-foreground">
        Email is always collected and deduplicated — it never appears here. Removing a row hides the
        field; submitted values stay in entries.
      </p>
    </div>
  );
}
