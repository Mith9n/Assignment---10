"use client";

import { useCallback, useEffect, useState } from "react";
import { Eye, Pencil, Plus, Power, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState, Field, Input, Modal, PageHeader, Select, Skeleton, Spinner, StatusBadge } from "@/components/ui/form";
import { Td, Th, TableWrap } from "@/components/ui/table";
import { apiFetch } from "@/lib/api";
import { formatDate, formatWeight } from "@/lib/utils";

type Operator = {
  id: string;
  name: string;
  email: string;
  phone: string;
  active: boolean;
  createdAt: string;
  stats: { assigned: number; completed: number; active: number };
};

type OperatorDetail = Operator & {
  requests: {
    _id: string;
    requestNumber: string;
    status: string;
    customerName: string;
    items: { estimatedWeight: number; actualWeight?: number | null }[];
  }[];
};

const emptyCreate = { name: "", email: "", phone: "", password: "" };

export default function AdminOperatorsPage() {
  const [items, setItems] = useState<Operator[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(emptyCreate);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [editing, setEditing] = useState<Operator | null>(null);
  const [editForm, setEditForm] = useState({ name: "", phone: "" });
  const [viewing, setViewing] = useState<OperatorDetail | null>(null);
  const [viewLoading, setViewLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Operator | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ search, status });
      const data = await apiFetch<{ items: Operator[] }>(`/api/admin/operators?${qs}`);
      setItems(data.items);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not load operators");
    } finally {
      setLoading(false);
    }
  }, [search, status]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const createOperator = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (createForm.name.trim().length < 2) errs.name = "Full name is required";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(createForm.email.trim())) errs.email = "Enter a valid email";
    if (!/^[+\d][\d\s-]{6,}$/.test(createForm.phone.trim())) errs.phone = "Enter a valid phone number";
    if (createForm.password.length < 8) errs.password = "Temporary password must be at least 8 characters";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      await apiFetch("/api/admin/operators", { method: "POST", body: createForm });
      toast.success("Operator account created");
      setCreateOpen(false);
      setCreateForm(emptyCreate);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create operator");
    } finally {
      setSaving(false);
    }
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const errs: Record<string, string> = {};
    if (editForm.name.trim().length < 2) errs.name = "Full name is required";
    if (editForm.phone.trim() && !/^[+\d][\d\s-]{6,}$/.test(editForm.phone.trim())) errs.phone = "Enter a valid phone number";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await apiFetch(`/api/admin/operators/${editing.id}`, { method: "PATCH", body: editForm });
      toast.success("Operator updated");
      setEditing(null);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update operator");
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (o: Operator) => {
    try {
      await apiFetch(`/api/admin/operators/${o.id}`, { method: "PATCH", body: { active: !o.active } });
      toast.success(o.active ? "Operator deactivated" : "Operator activated");
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update operator");
    }
  };

  const viewOperator = async (o: Operator) => {
    setViewLoading(true);
    setViewing({ ...o, requests: [] });
    try {
      setViewing(await apiFetch<OperatorDetail>(`/api/admin/operators/${o.id}`));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not load operator");
      setViewing(null);
    } finally {
      setViewLoading(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/operators/${deleteTarget.id}`, { method: "DELETE" });
      toast.success(res.message || "Done");
      setDeleteTarget(null);
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete operator");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Manage Operators">
        <Button
          onClick={() => {
            setCreateForm(emptyCreate);
            setErrors({});
            setCreateOpen(true);
          }}
        >
          <Plus /> Add Operator
        </Button>
      </PageHeader>

      <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or email..." className="pl-10" />
        </div>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter status">
          <option value="ALL">All statuses</option>
          <option value="ACTIVE">Active only</option>
          <option value="INACTIVE">Inactive only</option>
        </Select>
      </div>

      {loading && items.length === 0 ? (
        <Skeleton className="h-72 w-full" />
      ) : items.length === 0 ? (
        <EmptyState title="No operators yet" description="Create an operator account so collection requests can be assigned." />
      ) : (
        <div className={loading ? "opacity-60 transition" : "transition"}>
          <TableWrap>
            <thead>
              <tr>
                <Th>Operator</Th>
                <Th>Phone</Th>
                <Th>Assigned</Th>
                <Th>Completed</Th>
                <Th>In Progress</Th>
                <Th>Status</Th>
                <Th>Actions</Th>
              </tr>
            </thead>
            <tbody>
              {items.map((o) => (
                <tr key={o.id} className="hover:bg-muted/40">
                  <Td>
                    <p className="font-semibold">{o.name}</p>
                    <p className="text-xs text-muted-foreground">{o.email}</p>
                  </Td>
                  <Td>{o.phone || "—"}</Td>
                  <Td>{o.stats.assigned}</Td>
                  <Td>{o.stats.completed}</Td>
                  <Td>{o.stats.active}</Td>
                  <Td>
                    <StatusBadge status={o.active ? "ACTIVE" : "INACTIVE"} />
                  </Td>
                  <Td>
                    <div className="flex items-center gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => viewOperator(o)} title="View details">
                        <Eye />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditing(o);
                          setEditForm({ name: o.name, phone: o.phone || "" });
                          setErrors({});
                        }}
                        title="Edit"
                      >
                        <Pencil />
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => toggleActive(o)} title={o.active ? "Deactivate" : "Activate"}>
                        <Power />
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => setDeleteTarget(o)} title="Delete">
                        <Trash2 />
                      </Button>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </div>
      )}

      {/* Create operator */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add Operator">
        <form onSubmit={createOperator} className="space-y-4" noValidate>
          <Field label="Full Name" error={errors.name} required>
            <Input value={createForm.name} onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))} />
          </Field>
          <Field label="Email" error={errors.email} required>
            <Input type="email" value={createForm.email} onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))} />
          </Field>
          <Field label="Phone Number" error={errors.phone} required>
            <Input value={createForm.phone} onChange={(e) => setCreateForm((f) => ({ ...f, phone: e.target.value }))} />
          </Field>
          <Field label="Temporary Password" error={errors.password} hint="At least 8 characters. Share it with the operator." required>
            <Input value={createForm.password} onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))} />
          </Field>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Spinner /> : <Plus />} Create Operator
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit operator */}
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit Operator">
        <form onSubmit={saveEdit} className="space-y-4" noValidate>
          <Field label="Full Name" error={errors.name} required>
            <Input value={editForm.name} onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))} />
          </Field>
          <Field label="Email" hint="Email cannot be changed here.">
            <Input value={editing?.email || ""} disabled />
          </Field>
          <Field label="Phone Number" error={errors.phone}>
            <Input value={editForm.phone} onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))} />
          </Field>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={() => setEditing(null)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Spinner /> : null} Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* View operator */}
      <Modal open={!!viewing} onClose={() => setViewing(null)} title={viewing?.name || "Operator Details"} wide>
        {viewing && (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                ["Full name", viewing.name],
                ["Email", viewing.email],
                ["Phone", viewing.phone || "—"],
                ["Status", viewing.active ? "Active" : "Inactive"],
                ["Joined", formatDate(viewing.createdAt)],
                ["Assigned requests", String(viewing.stats.assigned)],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl border border-border px-4 py-2.5 text-sm">
                  <p className="text-xs text-muted-foreground">{k}</p>
                  <p className="font-medium break-all">{v}</p>
                </div>
              ))}
            </div>
            <div>
              <h3 className="mb-2 font-heading text-lg font-semibold">Collection Statistics</h3>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl bg-secondary/60 p-3">
                  <p className="font-heading text-2xl font-semibold text-primary">{viewing.stats.assigned}</p>
                  <p className="text-xs text-muted-foreground">Assigned</p>
                </div>
                <div className="rounded-xl bg-secondary/60 p-3">
                  <p className="font-heading text-2xl font-semibold text-primary">{viewing.stats.active}</p>
                  <p className="text-xs text-muted-foreground">In progress</p>
                </div>
                <div className="rounded-xl bg-secondary/60 p-3">
                  <p className="font-heading text-2xl font-semibold text-primary">{viewing.stats.completed}</p>
                  <p className="text-xs text-muted-foreground">Completed</p>
                </div>
              </div>
            </div>
            <div>
              <h3 className="mb-2 font-heading text-lg font-semibold">Assigned Collection Requests</h3>
              {viewLoading ? (
                <Skeleton className="h-24 w-full" />
              ) : viewing.requests.length === 0 ? (
                <p className="text-sm text-muted-foreground">No requests assigned yet.</p>
              ) : (
                <div className="space-y-2">
                  {viewing.requests.map((r) => (
                    <div key={r._id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-4 py-2.5 text-sm">
                      <span className="font-semibold">{r.requestNumber}</span>
                      <span className="text-muted-foreground">{r.customerName}</span>
                      <span className="text-muted-foreground">{formatWeight(r.items.reduce((s, i) => s + (i.actualWeight ?? i.estimatedWeight ?? 0), 0))}</span>
                      <StatusBadge status={r.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title={`Delete "${deleteTarget?.name}"?`}
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={busy}>
              {busy ? <Spinner /> : <Trash2 />} Delete Operator
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          Unused operator accounts are deleted permanently. Operators with existing collection records are deactivated instead so their
          history stays intact.
        </p>
      </Modal>
    </div>
  );
}
