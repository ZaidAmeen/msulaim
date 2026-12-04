import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type RecordField = {
  key: string;
  label: string;
  type?: "date" | "number" | "text" | "items";
  options?: string[];
};

type EditableItem = { item: string; quantity: string };

function parseItems(value: string | undefined): EditableItem[] {
  try {
    const parsed: unknown = JSON.parse(value ?? "[]");
    if (Array.isArray(parsed)) {
      const rows = parsed.filter(
        (row): row is EditableItem =>
          typeof row === "object" &&
          row !== null &&
          "item" in row &&
          "quantity" in row &&
          typeof row.item === "string" &&
          typeof row.quantity === "string",
      );
      if (rows.length) return rows;
    }
  } catch {
    // Keep an empty editable row if saved data is malformed.
  }
  return [{ item: "", quantity: "" }];
}

export function RecordActions({
  title,
  initial,
  fields,
  onSave,
  onDelete,
}: {
  title: string;
  initial: Record<string, string>;
  fields: RecordField[];
  onSave: (values: Record<string, string>) => Promise<unknown>;
  onDelete: () => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      await onSave(values);
      toast.success(`${title} updated.`);
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save changes.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete this ${title.toLowerCase()}? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await onDelete();
      toast.success(`${title} deleted.`);
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete this entry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-1">
      <Button type="button" variant="ghost" size="icon" title={`Edit ${title}`} aria-label={`Edit ${title}`} onClick={() => { setValues(initial); setOpen(true); }}>
        <Pencil />
      </Button>
      <Button type="button" variant="ghost" size="icon" title={`Delete ${title}`} aria-label={`Delete ${title}`} className="text-destructive" disabled={busy} onClick={() => void remove()}>
        <Trash2 />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit {title}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {fields.map((field) => (
              <label key={field.key} className="block space-y-1.5 text-sm font-medium">
                {field.label}
                {field.type === "items" ? (
                  <div className="space-y-2">
                    {parseItems(values[field.key]).map((row, index, rows) => {
                      const options = [...new Set([...(field.options ?? []), row.item].filter(Boolean))];
                      const updateRows = (next: EditableItem[]) =>
                        setValues({ ...values, [field.key]: JSON.stringify(next) });
                      return (
                        <div key={index} className="grid grid-cols-[minmax(0,1fr)_84px_36px] gap-2">
                          <select
                            className="field min-w-0"
                            value={row.item}
                            onChange={(event) => updateRows(rows.map((item, i) => i === index ? { ...item, item: event.target.value } : item))}
                          >
                            <option value="">Select item…</option>
                            {options.map((option) => <option key={option} value={option}>{option}</option>)}
                          </select>
                          <Input
                            type="number"
                            min="1"
                            step="1"
                            inputMode="numeric"
                            aria-label={`${field.label} quantity ${index + 1}`}
                            placeholder="Qty"
                            value={row.quantity}
                            onChange={(event) => updateRows(rows.map((item, i) => i === index ? { ...item, quantity: event.target.value } : item))}
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Remove ${field.label.toLowerCase()} ${index + 1}`}
                            disabled={rows.length === 1}
                            onClick={() => updateRows(rows.filter((_, i) => i !== index))}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      );
                    })}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setValues({ ...values, [field.key]: JSON.stringify([...parseItems(values[field.key]), { item: "", quantity: "" }]) })}
                    >
                      <Plus /> Add item
                    </Button>
                  </div>
                ) : field.options ? (
                  <select
                    className="field"
                    value={values[field.key] ?? ""}
                    onChange={(event) => setValues({ ...values, [field.key]: event.target.value })}
                  >
                    {[...new Set([...field.options, values[field.key] ?? ""].filter(Boolean))].map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                ) : (
                  <Input
                    className="text-sm"
                    type={field.type ?? "text"}
                    inputMode={field.type === "number" ? "numeric" : undefined}
                    value={values[field.key] ?? ""}
                    onChange={(event) => setValues({ ...values, [field.key]: event.target.value })}
                  />
                )}
              </label>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save changes"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}