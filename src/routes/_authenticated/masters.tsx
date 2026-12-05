import { createFileRoute, type ErrorComponentProps } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { boardQuery } from "@/lib/voucher-queries";
import { CLIENTS, EXTRA_PROCESSES, ITEMS, OUTSOURCE_PROCESSES, masterValues } from "@/lib/options";
import { replaceMasterOptions, type Board } from "@/lib/vouchers.functions";

type MasterType = "client" | "item" | "dprocess" | "process" | "partner" | "transporter";

const CATEGORIES: { type: MasterType; label: string }[] = [
  { type: "client", label: "Clients" },
  { type: "item", label: "Items" },
  { type: "dprocess", label: "Delivery work" },
  { type: "process", label: "Outsourcing" },
  { type: "partner", label: "Partners" },
  { type: "transporter", label: "Transporters" },
];

const PRESETS: Record<MasterType, readonly string[]> = {
  client: CLIENTS,
  item: ITEMS,
  dprocess: EXTRA_PROCESSES,
  process: OUTSOURCE_PROCESSES,
  partner: [],
  transporter: [],
};

const categoryLabel = (type: MasterType) => CATEGORIES.find((category) => category.type === type)?.label ?? "Masters";

function categoryValues(type: MasterType, board: Board): string[] {
  const saved: Record<MasterType, string[]> = {
    client: board.options.clients,
    item: board.options.items,
    dprocess: board.options.processes,
    process: board.options.outProcesses,
    partner: board.options.partners,
    transporter: board.options.transporters,
  };
  const activeDeliveryProcesses = board.deliveryVouchers
    .filter((entry) => !entry.archived)
    .map((entry) => entry.process)
    .filter((process) => !["finishing", "return"].includes(process.trim().toLowerCase()));
  const olderValues: Record<MasterType, string[]> = {
    client: board.clientVouchers.map((entry) => entry.clientName),
    item: [
      ...board.clientVouchers.flatMap((entry) => entry.items.map((item) => item.item)),
      ...board.deliveryVouchers.filter((entry) => !entry.archived).map((entry) => entry.item),
    ],
    dprocess: activeDeliveryProcesses,
    process: board.outsourcing.map((entry) => entry.process),
    partner: board.outsourcing.map((entry) => entry.partner),
    transporter: board.transport.map((entry) => entry.partner),
  };
  const configured = board.options.configured.includes(type);
  const source = configured ? saved[type] : [...saved[type], ...olderValues[type]];
  return masterValues(PRESETS[type], source, configured);
}

export const Route = createFileRoute("/_authenticated/masters")({
  head: () => ({
    meta: [
      { title: "Masters — M Sulaim" },
      { name: "description", content: "Manage the client, item, process and partner lists used by M Sulaim." },
      { property: "og:title", content: "Masters — M Sulaim" },
      { property: "og:description", content: "Maintain the business lists used in voucher and transport records." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(boardQuery),
  component: Masters,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <AppShell title="Masters">
      <div className="frost rounded-xl p-4 text-sm text-inkmuted">{(error as Error).message}</div>
    </AppShell>
  ),
});

function Masters() {
  const { data: board } = useSuspenseQuery(boardQuery);
  const queryClient = useQueryClient();
  const replaceOptions = useServerFn(replaceMasterOptions);
  const [active, setActive] = useState<MasterType>("client");
  const [drafts, setDrafts] = useState<Partial<Record<MasterType, string[]>>>({});
  const [newValue, setNewValue] = useState("");
  const [editing, setEditing] = useState<{ value: string; text: string } | null>(null);
  const baseline = categoryValues(active, board);
  const values = drafts[active] ?? baseline;
  const dirty = values.join("\n") !== baseline.join("\n");

  const save = useMutation({
    mutationFn: ({ type, entries }: { type: MasterType; entries: string[] }) =>
      replaceOptions({ data: { type, values: entries } }),
    onSuccess: async (_result, variables) => {
      await queryClient.invalidateQueries({ queryKey: ["board"] });
      setDrafts((current) => {
        const next = { ...current };
        delete next[variables.type];
        return next;
      });
      toast.success(`${categoryLabel(variables.type)} updated.`);
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not save this list."),
  });

  function updateValues(next: string[]) {
    setDrafts((current) => ({ ...current, [active]: next }));
  }

  function addValue() {
    const value = newValue.trim();
    if (!value) return;
    if (values.some((entry) => entry.toLowerCase() === value.toLowerCase())) {
      toast.error("That value is already in this list.");
      return;
    }
    updateValues([...values, value]);
    setNewValue("");
  }

  function renameValue() {
    if (!editing) return;
    const text = editing.text.trim();
    if (!text) return;
    if (values.some((entry) => entry !== editing.value && entry.toLowerCase() === text.toLowerCase())) {
      toast.error("That value is already in this list.");
      return;
    }
    updateValues(values.map((entry) => entry === editing.value ? text : entry));
    setEditing(null);
  }

  return (
    <AppShell title="Masters" subtitle="Business lists">
      <div className="grid grid-cols-2 gap-2">
        {CATEGORIES.map((category) => (
          <Button
            key={category.type}
            type="button"
            variant={active === category.type ? "default" : "outline"}
            className="h-10"
            onClick={() => {
              setActive(category.type);
              setNewValue("");
              setEditing(null);
            }}
          >
            {category.label}
          </Button>
        ))}
      </div>

      <section className="frost rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-base font-semibold">{categoryLabel(active)}</h2>
          <span className="text-xs text-inkmuted">{values.length} values</span>
        </div>
        {active === "dprocess" && <p className="text-xs text-inkmuted">Finishing and Return remain fixed delivery quantities.</p>}

        <div className="flex gap-2">
          <Input
            value={newValue}
            maxLength={100}
            placeholder={`Add ${categoryLabel(active).toLowerCase().replace(/s$/, "")}`}
            aria-label={`New ${categoryLabel(active).toLowerCase()} value`}
            onChange={(event) => setNewValue(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter") addValue(); }}
          />
          <Button type="button" size="icon" aria-label="Add value" title="Add value" disabled={!newValue.trim()} onClick={addValue}>
            <Plus />
          </Button>
        </div>

        <div className="divide-y divide-frostline/50">
          {values.map((value) => (
            <div key={value.toLowerCase()} className="flex min-h-12 items-center gap-2 py-2">
              {editing?.value === value ? (
                <>
                  <Input
                    autoFocus
                    value={editing.text}
                    maxLength={100}
                    aria-label={`Rename ${value}`}
                    onChange={(event) => setEditing({ ...editing, text: event.target.value })}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") renameValue();
                      if (event.key === "Escape") setEditing(null);
                    }}
                  />
                  <Button type="button" variant="ghost" size="icon" aria-label="Save name" title="Save name" onClick={renameValue}><Save /></Button>
                  <Button type="button" variant="ghost" size="icon" aria-label="Cancel rename" title="Cancel rename" onClick={() => setEditing(null)}><X /></Button>
                </>
              ) : (
                <>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{value}</span>
                  <Button type="button" variant="ghost" size="icon" aria-label={`Rename ${value}`} title={`Rename ${value}`} onClick={() => setEditing({ value, text: value })}><Pencil /></Button>
                  <Button type="button" variant="ghost" size="icon" className="text-destructive" aria-label={`Remove ${value}`} title={`Remove ${value}`} onClick={() => updateValues(values.filter((entry) => entry !== value))}><Trash2 /></Button>
                </>
              )}
            </div>
          ))}
          {values.length === 0 && <p className="py-4 text-center text-sm text-inkmuted">No values yet.</p>}
        </div>

        <Button
          type="button"
          className="w-full"
          disabled={!dirty || save.isPending || values.some((value) => !value.trim())}
          onClick={() => save.mutate({ type: active, entries: values })}
        >
          <Save /> {save.isPending ? "Saving…" : "Save list"}
        </Button>
      </section>
    </AppShell>
  );
}