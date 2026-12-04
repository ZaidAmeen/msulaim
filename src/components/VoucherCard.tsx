import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { RecordActions, type RecordField } from "@/components/RecordActions";
import { editClientVoucher, deleteClientVoucher, setVoucherCompleted, type Board, type ClientVoucher } from "@/lib/vouchers.functions";
import { fmtDate } from "@/lib/date-format";
import { deliveriesFor, statusOf } from "@/lib/voucher-utils";

const styles = {
  linked: { chip: "bg-teal/15 text-tealdeep", dot: "bg-teal", label: "Linked" },
  partial: { chip: "bg-warn/15 text-warn", dot: "bg-warn", label: "Partial" },
  pending: { chip: "bg-warn/15 text-warn", dot: "bg-warn", label: "Pending" },
} as const;

export function VoucherCard({ board, voucher }: { board: Board; voucher: ClientVoucher }) {
  const qc = useQueryClient();
  const editVoucher = useServerFn(editClientVoucher);
  const removeVoucher = useServerFn(deleteClientVoucher);
  const mark = useMutation({
    mutationFn: (completed: boolean) =>
      setVoucherCompleted({ data: { voucherNo: voucher.voucherNo, completed } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["board"] }),
  });
  const status = statusOf(board, voucher);
  const s = styles[status];
  const linked = deliveriesFor(board, voucher.voucherNo);
  const fields: RecordField[] = [
    { key: "clientName", label: "Client", options: board.options.clients },
    { key: "date", label: "Date", type: "date" },
    { key: "items", label: "Items", type: "items", options: board.options.items },
    { key: "notes", label: "Notes" },
  ];

  return (
    <article className="frost rounded-2xl p-4 shadow-[0_14px_30px_-18px_#0e224440]">
      <div className="flex items-center justify-between mb-3">
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide ${s.chip}`}
        >
          <span className={`size-1.5 rounded-full ${s.dot}`} />
          {s.label}
        </span>
        <div className="flex items-center gap-1">
          <span className="text-[11px] text-inkmuted">{fmtDate(voucher.date)}</span>
          <RecordActions
            title="client voucher"
            initial={{
              clientName: voucher.clientName,
              date: voucher.date,
              notes: voucher.notes,
              items: JSON.stringify(voucher.items),
            }}
            fields={fields}
            onSave={async (values) => {
              const items = JSON.parse(values["items"] ?? "[]") as { item: string; quantity: string }[];
              await editVoucher({
                data: {
                  voucherNo: voucher.voucherNo,
                  clientName: values["clientName"] ?? "",
                  date: values["date"] ?? "",
                  notes: values["notes"] ?? "",
                  items,
                },
              });
              await qc.invalidateQueries({ queryKey: ["board"] });
            }}
            onDelete={async () => {
              await removeVoucher({ data: { voucherNo: voucher.voucherNo } });
              await qc.invalidateQueries({ queryKey: ["board"] });
            }}
          />
        </div>
      </div>

      <div className="flex items-center gap-2 text-[13px] font-semibold">
        <span className="px-2 py-0.5 rounded-md bg-frostline/60 text-branddeep font-mono">
          {voucher.voucherNo}
        </span>
        <span className="text-inkmuted font-normal text-[12px] truncate">{voucher.clientName}</span>
        <span className="ml-auto text-inkmuted text-[12px]">⇄</span>
        <span
          className={`px-2 py-0.5 rounded-md font-mono ${
            linked.length ? "bg-brand/12 text-brand" : "bg-warnsoft text-warn"
          }`}
        >
          {linked.length ? linked.map((d) => d.deliveryNo).join(", ") : "—"}
        </span>
      </div>

      <div className="h-px bg-frostline/40 my-3" />

      <div className="flex items-center justify-between text-[12px]">
        <span className="text-inkmuted truncate">
          {voucher.item}
          {voucher.process ? ` · ${voucher.process}` : ""}
        </span>
        <span className="font-semibold text-ink">Qty {voucher.quantity || "—"}</span>
      </div>

      <label className="mt-3 flex w-fit items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-inkmuted cursor-pointer">
        <input
          type="checkbox"
          className="accent-[var(--teal)] size-3.5"
          checked={voucher.completed}
          disabled={mark.isPending}
          onChange={(e) => mark.mutate(e.target.checked)}
        />
        Fully delivered
      </label>
    </article>
  );
}
