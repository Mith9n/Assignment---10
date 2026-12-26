"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CalendarClock, CheckCircle2, ImagePlus, MapPin, Package, Phone, Scale, Truck, User, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Field, Input, PageHeader, Select, Skeleton, Spinner, StatusBadge, Textarea } from "@/components/ui/form";
import { apiFetch, MAX_IMAGE_BYTES, MAX_IMAGE_ERROR, uploadImage } from "@/lib/api";
import { formatCurrency, formatDate, formatWeight, TIME_SLOTS } from "@/lib/utils";

type Item = {
  _id: string;
  categoryName: string;
  categoryImage?: string;
  pricePerKg: number;
  estimatedWeight: number;
  actualWeight?: number | null;
  description?: string;
  image?: string;
  processingStatus?: string;
  recyclableWeight?: number | null;
  nonRecyclableWeight?: number | null;
  recyclingCenterName?: string;
};

type Req = {
  _id: string;
  requestNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  address: string;
  areaName: string;
  preferredDate: string;
  preferredTimeSlot: string;
  instructions?: string;
  status: string;
  paymentStatus: string;
  estimatedFee: number;
  finalFee: number;
  scheduledDate?: string | null;
  scheduledTimeSlot?: string;
  collectionNotes?: string;
  collectionProof?: string;
  items: Item[];
};

export default function OperatorRequestDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [req, setReq] = useState<Req | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [schedule, setSchedule] = useState({ scheduledDate: "", scheduledTimeSlot: "" });
  const [weights, setWeights] = useState<Record<string, string>>({});
  const [collectNotes, setCollectNotes] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [working, setWorking] = useState<"schedule" | "collect" | "confirm" | "complete" | "">("");

  const load = useCallback(async () => {
    try {
      const doc = await apiFetch<Req>(`/api/operator/requests/${id}`);
      setReq(doc);
      setSchedule({
        scheduledDate: doc.scheduledDate ? new Date(doc.scheduledDate).toISOString().split("T")[0] : "",
        scheduledTimeSlot: doc.scheduledTimeSlot || "",
      });
      const w: Record<string, string> = {};
      doc.items.forEach((i) => (w[i._id] = i.actualWeight != null ? String(i.actualWeight) : ""));
      setWeights(w);
      setCollectNotes(doc.collectionNotes || "");
      setProofUrl(doc.collectionProof || "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load request");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const saveSchedule = async () => {
    if (!schedule.scheduledDate) return toast.error("Select a confirmed pickup date");
    if (!schedule.scheduledTimeSlot) return toast.error("Select a pickup time slot");
    setWorking("schedule");
    try {
      const updated = await apiFetch<Req>(`/api/operator/requests/${req!._id}/schedule`, { method: "PATCH", body: schedule });
      setReq(updated);
      toast.success("Pickup schedule confirmed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save schedule");
    } finally {
      setWorking("");
    }
  };

  const handleProof = async (file?: File) => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) return toast.error("Only JPG, PNG, WEBP or GIF images are allowed");
    if (file.size > MAX_IMAGE_BYTES) return toast.error(MAX_IMAGE_ERROR);
    setUploading(true);
    try {
      const url = await uploadImage(file);
      setProofUrl(url);
      toast.success("Proof image uploaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const collectPreview = req
    ? req.items.reduce((sum, i) => sum + (Number(weights[i._id]) || 0) * i.pricePerKg, 0)
    : 0;

  const submitCollection = async () => {
    if (!req) return;
    for (const i of req.items) {
      const w = Number(weights[i._id]);
      if (weights[i._id] === "" || Number.isNaN(w) || w < 0) return toast.error(`Enter the actual weight for ${i.categoryName}`);
    }
    setWorking("collect");
    try {
      const updated = await apiFetch<Req>(`/api/operator/requests/${req._id}/collect`, {
        method: "POST",
        body: {
          items: req.items.map((i) => ({ itemId: i._id, actualWeight: Number(weights[i._id]) })),
          collectionNotes: collectNotes,
          collectionProof: proofUrl,
        },
      });
      setReq(updated);
      toast.success("Collection recorded. Final fee is ready for the customer.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not record collection");
    } finally {
      setWorking("");
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  if (error || !req) {
    return (
      <EmptyState
        title="Request not available"
        description={error || "This request is not assigned to you."}
        action={
          <Button asChild>
            <Link href="/operator/requests">Back to Assigned Requests</Link>
          </Button>
        }
      />
    );
  }

  const canSchedule = ["APPROVED", "SCHEDULED"].includes(req.status);
  const canCollect = ["SCHEDULED", "COLLECTED"].includes(req.status) && req.paymentStatus !== "PAID";
  const allProcessed = req.items.every((i) => i.processingStatus === "PROCESSED");
  const canComplete = req.status === "PAID" && allProcessed;
  const todayStr = new Date().toISOString().split("T")[0];

  const completeRequest = async () => {
    setWorking("complete");
    try {
      const updated = await apiFetch<Req>(`/api/operator/requests/${req._id}/complete`, { method: "POST" });
      setReq(updated);
      toast.success(`${updated.requestNumber} marked as completed`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not complete request");
    } finally {
      setWorking("");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title={req.requestNumber}>
        <Button asChild variant="outline" size="sm">
          <Link href="/operator/requests">
            <ArrowLeft /> Back
          </Link>
        </Button>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={req.status} />
        <StatusBadge status={req.paymentStatus} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Step 1: request info */}
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Request Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex items-start gap-3 rounded-xl border border-border bg-background p-3">
                  <User className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="text-xs text-muted-foreground">Customer</p>
                    <p className="font-semibold">{req.customerName}</p>
                    <p className="text-xs text-muted-foreground">{req.customerEmail}</p>
                    {req.customerPhone && (
                      <p className="mt-1 flex items-center gap-1 text-xs font-medium">
                        <Phone className="h-3 w-3" /> {req.customerPhone}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-start gap-3 rounded-xl border border-border bg-background p-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="text-xs text-muted-foreground">Pickup Address</p>
                    <p className="font-medium">{req.address}</p>
                    <p className="text-xs text-muted-foreground">{req.areaName}</p>
                  </div>
                </div>
                <div className="flex items-start gap-3 rounded-xl border border-border bg-background p-3">
                  <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="text-xs text-muted-foreground">Customer Preferred Pickup</p>
                    <p className="font-medium">{formatDate(req.preferredDate)}</p>
                    <p className="text-xs text-muted-foreground">{req.preferredTimeSlot}</p>
                  </div>
                </div>
                <div className="flex items-start gap-3 rounded-xl border border-border bg-background p-3">
                  <Package className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="text-xs text-muted-foreground">Estimated Fee</p>
                    <p className="font-semibold">{formatCurrency(req.estimatedFee)}</p>
                    {req.finalFee > 0 && <p className="text-xs text-muted-foreground">Final fee: {formatCurrency(req.finalFee)}</p>}
                  </div>
                </div>
              </div>
              {req.instructions && (
                <p className="rounded-xl bg-muted/60 p-3 text-muted-foreground">
                  <span className="font-semibold text-foreground">Customer instructions: </span>
                  {req.instructions}
                </p>
              )}

              <div className="overflow-x-auto rounded-2xl border border-border">
                <table className="w-full min-w-[520px] text-sm">
                  <thead>
                    <tr className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="px-4 py-2.5">Category</th>
                      <th className="px-4 py-2.5">Estimated</th>
                      <th className="px-4 py-2.5">Actual</th>
                      <th className="px-4 py-2.5">Unit Price</th>
                      <th className="px-4 py-2.5">Customer Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {req.items.map((i) => (
                      <tr key={i._id} className="border-t border-border/70">
                        <td className="px-4 py-2.5">
                          <p className="font-medium">{i.categoryName}</p>
                          {i.image && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={i.image} alt={i.categoryName} className="mt-1.5 h-12 w-12 rounded-lg border border-border object-cover" />
                          )}
                        </td>
                        <td className="px-4 py-2.5">{formatWeight(i.estimatedWeight)}</td>
                        <td className="px-4 py-2.5">{i.actualWeight != null ? formatWeight(i.actualWeight) : "—"}</td>
                        <td className="px-4 py-2.5">{formatCurrency(i.pricePerKg)} / kg</td>
                        <td className="px-4 py-2.5 text-muted-foreground">{i.description || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Step 2: schedule */}
          <Card>
            <CardHeader>
              <CardTitle>Step 2: Confirm Pickup Schedule</CardTitle>
            </CardHeader>
            <CardContent>
              {!canSchedule ? (
                <p className="text-sm text-muted-foreground">
                  {req.status === "REQUESTED"
                    ? "Waiting for admin approval before scheduling."
                    : req.scheduledDate
                      ? `Pickup confirmed for ${formatDate(req.scheduledDate)} · ${req.scheduledTimeSlot}`
                      : "Scheduling is not available for this request status."}
                </p>
              ) : (
                <div className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]">
                  <Field label="Confirmed Pickup Date" required>
                    <Input type="date" min={todayStr} value={schedule.scheduledDate} onChange={(e) => setSchedule((s) => ({ ...s, scheduledDate: e.target.value }))} />
                  </Field>
                  <Field label="Pickup Time Slot" required>
                    <Select value={schedule.scheduledTimeSlot} onChange={(e) => setSchedule((s) => ({ ...s, scheduledTimeSlot: e.target.value }))}>
                      <option value="">Select a time slot</option>
                      {TIME_SLOTS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Button onClick={saveSchedule} disabled={working === "schedule"}>
                    {working === "schedule" ? <Spinner /> : <CalendarClock />} Save Schedule
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Step 3: record collection */}
          <Card>
            <CardHeader>
              <CardTitle>Step 3: Record Waste Collection</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              {!canCollect ? (
                <p className="text-sm text-muted-foreground">
                  {req.status === "AWAITING_PAYMENT" || req.status === "PAID" || req.status === "COMPLETED"
                    ? "Collection is already recorded for this request."
                    : "Confirm the pickup schedule first. Then record the actual collected weights."}
                </p>
              ) : (
                <>
                  <div className="overflow-x-auto rounded-2xl border border-border">
                    <table className="w-full min-w-[520px] text-sm">
                      <thead>
                        <tr className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                          <th className="px-4 py-2.5">Category</th>
                          <th className="px-4 py-2.5">Estimated</th>
                          <th className="px-4 py-2.5">Unit Price</th>
                          <th className="px-4 py-2.5">Actual Weight (kg)</th>
                          <th className="px-4 py-2.5 text-right">Line Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {req.items.map((i) => (
                          <tr key={i._id} className="border-t border-border/70">
                            <td className="px-4 py-2.5 font-medium">{i.categoryName}</td>
                            <td className="px-4 py-2.5">{formatWeight(i.estimatedWeight)}</td>
                            <td className="px-4 py-2.5">{formatCurrency(i.pricePerKg)}</td>
                            <td className="px-4 py-2.5">
                              <Input
                                type="number"
                                min="0"
                                step="0.1"
                                value={weights[i._id] ?? ""}
                                onChange={(e) => setWeights((w) => ({ ...w, [i._id]: e.target.value }))}
                                placeholder="0.0"
                                className="h-9 w-28"
                              />
                            </td>
                            <td className="px-4 py-2.5 text-right font-semibold">
                              {formatCurrency((Number(weights[i._id]) || 0) * i.pricePerKg)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t border-border bg-secondary/50">
                          <td colSpan={4} className="px-4 py-3 text-right font-semibold">
                            Final Collection Fee
                          </td>
                          <td className="px-4 py-3 text-right font-heading text-lg font-semibold text-primary">{formatCurrency(collectPreview)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    The final fee is calculated on the server from actual weights and saved unit prices.
                  </p>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Collection Notes (optional)">
                      <Textarea value={collectNotes} onChange={(e) => setCollectNotes(e.target.value)} placeholder="Condition of waste, access notes, etc." />
                    </Field>
                    <div className="space-y-2">
                      <p className="text-sm font-medium">Collection Proof Image (optional)</p>
                      {proofUrl ? (
                        <div className="relative inline-block">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={proofUrl} alt="Collection proof" className="h-24 w-36 rounded-xl border border-border object-cover" />
                          <button
                            type="button"
                            onClick={() => setProofUrl("")}
                            className="absolute -right-2 -top-2 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-destructive text-white"
                            aria-label="Remove proof image"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <label className="flex h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border text-xs text-muted-foreground hover:border-primary/50">
                          {uploading ? <Spinner /> : <ImagePlus className="h-5 w-5" />}
                          {uploading ? "Uploading..." : "Upload proof image"}
                          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" disabled={uploading} onChange={(e) => handleProof(e.target.files?.[0])} />
                        </label>
                      )}
                    </div>
                  </div>

                  <Button onClick={submitCollection} disabled={working === "collect"}>
                    {working === "collect" ? <Spinner /> : <Scale />} Save Collection & Calculate Final Fee
                  </Button>
                </>
              )}
              {req.collectionNotes && req.status !== "SCHEDULED" && (
                <p className="rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">Recorded notes: {req.collectionNotes}</p>
              )}
            </CardContent>
          </Card>

          {/* Step 4: recycling + complete */}
          {["PAID", "COMPLETED"].includes(req.status) && (
            <Card>
              <CardHeader>
                <CardTitle>Step 4: Complete Request</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {req.status === "COMPLETED" ? (
                  <p className="flex items-center gap-2 text-sm font-medium text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" /> This request is completed. Recycling data is saved.
                  </p>
                ) : (
                  <>
                    <p className="text-sm text-muted-foreground">
                      {allProcessed
                        ? "All waste categories are processed. Mark the request as completed to finish it and notify the customer."
                        : "Record recycling data for every waste category on the Recycling page first."}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button asChild variant={allProcessed ? "outline" : "default"}>
                        <Link href="/operator/recycling">{allProcessed ? "View Recycling" : "Go to Recycling"}</Link>
                      </Button>
                      {canComplete && (
                        <Button variant="accent" onClick={completeRequest} disabled={!!working}>
                          {working === "complete" ? <Spinner /> : <CheckCircle2 />} Mark as Completed
                        </Button>
                      )}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Next Steps</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <p className="flex items-start gap-2">
                <Truck className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> 1. Confirm pickup schedule
              </p>
              <p className="flex items-start gap-2">
                <Scale className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> 2. Collect waste and record actual weights
              </p>
              <p className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> 3. After payment, record recycling in the{" "}
                <Link href="/operator/recycling" className="font-semibold text-primary hover:underline">
                  Recycling
                </Link>{" "}
                page, then mark the request as completed.
              </p>
              {req.status === "AWAITING_PAYMENT" && <p className="text-xs">Waiting for the customer to pay {formatCurrency(req.finalFee)}.</p>}
            </CardContent>
          </Card>
          {req.collectionProof && (
            <Card>
              <CardHeader>
                <CardTitle>Collection Proof</CardTitle>
              </CardHeader>
              <CardContent>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={req.collectionProof} alt="Collection proof" className="w-full rounded-xl border border-border object-cover" />
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
