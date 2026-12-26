"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Eye, Recycle, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState, Field, Input, Modal, PageHeader, Select, Spinner, StatusBadge, Textarea } from "@/components/ui/form";
import { Pagination, TableSkeleton, TableWrap, Td, Th } from "@/components/ui/table";
import { apiFetch } from "@/lib/api";
import { cn, formatDate, formatWeight } from "@/lib/utils";

type Center = { _id: string; name: string; address?: string };

type Item = {
  _id: string;
  categoryName: string;
  actualWeight?: number | null;
  recyclableWeight?: number | null;
  nonRecyclableWeight?: number | null;
  recyclingCenterId?: string;
  recyclingCenterName?: string;
  processingNotes?: string;
  processingStatus?: string;
  pricePerKg: number;
};

type Row = {
  _id: string;
  requestNumber: string;
  customerName: string;
  status: string;
  paymentStatus: string;
  items: Item[];
  updatedAt: string;
};

type Res = { items: Row[]; total: number; page: number; pages: number };

type ItemForm = { itemId: string; recyclable: string; nonRecyclable: string; centerId: string; notes: string };

export default function OperatorRecyclingPage() {
  const [data, setData] = useState<Res | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("PENDING");
  const [page, setPage] = useState(1);
  const [centers, setCenters] = useState<Center[]>([]);
  const [selected, setSelected] = useState<Row | null>(null);
  const [forms, setForms] = useState<ItemForm[]>([]);
  const [working, setWorking] = useState<"save" | "complete" | "">("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "8", search, status });
      setData(await apiFetch<Res>(`/api/operator/recycling?${qs}`));
    } catch {
      setData({ items: [], total: 0, page: 1, pages: 1 });
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => setPage(1), [search, status]);

  useEffect(() => {
    apiFetch<Center[]>("/api/recycling-centers")
      .then(setCenters)
      .catch(() => {});
  }, []);

  const openRequest = (row: Row) => {
    setSelected(row);
    setForms(
      row.items.map((i) => ({
        itemId: i._id,
        recyclable: i.recyclableWeight != null ? String(i.recyclableWeight) : "",
        nonRecyclable: i.nonRecyclableWeight != null ? String(i.nonRecyclableWeight) : "",
        centerId: i.recyclingCenterId || "",
        notes: i.processingNotes || "",
      }))
    );
  };

  const updateForm = (itemId: string, patch: Partial<ItemForm>) =>
    setForms((f) => f.map((x) => (x.itemId === itemId ? { ...x, ...patch } : x)));

  const itemOf = (itemId: string) => selected?.items.find((i) => i._id === itemId);

  const saveRecycling = async () => {
    if (!selected) return;
    for (const f of forms) {
      const item = itemOf(f.itemId);
      const rec = Number(f.recyclable);
      const non = Number(f.nonRecyclable);
      const actual = item?.actualWeight || 0;
      if (f.recyclable === "" || f.nonRecyclable === "" || Number.isNaN(rec) || Number.isNaN(non) || rec < 0 || non < 0) {
        return toast.error(`Enter recyclable and non-recyclable weights for ${item?.categoryName}`);
      }
      if (Math.abs(rec + non - actual) > 0.01) {
        return toast.error(`${item?.categoryName}: recyclable + non-recyclable must equal ${formatWeight(actual)}`);
      }
    }
    setWorking("save");
    try {
      const updated = await apiFetch<Row>(`/api/operator/requests/${selected._id}/recycling`, {
        method: "POST",
        body: {
          items: forms.map((f) => ({
            itemId: f.itemId,
            recyclableWeight: Number(f.recyclable),
            nonRecyclableWeight: Number(f.nonRecyclable),
            recyclingCenterId: f.centerId,
            processingNotes: f.notes,
          })),
        },
      });
      setSelected(updated);
      setForms(
        updated.items.map((i) => ({
          itemId: i._id,
          recyclable: i.recyclableWeight != null ? String(i.recyclableWeight) : "",
          nonRecyclable: i.nonRecyclableWeight != null ? String(i.nonRecyclableWeight) : "",
          centerId: i.recyclingCenterId || "",
          notes: i.processingNotes || "",
        }))
      );
      toast.success("Recycling data saved");
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save recycling data");
    } finally {
      setWorking("");
    }
  };

  const completeRequest = async () => {
    if (!selected) return;
    setWorking("complete");
    try {
      const updated = await apiFetch<Row>(`/api/operator/requests/${selected._id}/complete`, { method: "POST" });
      setSelected(updated);
      toast.success(`${updated.requestNumber} marked as completed`);
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not complete request");
    } finally {
      setWorking("");
    }
  };

  const allProcessed = !!selected && selected.items.every((i) => i.processingStatus === "PROCESSED");

  return (
    <div className="space-y-6">
      <PageHeader title="Waste Sorting & Recycling" />

      <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by request number or customer..." className="pl-10" />
        </div>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter recycling">
          <option value="PENDING">Awaiting processing</option>
          <option value="PROCESSED">Processed (paid)</option>
          <option value="COMPLETED">Completed</option>
          <option value="ALL">All paid & completed</option>
        </Select>
      </div>

      {loading && !data ? (
        <TableSkeleton rows={6} cols={6} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          icon={<Recycle className="h-8 w-8" />}
          title="Nothing to process"
          description="Paid requests appear here so you can record recyclable and non-recyclable weights."
        />
      ) : (
        <>
          <div className={loading ? "opacity-60 transition" : "transition"}>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Request</Th>
                  <Th>Customer</Th>
                  <Th>Categories</Th>
                  <Th>Collected Weight</Th>
                  <Th>Processing</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => {
                  const processed = r.items.filter((i) => i.processingStatus === "PROCESSED").length;
                  return (
                    <tr key={r._id} className="hover:bg-muted/40">
                      <Td className="font-semibold">{r.requestNumber}</Td>
                      <Td>{r.customerName}</Td>
                      <Td className="max-w-48 truncate text-muted-foreground">{r.items.map((i) => i.categoryName).join(", ")}</Td>
                      <Td>{formatWeight(r.items.reduce((s, i) => s + (i.actualWeight || 0), 0))}</Td>
                      <Td>
                        <span className={cn("text-xs font-semibold", processed === r.items.length ? "text-emerald-700" : "text-amber-700")}>
                          {processed} / {r.items.length} processed
                        </span>
                      </Td>
                      <Td>
                        <StatusBadge status={r.status} />
                      </Td>
                      <Td>
                        <Button size="sm" variant="outline" onClick={() => openRequest(r)}>
                          <Eye /> {r.status === "COMPLETED" ? "View" : "Process"}
                        </Button>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </TableWrap>
          </div>
          <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
        </>
      )}

      <Modal open={!!selected} onClose={() => setSelected(null)} title={selected ? `Recycling — ${selected.requestNumber}` : ""} wide>
        {selected && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span>Customer: <span className="font-medium text-foreground">{selected.customerName}</span></span>
              <span>·</span>
              <span>Updated {formatDate(selected.updatedAt)}</span>
              <StatusBadge status={selected.status} />
            </div>

            {selected.status === "COMPLETED" && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                <p className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="h-4 w-4" /> This request is completed. Recycling data is saved.
                </p>
              </div>
            )}

            {selected.items.map((item, idx) => {
              const form = forms[idx];
              const actual = item.actualWeight || 0;
              const rec = Number(form?.recyclable) || 0;
              const non = Number(form?.nonRecyclable) || 0;
              const diff = Math.round((rec + non - actual) * 100) / 100;
              const readonly = selected.status === "COMPLETED";
              return (
                <div key={item._id} className="rounded-2xl border border-border bg-background p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-heading text-lg font-semibold">{item.categoryName}</p>
                      <p className="text-xs text-muted-foreground">Collected: {formatWeight(actual)}</p>
                    </div>
                    <StatusBadge status={item.processingStatus || "PENDING"} />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Recyclable weight (kg)" required>
                      <Input
                        type="number"
                        min="0"
                        step="0.1"
                        disabled={readonly || !form}
                        value={form?.recyclable ?? ""}
                        onChange={(e) => {
                          const v = e.target.value;
                          const n = Number(v);
                          updateForm(item._id, {
                            recyclable: v,
                            nonRecyclable: v !== "" && !Number.isNaN(n) && n <= actual ? String(Math.round((actual - n) * 100) / 100) : form?.nonRecyclable ?? "",
                          });
                        }}
                        placeholder="e.g. 15"
                      />
                    </Field>
                    <Field label="Non-recyclable weight (kg)" required>
                      <Input
                        type="number"
                        min="0"
                        step="0.1"
                        disabled={readonly || !form}
                        value={form?.nonRecyclable ?? ""}
                        onChange={(e) => updateForm(item._id, { nonRecyclable: e.target.value })}
                        placeholder="e.g. 5"
                      />
                    </Field>
                    <Field label="Recycling Center (optional)">
                      <Select
                        disabled={readonly || !form}
                        value={form?.centerId ?? ""}
                        onChange={(e) => updateForm(item._id, { centerId: e.target.value })}
                      >
                        <option value="">{item.recyclingCenterName || "Select a center"}</option>
                        {form?.centerId && !centers.some((c) => c._id === form.centerId) && (
                          <option value={form.centerId}>{item.recyclingCenterName || "Current center"}</option>
                        )}
                        {centers.map((c) => (
                          <option key={c._id} value={c._id}>
                            {c.name}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </div>
                  {!readonly && form && form.recyclable !== "" && form.nonRecyclable !== "" && Math.abs(diff) > 0.01 && (
                    <p className="mt-2 text-xs font-medium text-destructive">
                      Total ({Math.round((rec + non) * 100) / 100} kg) must equal collected weight ({actual} kg). Difference: {diff} kg
                    </p>
                  )}
                  <Field label="Processing notes (optional)" className="mt-3">
                    <Textarea
                      disabled={readonly || !form}
                      value={form?.notes ?? ""}
                      onChange={(e) => updateForm(item._id, { notes: e.target.value })}
                      className="min-h-16"
                      placeholder="Sorting details, contamination notes..."
                    />
                  </Field>
                </div>
              );
            })}

            {selected.status !== "COMPLETED" && (
              <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
                <Button variant="outline" onClick={() => setSelected(null)} disabled={!!working}>
                  Close
                </Button>
                <Button onClick={saveRecycling} disabled={!!working}>
                  {working === "save" ? <Spinner /> : <Recycle />} Save Recycling Data
                </Button>
                <Button variant="accent" onClick={completeRequest} disabled={!!working || !allProcessed}>
                  {working === "complete" ? <Spinner /> : <CheckCircle2 />} Mark as Completed
                </Button>
              </div>
            )}
            {selected.status !== "COMPLETED" && !allProcessed && (
              <p className="text-right text-xs text-muted-foreground">Save recycling data for every category to enable completion.</p>
            )}
            {selected.status === "COMPLETED" && (
              <div className="text-right">
                <Button asChild variant="outline">
                  <Link href={`/operator/requests/${selected._id}`}>Open Request</Link>
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
