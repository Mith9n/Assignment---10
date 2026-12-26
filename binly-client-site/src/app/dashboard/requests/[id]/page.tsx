"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  CreditCard,
  MapPin,
  Package,
  User,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Modal, PageHeader, Skeleton, Spinner, StatusBadge, Textarea } from "@/components/ui/form";
import { apiFetch } from "@/lib/api";
import { cn, formatCurrency, formatDate, formatDateTime, formatWeight, label } from "@/lib/utils";

type Item = {
  _id: string;
  categoryName: string;
  categoryImage?: string;
  pricePerKg: number;
  estimatedWeight: number;
  actualWeight?: number | null;
  recyclableWeight?: number | null;
  nonRecyclableWeight?: number | null;
  recyclingCenterName?: string;
  processingNotes?: string;
  processingStatus?: string;
  description?: string;
  image?: string;
};

type TimelineEntry = { status: string; at: string; note?: string };

type Req = {
  _id: string;
  requestNumber: string;
  status: string;
  paymentStatus: string;
  estimatedFee: number;
  finalFee: number;
  address: string;
  areaName: string;
  city: string;
  preferredDate: string;
  preferredTimeSlot: string;
  scheduledDate?: string | null;
  scheduledTimeSlot?: string;
  instructions?: string;
  assignedOperatorName?: string;
  assignedOperatorPhone?: string;
  collectionNotes?: string;
  rejectionReason?: string;
  cancelReason?: string;
  collectedAt?: string;
  items: Item[];
  timeline: TimelineEntry[];
  createdAt: string;
};

const PROGRESS_STEPS = ["REQUESTED", "APPROVED", "SCHEDULED", "COLLECTED", "AWAITING_PAYMENT", "PAID", "COMPLETED"];

function CustomerRequestDetail() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [req, setReq] = useState<Req | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [working, setWorking] = useState(false);

  const load = useCallback(async () => {
    try {
      setReq(await apiFetch<Req>(`/api/customer/requests/${id}`));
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

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-64 w-full lg:col-span-2" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }
  if (error || !req) {
    return (
      <EmptyState
        title="Request not available"
        description={error || "This request was not found."}
        action={
          <Button asChild>
            <Link href="/dashboard/requests">Back to My Requests</Link>
          </Button>
        }
      />
    );
  }

  const canCancel = ["REQUESTED", "APPROVED", "SCHEDULED"].includes(req.status);
  const canPay = req.status === "AWAITING_PAYMENT" && req.paymentStatus !== "PAID";
  const currentStep = PROGRESS_STEPS.indexOf(req.status);
  const processedItems = req.items.filter((i) => i.processingStatus === "PROCESSED");
  const totalActual = req.items.reduce((s, i) => s + (i.actualWeight || 0), 0);
  const totalRecyclable = req.items.reduce((s, i) => s + (i.recyclableWeight || 0), 0);

  const cancelRequest = async () => {
    setWorking(true);
    try {
      const updated = await apiFetch<Req>(`/api/customer/requests/${req._id}/cancel`, { method: "POST", body: { reason: cancelReason } });
      setReq(updated);
      setCancelOpen(false);
      toast.success("Request cancelled");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not cancel request");
    } finally {
      setWorking(false);
    }
  };

  const payNow = async () => {
    setWorking(true);
    try {
      const data = await apiFetch<{ url: string }>("/api/payments/checkout", { method: "POST", body: { requestId: req._id } });
      if (data.url) window.location.href = data.url;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not start payment");
      setWorking(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title={req.requestNumber}>
        <Button asChild variant="outline" size="sm">
          <Link href="/dashboard/requests">
            <ArrowLeft /> Back
          </Link>
        </Button>
        {canPay && (
          <Button onClick={payNow} disabled={working}>
            {working ? <Spinner /> : <CreditCard />} Pay Now ({formatCurrency(req.finalFee)})
          </Button>
        )}
        {canCancel && (
          <Button variant="destructive" onClick={() => setCancelOpen(true)} disabled={working}>
            <XCircle /> Cancel Request
          </Button>
        )}
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={req.status} />
        <StatusBadge status={req.paymentStatus} />
        {req.status === "REJECTED" && req.rejectionReason && (
          <span className="text-sm text-destructive">Reason: {req.rejectionReason}</span>
        )}
        {req.status === "CANCELLED" && req.cancelReason && (
          <span className="text-sm text-muted-foreground">Reason: {req.cancelReason}</span>
        )}
      </div>

      {/* Status timeline */}
      <Card>
        <CardHeader>
          <CardTitle>Progress Timeline</CardTitle>
        </CardHeader>
        <CardContent>
          {["REJECTED", "CANCELLED"].includes(req.status) ? (
            <p className="text-sm text-muted-foreground">
              This request was {label(req.status).toLowerCase()} on {formatDateTime(req.timeline.find((t) => t.status === req.status)?.at || req.createdAt)}.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-4 lg:grid-cols-7">
              {PROGRESS_STEPS.map((s, i) => (
                <div
                  key={s}
                  className={cn(
                    "rounded-xl border p-3 text-xs font-semibold",
                    i <= currentStep ? "border-primary/40 bg-secondary text-primary" : "border-border bg-card text-muted-foreground"
                  )}
                >
                  <span className="mb-1.5 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold" style={{ background: i <= currentStep ? "#1d6b48" : "#e5e7eb", color: i <= currentStep ? "#fff" : "#4b5563" }}>
                    {i + 1}
                  </span>
                  {label(s)}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Waste Categories</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {req.items.map((i) => (
              <div key={i._id} className="rounded-2xl border border-border bg-background p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-muted">
                      {i.categoryImage ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={i.categoryImage} alt={i.categoryName} className="h-full w-full object-cover" />
                      ) : (
                        <Package className="h-5 w-5 text-primary" />
                      )}
                    </span>
                    <div>
                      <p className="font-heading text-lg font-semibold">{i.categoryName}</p>
                      <p className="text-xs text-muted-foreground">{formatCurrency(i.pricePerKg)} per kg</p>
                    </div>
                  </div>
                  <StatusBadge status={i.processingStatus || "PENDING"} />
                </div>
                <div className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
                  <div className="rounded-xl bg-muted/60 px-3 py-2">
                    <p className="text-xs text-muted-foreground">Estimated weight</p>
                    <p className="font-semibold">{formatWeight(i.estimatedWeight)}</p>
                  </div>
                  <div className="rounded-xl bg-muted/60 px-3 py-2">
                    <p className="text-xs text-muted-foreground">Actual weight</p>
                    <p className="font-semibold">{i.actualWeight != null ? formatWeight(i.actualWeight) : "Not recorded yet"}</p>
                  </div>
                  <div className="rounded-xl bg-muted/60 px-3 py-2">
                    <p className="text-xs text-muted-foreground">Recycled</p>
                    <p className="font-semibold">
                      {i.recyclableWeight != null ? formatWeight(i.recyclableWeight) : "Pending"}
                      {i.nonRecyclableWeight != null && (
                        <span className="font-normal text-muted-foreground"> · {formatWeight(i.nonRecyclableWeight)} non-recyclable</span>
                      )}
                    </p>
                  </div>
                </div>
                {i.description && <p className="mt-2 text-sm text-muted-foreground">Note: {i.description}</p>}
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Fees & Payment</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Estimated fee</span>
                <span className="font-semibold">{formatCurrency(req.estimatedFee)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Final collection fee</span>
                <span className="font-heading text-lg font-semibold text-primary">
                  {req.finalFee > 0 ? formatCurrency(req.finalFee) : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Payment status</span>
                <StatusBadge status={req.paymentStatus} />
              </div>
              {canPay && (
                <Button className="mt-2 w-full" onClick={payNow} disabled={working}>
                  {working ? <Spinner /> : <CreditCard />} Pay Now
                </Button>
              )}
              {req.paymentStatus === "FAILED" && req.status === "AWAITING_PAYMENT" && (
                <p className="text-xs text-rose-600">Your last payment attempt did not complete. You can try again.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Pickup Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>
                  {req.address}
                  <br />
                  <span className="text-muted-foreground">{req.areaName}</span>
                </span>
              </p>
              <p className="flex items-start gap-2">
                <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span>
                  <span className="text-muted-foreground">Preferred:</span> {formatDate(req.preferredDate)} · {req.preferredTimeSlot}
                  {req.scheduledDate && (
                    <>
                      <br />
                      <span className="text-muted-foreground">Scheduled:</span> {formatDate(req.scheduledDate)} · {req.scheduledTimeSlot}
                    </>
                  )}
                </span>
              </p>
              {req.assignedOperatorName && (
                <p className="flex items-start gap-2">
                  <User className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span>
                    <span className="text-muted-foreground">Operator:</span> {req.assignedOperatorName}
                    {req.assignedOperatorPhone ? ` · ${req.assignedOperatorPhone}` : ""}
                  </span>
                </p>
              )}
              {req.instructions && <p className="rounded-xl bg-muted/60 p-3 text-muted-foreground">Instructions: {req.instructions}</p>}
              {req.collectionNotes && <p className="rounded-xl bg-muted/60 p-3 text-muted-foreground">Collection notes: {req.collectionNotes}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recycling Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {processedItems.length === 0 ? (
                <p className="text-muted-foreground">Recycling details appear here after the operator processes the waste.</p>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Total collected</span>
                    <span className="font-semibold">{formatWeight(totalActual)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Recycled</span>
                    <span className="font-semibold text-emerald-700">{formatWeight(totalRecyclable)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Recycled share</span>
                    <span className="font-semibold">{totalActual > 0 ? Math.round((totalRecyclable / totalActual) * 100) : 0}%</span>
                  </div>
                  {processedItems.map((i) => (
                    <div key={i._id} className="rounded-xl bg-muted/60 p-3 text-xs">
                      <p className="font-semibold text-foreground">{i.categoryName}</p>
                      <p className="text-muted-foreground">
                        Recycled {formatWeight(i.recyclableWeight)} · Non-recyclable {formatWeight(i.nonRecyclableWeight)}
                        {i.recyclingCenterName ? ` · ${i.recyclingCenterName}` : ""}
                      </p>
                      {i.processingNotes && <p className="mt-1 text-muted-foreground">{i.processingNotes}</p>}
                    </div>
                  ))}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel this request?"
        footer={
          <>
            <Button variant="outline" onClick={() => setCancelOpen(false)} disabled={working}>
              Keep Request
            </Button>
            <Button variant="destructive" onClick={cancelRequest} disabled={working}>
              {working ? <Spinner /> : <XCircle />} Cancel Request
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          This request will be cancelled and cannot be restored. Tell us why (optional).
        </p>
        <Textarea className="mt-3" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Reason for cancellation" />
      </Modal>
    </div>
  );
}

export default function CustomerRequestDetailPage() {
  return <CustomerRequestDetail />;
}
