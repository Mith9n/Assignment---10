"use client";

import { useCallback, useEffect, useState } from "react";
import { MapPinned, Pencil, Plus, Power, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState, Field, Input, Modal, PageHeader, Select, Skeleton, Spinner, StatusBadge, Textarea } from "@/components/ui/form";
import { Td, Th, TableWrap } from "@/components/ui/table";
import { apiFetch } from "@/lib/api";

type Area = { _id: string; name: string; city: string; description: string; active: boolean };

const emptyForm = { name: "", city: "", description: "", active: true };

export default function AdminAreasPage() {
  const [items, setItems] = useState<Area[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Area | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Area | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ search, status });
      const data = await apiFetch<{ items: Area[] }>(`/api/admin/areas?${qs}`);
      setItems(data.items);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not load areas");
    } finally {
      setLoading(false);
    }
  }, [search, status]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (a: Area) => {
    setEditing(a);
    setForm({ name: a.name, city: a.city, description: a.description || "", active: a.active });
    setErrors({});
    setModalOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (form.name.trim().length < 2) errs.name = "Area name is required";
    if (form.city.trim().length < 2) errs.city = "City or district is required";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const body = { name: form.name.trim(), city: form.city.trim(), description: form.description.trim(), active: form.active };
      if (editing) {
        await apiFetch(`/api/admin/areas/${editing._id}`, { method: "PUT", body });
        toast.success("Area updated");
      } else {
        await apiFetch("/api/admin/areas", { method: "POST", body });
        toast.success("Area created");
      }
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save area");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (a: Area) => {
    try {
      await apiFetch(`/api/admin/areas/${a._id}`, {
        method: "PUT",
        body: { name: a.name, city: a.city, description: a.description || "", active: !a.active },
      });
      toast.success(a.active ? "Area deactivated" : "Area activated");
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update area");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/admin/areas/${deleteTarget._id}`, { method: "DELETE" });
      toast.success("Area deleted");
      setDeleteTarget(null);
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete area");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Manage Collection Areas">
        <Button onClick={openCreate}>
          <Plus /> Add Area
        </Button>
      </PageHeader>

      <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by area or city..." className="pl-10" />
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
        <EmptyState icon={<MapPinned className="h-8 w-8" />} title="No service areas" description="Customers can only request pickups in active service areas." action={<Button onClick={openCreate}><Plus /> Add Area</Button>} />
      ) : (
        <div className={loading ? "opacity-60 transition" : "transition"}>
          <TableWrap>
            <thead>
              <tr>
                <Th>Area</Th>
                <Th>City / District</Th>
                <Th>Description</Th>
                <Th>Status</Th>
                <Th>Actions</Th>
              </tr>
            </thead>
            <tbody>
              {items.map((a) => (
                <tr key={a._id} className="hover:bg-muted/40">
                  <Td className="font-semibold">{a.name}</Td>
                  <Td>{a.city}</Td>
                  <Td className="max-w-72">
                    <p className="line-clamp-2 text-muted-foreground">{a.description || "—"}</p>
                  </Td>
                  <Td>
                    <StatusBadge status={a.active ? "ACTIVE" : "INACTIVE"} />
                  </Td>
                  <Td>
                    <div className="flex items-center gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => openEdit(a)} aria-label={`Edit ${a.name}`}>
                        <Pencil />
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => toggleActive(a)} title={a.active ? "Deactivate" : "Activate"}>
                        <Power />
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => setDeleteTarget(a)} aria-label={`Delete ${a.name}`}>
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit Service Area" : "Add Service Area"}>
        <form onSubmit={save} className="space-y-4" noValidate>
          <Field label="Area Name" error={errors.name} required>
            <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Dhanmondi" />
          </Field>
          <Field label="City or District" error={errors.city} required>
            <Input value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} placeholder="e.g. Dhaka" />
          </Field>
          <Field label="Short Description">
            <Textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Covered streets, hours, notes..." />
          </Field>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
            <input type="checkbox" checked={form.active} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} className="h-4 w-4 accent-[#1d6b48]" />
            Active (available for customer requests)
          </label>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Spinner /> : null} {editing ? "Save Changes" : "Create Area"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title={`Delete "${deleteTarget?.name}"?`}
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={deleting}>
              {deleting ? <Spinner /> : <Trash2 />} Delete Area
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          Unused areas are deleted permanently. Areas used by existing collection requests cannot be deleted; deactivate them instead.
        </p>
      </Modal>
    </div>
  );
}
