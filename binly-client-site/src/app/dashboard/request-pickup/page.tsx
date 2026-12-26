"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ImagePlus,
  MapPin,
  Package,
  Scale,
  Send,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Field, Input, PageHeader, Select, Skeleton, Spinner, Textarea } from "@/components/ui/form";
import { apiFetch, MAX_IMAGE_BYTES, MAX_IMAGE_ERROR, uploadImage } from "@/lib/api";
import { cn, formatCurrency, formatWeight, TIME_SLOTS } from "@/lib/utils";

type Category = { _id: string; name: string; description: string; image: string; pricePerKg: number };
type Area = { _id: string; name: string; city: string; description: string };

type ItemState = {
  categoryId: string;
  name: string;
  image: string;
  pricePerKg: number;
  estimatedWeight: string;
  description: string;
  imageUrl: string;
  uploading?: boolean;
};

const STEPS = ["Categories", "Quantities", "Pickup Info", "Review"];

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function RequestPickupInner() {
  const searchParams = useSearchParams();
  const [categories, setCategories] = useState<Category[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [step, setStep] = useState(0);
  const [items, setItems] = useState<ItemState[]>([]);
  const [pickup, setPickup] = useState({ areaId: "", address: "", preferredDate: "", preferredTimeSlot: "", instructions: "" });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<{ _id: string; requestNumber: string; estimatedFee: number } | null>(null);

  useEffect(() => {
    Promise.all([apiFetch<Category[]>("/api/categories", { auth: false }), apiFetch<Area[]>("/api/areas", { auth: false })])
      .then(([cats, ars]) => {
        setCategories(cats);
        setAreas(ars);
        const preselect = searchParams.get("category");
        if (preselect) {
          const c = cats.find((x) => x._id === preselect);
          if (c) {
            setItems([
              { categoryId: c._id, name: c.name, image: c.image, pricePerKg: c.pricePerKg, estimatedWeight: "", description: "", imageUrl: "" },
            ]);
          }
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [searchParams]);

  const toggleCategory = (c: Category) => {
    setItems((prev) =>
      prev.some((i) => i.categoryId === c._id)
        ? prev.filter((i) => i.categoryId !== c._id)
        : [...prev, { categoryId: c._id, name: c.name, image: c.image, pricePerKg: c.pricePerKg, estimatedWeight: "", description: "", imageUrl: "" }]
    );
  };

  const updateItem = (categoryId: string, patch: Partial<ItemState>) => {
    setItems((prev) => prev.map((i) => (i.categoryId === categoryId ? { ...i, ...patch } : i)));
  };

  const handleItemImage = async (categoryId: string, file?: File) => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) {
      toast.error("Only JPG, PNG, WEBP or GIF images are allowed");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error(MAX_IMAGE_ERROR);
      return;
    }
    updateItem(categoryId, { uploading: true });
    try {
      const url = await uploadImage(file);
      updateItem(categoryId, { imageUrl: url, uploading: false });
      toast.success("Waste image uploaded");
    } catch (e) {
      updateItem(categoryId, { uploading: false });
      toast.error(e instanceof Error ? e.message : "Upload failed");
    }
  };

  const estimatedTotal = useMemo(
    () => items.reduce((sum, i) => sum + (Number(i.estimatedWeight) || 0) * i.pricePerKg, 0),
    [items]
  );

  const validateStep = (target: number): boolean => {
    const errs: Record<string, string> = {};
    if (target >= 1 && items.length === 0) errs.categories = "Select at least one waste category";
    if (target >= 2) {
      items.forEach((i) => {
        const w = Number(i.estimatedWeight);
        if (!i.estimatedWeight || Number.isNaN(w) || w <= 0) errs[`weight_${i.categoryId}`] = "Enter an estimated weight greater than 0";
        if (w > 100000) errs[`weight_${i.categoryId}`] = "Weight looks too large";
      });
    }
    if (target >= 3) {
      if (!pickup.areaId) errs.areaId = "Select a service area";
      if (pickup.address.trim().length < 5) errs.address = "Enter your full pickup address";
      if (!pickup.preferredDate) errs.preferredDate = "Choose a preferred pickup date";
      else {
        const d = new Date(`${pickup.preferredDate}T00:00:00`);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        if (Number.isNaN(d.getTime()) || d < today) errs.preferredDate = "Pickup date cannot be in the past";
      }
      if (!pickup.preferredTimeSlot) errs.preferredTimeSlot = "Choose a preferred time slot";
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const goNext = () => {
    if (!validateStep(step + 1)) return;
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const submit = async () => {
    // Return to the first step that needs fixing instead of silently doing nothing on Review.
    for (const targetStep of [1, 2, 3]) {
      if (!validateStep(targetStep)) {
        setStep(targetStep - 1);
        toast.error("Please fix the highlighted fields before submitting.");
        return;
      }
    }
    setSubmitting(true);
    try {
      const doc = await apiFetch<{ _id: string; requestNumber: string; estimatedFee: number }>("/api/customer/requests", {
        method: "POST",
        body: {
          items: items.map((i) => ({
            categoryId: i.categoryId,
            estimatedWeight: Number(i.estimatedWeight),
            description: i.description,
            image: i.imageUrl,
          })),
          areaId: pickup.areaId,
          address: pickup.address.trim(),
          preferredDate: pickup.preferredDate,
          preferredTimeSlot: pickup.preferredTimeSlot,
          instructions: pickup.instructions,
        },
      });
      setCreated(doc);
      toast.success("Collection request submitted");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not submit request");
    } finally {
      setSubmitting(false);
    }
  };

  const selectedArea = areas.find((a) => a._id === pickup.areaId);
  const todayStr = localDateString();

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  if (error) return <EmptyState title="Could not load pickup form" description={error} />;

  if (created) {
    return (
      <div className="mx-auto max-w-xl">
        <Card>
          <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
            <CheckCircle2 className="h-14 w-14 text-emerald-600" />
            <h1 className="font-heading text-2xl font-semibold">Request submitted</h1>
            <p className="text-sm text-muted-foreground">
              Your collection request was created and sent to our admin team for review.
            </p>
            <div className="w-full rounded-2xl bg-secondary/60 px-4 py-3">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Request number</p>
              <p className="font-heading text-2xl font-semibold text-primary">{created.requestNumber}</p>
              <p className="mt-1 text-sm">Estimated fee: {formatCurrency(created.estimatedFee)}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button asChild>
                <Link href={`/dashboard/requests/${created._id}`}>View Request</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/dashboard/requests">My Requests</Link>
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setCreated(null);
                  setStep(0);
                  setItems([]);
                  setPickup({ areaId: "", address: "", preferredDate: "", preferredTimeSlot: "", instructions: "" });
                }}
              >
                New Request
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Request Waste Collection" />

      {/* Stepper */}
      <div className="grid grid-cols-4 gap-2">
        {STEPS.map((s, i) => (
          <button
            key={s}
            type="button"
            onClick={() => i < step && setStep(i)}
            className={cn(
              "flex items-center gap-2 rounded-2xl border px-3 py-2.5 text-left text-xs font-semibold sm:text-sm",
              i === step
                ? "border-primary bg-primary text-primary-foreground"
                : i < step
                  ? "cursor-pointer border-primary/30 bg-secondary text-primary"
                  : "border-border bg-card text-muted-foreground"
            )}
          >
            <span
              className={cn(
                "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs",
                i === step ? "bg-white/20" : i < step ? "bg-primary text-white" : "bg-muted"
              )}
            >
              {i < step ? <Check className="h-3.5 w-3.5" /> : i + 1}
            </span>
            <span className="hidden truncate sm:block">{s}</span>
          </button>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{`Step ${step + 1}: ${STEPS[step]}`}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Step 1: categories */}
          {step === 0 && (
            <>
              {fieldErrors.categories && <p className="text-sm font-medium text-destructive">{fieldErrors.categories}</p>}
              {categories.length === 0 ? (
                <EmptyState icon={<Package className="h-8 w-8" />} title="No active categories" description="Categories are not available right now. Please check back later." />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {categories.map((c) => {
                    const selected = items.some((i) => i.categoryId === c._id);
                    return (
                      <button
                        key={c._id}
                        type="button"
                        onClick={() => toggleCategory(c)}
                        className={cn(
                          "group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border-2 text-left transition",
                          selected ? "border-primary shadow-md" : "border-border hover:border-primary/40"
                        )}
                      >
                        <div className="aspect-[16/10] overflow-hidden bg-muted">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={c.image} alt={c.name} className="h-full w-full object-cover" />
                        </div>
                        <div className="space-y-1 p-4">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-heading text-base font-semibold">{c.name}</p>
                            <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-primary">
                              {formatCurrency(c.pricePerKg)}/kg
                            </span>
                          </div>
                          <p className="line-clamp-2 text-xs text-muted-foreground">{c.description}</p>
                        </div>
                        <span
                          className={cn(
                            "absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white shadow",
                            selected ? "bg-primary text-white" : "bg-black/30 text-transparent"
                          )}
                        >
                          <Check className="h-4 w-4" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* Step 2: quantities */}
          {step === 1 && (
            <div className="space-y-5">
              <p className="text-sm text-muted-foreground">
                Estimated weight is used for initial pricing and planning. The operator records the actual weight after collection.
              </p>
              {items.map((it) => (
                <div key={it.categoryId} className="grid gap-4 rounded-2xl border border-border bg-background p-4 sm:grid-cols-[140px_1fr]">
                  <div className="overflow-hidden rounded-xl bg-muted">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={it.image} alt={it.name} className="h-28 w-full object-cover sm:h-full" />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <p className="font-heading text-lg font-semibold">{it.name}</p>
                      <p className="text-xs text-muted-foreground">{formatCurrency(it.pricePerKg)} per kg</p>
                      <Field label="Estimated weight (kg)" error={fieldErrors[`weight_${it.categoryId}`]} required className="pt-1">
                        <Input
                          type="number"
                          min="0"
                          step="0.1"
                          value={it.estimatedWeight}
                          onChange={(e) => updateItem(it.categoryId, { estimatedWeight: e.target.value })}
                          placeholder="e.g. 5"
                        />
                      </Field>
                    </div>
                    <div className="space-y-3">
                      <Field label="Description (optional)">
                        <Textarea
                          value={it.description}
                          onChange={(e) => updateItem(it.categoryId, { description: e.target.value })}
                          placeholder="e.g. clean plastic bottles, cardboard boxes"
                          className="min-h-16"
                        />
                      </Field>
                      <div className="flex items-center gap-3">
                        {it.imageUrl ? (
                          <div className="relative">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={it.imageUrl} alt="Waste" className="h-14 w-14 rounded-xl border border-border object-cover" />
                            <button
                              type="button"
                              onClick={() => updateItem(it.categoryId, { imageUrl: "" })}
                              className="absolute -right-1.5 -top-1.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-destructive text-white"
                              aria-label="Remove image"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-border px-3 py-2 text-xs font-medium text-muted-foreground hover:border-primary/50 hover:text-foreground">
                            {it.uploading ? <Spinner /> : <ImagePlus className="h-4 w-4" />}
                            {it.uploading ? "Uploading..." : "Add waste image (optional)"}
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,image/gif"
                              className="hidden"
                              disabled={it.uploading}
                              onChange={(e) => handleItemImage(it.categoryId, e.target.files?.[0])}
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Step 3: pickup info */}
          {step === 2 && (
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Service Area" error={fieldErrors.areaId} required>
                <Select value={pickup.areaId} onChange={(e) => setPickup((p) => ({ ...p, areaId: e.target.value }))}>
                  <option value="">Select a service area</option>
                  {areas.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.name} — {a.city}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="City / Area" hint="Filled from the selected service area">
                <Input value={selectedArea ? selectedArea.city : ""} disabled placeholder="Auto" />
              </Field>
              <Field label="Pickup Address" error={fieldErrors.address} required className="sm:col-span-2">
                <Textarea
                  value={pickup.address}
                  onChange={(e) => setPickup((p) => ({ ...p, address: e.target.value }))}
                  placeholder="House, road, block and any landmark"
                />
              </Field>
              <Field label="Preferred Pickup Date" error={fieldErrors.preferredDate} required>
                <Input
                  type="date"
                  min={todayStr}
                  value={pickup.preferredDate}
                  onChange={(e) => setPickup((p) => ({ ...p, preferredDate: e.target.value }))}
                />
              </Field>
              <Field label="Preferred Time Slot" error={fieldErrors.preferredTimeSlot} required>
                <Select value={pickup.preferredTimeSlot} onChange={(e) => setPickup((p) => ({ ...p, preferredTimeSlot: e.target.value }))}>
                  <option value="">Select a time slot</option>
                  {TIME_SLOTS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Additional Instructions (optional)" className="sm:col-span-2">
                <Textarea
                  value={pickup.instructions}
                  onChange={(e) => setPickup((p) => ({ ...p, instructions: e.target.value }))}
                  placeholder="e.g. call before arrival, gate code, parking notes"
                />
              </Field>
              {areas.length === 0 && (
                <p className="text-sm text-amber-700 sm:col-span-2">No active service areas are available right now.</p>
              )}
            </div>
          )}

          {/* Step 4: review */}
          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h3 className="mb-3 font-heading text-lg font-semibold">Selected Categories & Quantities</h3>
                <div className="overflow-x-auto rounded-2xl border border-border">
                  <table className="w-full min-w-[520px] text-sm">
                    <thead>
                      <tr className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                        <th className="px-4 py-2.5">Category</th>
                        <th className="px-4 py-2.5">Est. Weight</th>
                        <th className="px-4 py-2.5">Unit Price</th>
                        <th className="px-4 py-2.5 text-right">Est. Cost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((i) => (
                        <tr key={i.categoryId} className="border-t border-border/70">
                          <td className="px-4 py-2.5 font-medium">{i.name}</td>
                          <td className="px-4 py-2.5">{formatWeight(Number(i.estimatedWeight))}</td>
                          <td className="px-4 py-2.5">{formatCurrency(i.pricePerKg)} / kg</td>
                          <td className="px-4 py-2.5 text-right font-semibold">{formatCurrency((Number(i.estimatedWeight) || 0) * i.pricePerKg)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-border bg-secondary/50">
                        <td colSpan={3} className="px-4 py-3 text-right font-semibold">
                          Estimated Collection Fee
                        </td>
                        <td className="px-4 py-3 text-right font-heading text-lg font-semibold text-primary">{formatCurrency(estimatedTotal)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  This is an estimate. The final fee is based on actual weights recorded at pickup.
                </p>
              </div>

              <div className="grid gap-4 rounded-2xl border border-border bg-background p-5 sm:grid-cols-2">
                <div className="flex items-start gap-3 sm:col-span-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="text-sm font-semibold">Pickup Address</p>
                    <p className="text-sm text-muted-foreground">{pickup.address}</p>
                    <p className="text-sm text-muted-foreground">
                      {selectedArea ? `${selectedArea.name}, ${selectedArea.city}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="text-sm font-semibold">Preferred Date & Time</p>
                    <p className="text-sm text-muted-foreground">{pickup.preferredDate || "—"}</p>
                    <p className="text-sm text-muted-foreground">{pickup.preferredTimeSlot || "—"}</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Scale className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="text-sm font-semibold">Total Estimated Weight</p>
                    <p className="text-sm text-muted-foreground">
                      {formatWeight(items.reduce((s, i) => s + (Number(i.estimatedWeight) || 0), 0))}
                    </p>
                  </div>
                </div>
                {pickup.instructions && (
                  <div className="sm:col-span-2">
                    <p className="text-sm font-semibold">Additional Instructions</p>
                    <p className="text-sm text-muted-foreground">{pickup.instructions}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
            <Button type="button" variant="outline" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>
              <ArrowLeft /> Back
            </Button>
            {step < STEPS.length - 1 ? (
              <Button type="button" onClick={goNext}>
                Continue <ArrowRight />
              </Button>
            ) : (
              <Button type="button" onClick={submit} disabled={submitting}>
                {submitting ? <Spinner /> : <Send />} {submitting ? "Submitting..." : "Submit Request"}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function RequestPickupPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-96 w-full" />
        </div>
      }
    >
      <RequestPickupInner />
    </Suspense>
  );
}
