"use client";

import { useCallback, useEffect, useState } from "react";
import { ImagePlus, Pencil, Plus, Power, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState, Field, Input, Modal, PageHeader, Select, Skeleton, Spinner, StatusBadge, Textarea } from "@/components/ui/form";
import { Td, Th, TableWrap } from "@/components/ui/table";
import { apiFetch, MAX_IMAGE_BYTES, MAX_IMAGE_ERROR, uploadImage } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";

type Category = {
  _id: string;
  name: string;
  description: string;
  image: string;
  pricePerKg: number;
  examples: string[];
  active: boolean;
};

const emptyForm = { name: "", description: "", image: "", pricePerKg: "", examples: "", active: true };

export default function AdminCategoriesPage() {
  const [items, setItems] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ search, status });
      const data = await apiFetch<{ items: Category[] }>(`/api/admin/categories?${qs}`);
      setItems(data.items);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not load categories");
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

  const openEdit = (c: Category) => {
    setEditing(c);
    setForm({
      name: c.name,
      description: c.description,
      image: c.image,
      pricePerKg: String(c.pricePerKg),
      examples: (c.examples || []).join(", "),
      active: c.active,
    });
    setErrors({});
    setModalOpen(true);
  };

  const handleImage = async (file?: File) => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) return toast.error("Only JPG, PNG, WEBP or GIF images are allowed");
    if (file.size > MAX_IMAGE_BYTES) return toast.error(MAX_IMAGE_ERROR);
    setUploading(true);
    try {
      const url = await uploadImage(file);
      setForm((f) => ({ ...f, image: url }));
      toast.success("Image uploaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (form.name.trim().length < 2) errs.name = "Category name is required";
    if (form.description.trim().length < 5) errs.description = "Description must be at least 5 characters";
    if (!form.image) errs.image = "Category image is required";
    const price = Number(form.pricePerKg);
    if (form.pricePerKg === "" || Number.isNaN(price) || price < 0) errs.pricePerKg = "Enter a valid price (0 or more)";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const body = {
        name: form.name.trim(),
        description: form.description.trim(),
        image: form.image,
        pricePerKg: price,
        examples: form.examples,
        active: form.active,
      };
      if (editing) {
        await apiFetch(`/api/admin/categories/${editing._id}`, { method: "PUT", body });
        toast.success("Category updated");
      } else {
        await apiFetch("/api/admin/categories", { method: "POST", body });
        toast.success("Category created");
      }
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save category");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (c: Category) => {
    try {
      await apiFetch(`/api/admin/categories/${c._id}`, {
        method: "PUT",
        body: { name: c.name, description: c.description, image: c.image, pricePerKg: c.pricePerKg, examples: c.examples, active: !c.active },
      });
      toast.success(c.active ? "Category deactivated" : "Category activated");
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update category");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/categories/${deleteTarget._id}`, { method: "DELETE" });
      toast.success(res.message || "Done");
      setDeleteTarget(null);
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete category");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Manage Waste Categories">
        <Button onClick={openCreate}>
          <Plus /> Add Category
        </Button>
      </PageHeader>

      <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search categories..." className="pl-10" />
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
        <EmptyState title="No categories found" description="Add your first waste category to start receiving collection requests." action={<Button onClick={openCreate}><Plus /> Add Category</Button>} />
      ) : (
        <div className={loading ? "opacity-60 transition" : "transition"}>
          <TableWrap>
            <thead>
              <tr>
                <Th>Category</Th>
                <Th>Description</Th>
                <Th>Price / kg</Th>
                <Th>Examples</Th>
                <Th>Status</Th>
                <Th>Actions</Th>
              </tr>
            </thead>
            <tbody>
              {items.map((c) => (
                <tr key={c._id} className="hover:bg-muted/40">
                  <Td>
                    <div className="flex items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={c.image} alt={c.name} className="h-11 w-11 rounded-xl border border-border object-cover" />
                      <span className="font-semibold">{c.name}</span>
                    </div>
                  </Td>
                  <Td className="max-w-64">
                    <p className="line-clamp-2 text-muted-foreground">{c.description}</p>
                  </Td>
                  <Td className="font-semibold">{formatCurrency(c.pricePerKg)}</Td>
                  <Td className="max-w-48 truncate text-xs text-muted-foreground">{(c.examples || []).join(", ") || "—"}</Td>
                  <Td>
                    <StatusBadge status={c.active ? "ACTIVE" : "INACTIVE"} />
                  </Td>
                  <Td>
                    <div className="flex items-center gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => openEdit(c)} aria-label={`Edit ${c.name}`}>
                        <Pencil />
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => toggleActive(c)} title={c.active ? "Deactivate" : "Activate"}>
                        <Power />
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => setDeleteTarget(c)} aria-label={`Delete ${c.name}`}>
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit Category" : "Add Category"} wide>
        <form onSubmit={save} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Category Name" error={errors.name} required>
              <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Plastic" />
            </Field>
            <Field label="Price per kg ($)" error={errors.pricePerKg} required>
              <Input type="number" min="0" step="0.01" value={form.pricePerKg} onChange={(e) => setForm((f) => ({ ...f, pricePerKg: e.target.value }))} placeholder="e.g. 0.80" />
            </Field>
          </div>
          <Field label="Description" error={errors.description} required>
            <Textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Short description shown on the website" />
          </Field>
          <Field label="Accepted Waste Examples" hint="Separate examples with commas">
            <Input value={form.examples} onChange={(e) => setForm((f) => ({ ...f, examples: e.target.value }))} placeholder="bottles, containers, bags" />
          </Field>
          <Field label="Category Image" error={errors.image} required>
            <div className="flex flex-wrap items-center gap-3">
              {form.image ? (
                <div className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={form.image} alt="Category" className="h-24 w-32 rounded-xl border border-border object-cover" />
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, image: "" }))}
                    className="absolute -right-2 -top-2 cursor-pointer rounded-full bg-destructive px-2 py-0.5 text-xs font-bold text-white"
                  >
                    ✕
                  </button>
                </div>
              ) : (
                <label className="flex h-24 w-32 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border text-xs text-muted-foreground hover:border-primary/50">
                  {uploading ? <Spinner /> : <ImagePlus className="h-5 w-5" />}
                  {uploading ? "Uploading..." : "Upload image"}
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" disabled={uploading} onChange={(e) => handleImage(e.target.files?.[0])} />
                </label>
              )}
              <Input
                value={form.image}
                onChange={(e) => setForm((f) => ({ ...f, image: e.target.value }))}
                placeholder="Or paste an image URL"
                className="flex-1 min-w-52"
              />
            </div>
          </Field>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
            <input type="checkbox" checked={form.active} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} className="h-4 w-4 accent-[#1d6b48]" />
            Active (visible to customers)
          </label>
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || uploading}>
              {saving ? <Spinner /> : null} {editing ? "Save Changes" : "Create Category"}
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
              {deleting ? <Spinner /> : <Trash2 />} Delete Category
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          Unused categories are deleted permanently. If the category is used in any collection record, it will be deactivated instead so
          existing requests keep their saved category information.
        </p>
      </Modal>
    </div>
  );
}
