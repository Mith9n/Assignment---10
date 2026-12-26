"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Ban, CalendarClock, CheckCircle2, CreditCard, MapPin, Package, Trash2, Truck, User, UserCheck, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Field, Modal, PageHeader, Select, Skeleton, Spinner, StatusBadge, Textarea } from "@/components/ui/form";
import { apiFetch } from "@/lib/api";
import { formatCurrency, formatDate, formatDateTime, formatWeight } from "@/lib/utils";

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
  processingStatus?: string;
  processingNotes?: string;
};

type OperatorOption = { _id: string; name: string; email: string; phone?: string };

type Req = {
  _id: string;
  requestNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  address: string;
  areaName: string;
  city: string;
  preferredDate: string;
  preferredTimeSlot: string;
  scheduledDate?: string | null;
  scheduledTimeSlot?: string;
  instructions?: string;
  status: string;
  paymentStatus: string;
  estimatedFee: number;
  finalFee: number;
  assignedOperatorId?: string;
  assignedOperatorName?: string;
  assignedOperatorPhone?: string;
  rejectionReason?: string;
  cancelReason?: string;
  collectionNotes?: string;
  collectionProof?: string;
  items: Item[];
  timeline: { status: string; at: string; note?: string }[];
  payments: { _id: string; amount: number; transactionId: string; method: string; status: string; paidAt?: string; createdAt: string }[];
  operators: OperatorOption[];
  createdAt: string;
};

export default function AdminRequestDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const [req, setReq] = useState<Req | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [operatorId, setOperatorId] = useState("");
  const [working, setWorking] = useState("");
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const doc = await apiFetch<Req>(`/api/admin/requests/${id}`);
      setReq(doc);
      setOperatorId(doc.assignedOperatorId || "");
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
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  if (error || !req) {
    return (
      <EmptyState
        title="Request not available"
        description={error || "Request not found."}
        action={
          <Button asChild>
            <Link href="/admin/requests">Back to Requests</Link>
          </Button>
        }
      />
    );
  }

  const isNew = req.status === "REQUESTED";
  const canReassign = ["APPROVED", "SCHEDULED"].includes(req.status);
  const canReject = ["REQUESTED", "APPROVED", "SCHEDULED"].includes(req.status);
  const canCancel = ["REQUESTED", "APPROVED", "SCHEDULED"].includes(req.status);
  const hasRecords = ["COLLECTED", "AWAITING_PAYMENT", "PAID", "COMPLETED"].includes(req.status) || req.payments.some((p) => p.status === "PAID");

  const approve = async () => {
    if (!operatorId) return toast.error("Select an operator to assign");
    setWorking("approve");
    try {
      await apiFetch(`/api/admin/requests/${req._id}/approve`, { method: "POST", body: { operatorId } });
      toast.success("Request approved and operator assigned");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not approve request");
    } finally {
      setWorking("");
    }
  };

  const reassign = async () => {
    if (!operatorId) return toast.error("Select an operator");
    setWorking("reassign");
    try {
      await apiFetch(`/api/admin/requests/${req._id}/reassign`, { method: "POST", body: { operatorId } });
      toast.success("Operator reassigned");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not reassign operator");
    } finally {
      setWorking("");
    }
  };

  const reject = async () => {
    if (rejectReason.trim().length < 3) return toast.error("Enter a rejection reason");
    setWorking("reject");
    try {
      await apiFetch(`/api/admin/requests/${req._id}/reject`, { method: "POST", body: { reason: rejectReason.trim() } });
      toast.success("Request rejected");
      setRejectOpen(false);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not reject request");
    } finally {
      setWorking("");
    }
  };

  const cancel = async () => {
    setWorking("cancel");
    try {
      await apiFetch(`/api/admin/requests/${req._id}/cancel`, { method: "POST", body: { reason: cancelReason.trim() } });
      toast.success("Request cancelled");
      setCancelOpen(false);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not cancel request");
    } finally {
      setWorking("");
    }
  };

  const remove = async () => {
    setWorking("delete");
    try {
      await apiFetch(`/api/admin/requests/${req._id}`, { method: "DELETE" });
      toast.success("Request deleted");
      router.push("/admin/requests");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete request");
      setWorking("");
      setDeleteOpen(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title={req.requestNumber}>
        <Button asChild variant="outline" size="sm">
          <Link href="/admin/requests">
            <ArrowLeft /> Back
          </Link>
        </Button>
        {canReject && (
          <Button variant="destructive" onClick={() => setRejectOpen(true)}>
            <XCircle /> Reject
          </Button>
        )}
        {canCancel && (
          <Button variant="outline" onClick={() => setCancelOpen(true)}>
            <Ban /> Cancel
          </Button>
        )}
        {!hasRecords && (
          <Button variant="outline" onClick={() => setDeleteOpen(true)}>
            <Trash2 /> Delete
          </Button>
        )}
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={req.status} />
        <StatusBadge status={req.paymentStatus} />
        {req.rejectionReason && <span className="text-sm text-destructive">Rejected: {req.rejectionReason}</span>}
        {req.cancelReason && <span className="text-sm text-muted-foreground">Cancelled: {req.cancelReason}</span>}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Customer & Pickup Information</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="flex items-start gap-3 rounded-xl border border-border bg-background p-3">
                <User className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <div>
                  <p className="text-xs text-muted-foreground">Customer</p>
                  <p className="font-semibold">{req.customerName}</p>
                  <p className="text-xs text-muted-foreground">{req.customerEmail}</p>
                  {req.customerPhone && <p className="text-xs">{req.customerPhone}</p>}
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
                  <p className="text-xs text-muted-foreground">Preferred Pickup</p>
                  <p className="font-medium">
                    {formatDate(req.preferredDate)} · {req.preferredTimeSlot}
                  </p>
                  {req.scheduledDate && (
                    <p className="text-xs text-muted-foreground">
                      Scheduled: {formatDate(req.scheduledDate)} · {req.scheduledTimeSlot}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-border bg-background p-3">
                <Truck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <div>
                  <p className="text-xs text-muted-foreground">Assigned Operator</p>
                  <p className="font-medium">{req.assignedOperatorName || "Not assigned"}</p>
                  {req.assignedOperatorPhone && <p className="text-xs text-muted-foreground">{req.assignedOperatorPhone}</p>}
                </div>
              </div>
              {req.instructions && (
                <p className="rounded-xl bg-muted/60 p-3 text-muted-foreground sm:col-span-2">
                  <span className="font-semibold text-foreground">Instructions: </span>
                  {req.instructions}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Waste Items & Recycling</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {req.items.map((i) => (
                <div key={i._id} className="rounded-2xl border border-border bg-background p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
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
                        <p className="font-heading text-base font-semibold">{i.categoryName}</p>
                        <p className="text-xs text-muted-foreground">{formatCurrency(i.pricePerKg)} per kg</p>
                      </div>
                    </div>
                    <StatusBadge status={i.processingStatus || "PENDING"} />
                  </div>
                  <div className="mt-3 grid gap-2 text-sm sm:grid-cols-4">
                    <div className="rounded-xl bg-muted/60 px-3 py-2">
                      <p className="text-xs text-muted-foreground">Estimated</p>
                      <p className="font-semibold">{formatWeight(i.estimatedWeight)}</p>
                    </div>
                    <div className="rounded-xl bg-muted/60 px-3 py-2">
                      <p className="text-xs text-muted-foreground">Actual</p>
                      <p className="font-semibold">{i.actualWeight != null ? formatWeight(i.actualWeight) : "—"}</p>
                    </div>
                    <div className="rounded-xl bg-muted/60 px-3 py-2">
                      <p className="text-xs text-muted-foreground">Recyclable</p>
                      <p className="font-semibold">{i.recyclableWeight != null ? formatWeight(i.recyclableWeight) : "—"}</p>
                    </div>
                    <div className="rounded-xl bg-muted/60 px-3 py-2">
                      <p className="text-xs text-muted-foreground">Non-recyclable</p>
                      <p className="font-semibold">{i.nonRecyclableWeight != null ? formatWeight(i.nonRecyclableWeight) : "—"}</p>
                    </div>
                  </div>
                  {(i.recyclingCenterName || i.processingNotes) && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {i.recyclingCenterName ? `Center: ${i.recyclingCenterName}. ` : ""}
                      {i.processingNotes}
                    </p>
                  )}
                </div>
              ))}
              {req.collectionNotes && (
                <p className="rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">
                  <span className="font-semibold text-foreground">Collection notes: </span>
                  {req.collectionNotes}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Status Timeline</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {req.timeline.map((t, i) => (
                <div key={i} className="flex items-start gap-3 text-sm">
                  <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-primary" />
                  <div>
                    <p className="font-semibold">{t.status}</p>
                    {t.note && <p className="text-muted-foreground">{t.note}</p>}
                    <p className="text-xs text-muted-foreground">{formatDateTime(t.at)}</p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{isNew ? "Approve & Assign Operator" : canReassign ? "Reassign Operator" : "Operator Assignment"}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {isNew || canReassign ? (
                <>
                  <Field label="Select an active operator" required>
                    <Select value={operatorId} onChange={(e) => setOperatorId(e.target.value)}>
                      <option value="">Select operator</option>
                      {req.operators.map((o) => (
                        <option key={o._id} value={o._id}>
                          {o.name} ({o.email})
                        </option>
                      ))}
                    </Select>
                  </Field>
                  {req.operators.length === 0 && (
                    <p className="text-xs text-amber-700">
                      No active operators. Create one in{" "}
                      <Link href="/admin/operators" className="font-semibold underline">
                        Manage Operators
                      </Link>
                      .
                    </p>
                  )}
                  {isNew ? (
                    <Button className="w-full" onClick={approve} disabled={working === "approve" || !operatorId}>
                      {working === "approve" ? <Spinner /> : <CheckCircle2 />} Approve & Assign
                    </Button>
                  ) : (
                    <Button className="w-full" onClick={reassign} disabled={working === "reassign" || !operatorId || operatorId === req.assignedOperatorId}>
                      {working === "reassign" ? <Spinner /> : <UserCheck />} Reassign Operator
                    </Button>
                  )}
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {req.assignedOperatorName ? `Assigned to ${req.assignedOperatorName}.` : "No operator actions available for this status."}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Fees & Payments</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Estimated fee</span>
                <span className="font-semibold">{formatCurrency(req.estimatedFee)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Final fee</span>
                <span className="font-heading text-lg font-semibold text-primary">{req.finalFee > 0 ? formatCurrency(req.finalFee) : "—"}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Payment status</span>
                <StatusBadge status={req.paymentStatus} />
              </div>
              {req.payments.length > 0 && (
                <div className="space-y-2 pt-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Transactions</p>
                  {req.payments.map((p) => (
                    <div key={p._id} className="rounded-xl border border-border p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 font-semibold">
                          <CreditCard className="h-3.5 w-3.5" /> {formatCurrency(p.amount)}
                        </span>
                        <StatusBadge status={p.status} />
                      </div>
                      <p className="mt-1 break-all font-mono text-[11px] text-muted-foreground">{p.transactionId || "No transaction id yet"}</p>
                      <p className="text-muted-foreground">{formatDateTime(p.paidAt || p.createdAt)}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recycling Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Collected</span>
                <span className="font-semibold">{formatWeight(req.items.reduce((s, i) => s + (i.actualWeight || 0), 0))}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Recycled</span>
                <span className="font-semibold text-emerald-700">{formatWeight(req.items.reduce((s, i) => s + (i.recyclableWeight || 0), 0))}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Non-recyclable</span>
                <span className="font-semibold">{formatWeight(req.items.reduce((s, i) => s + (i.nonRecyclableWeight || 0), 0))}</span>
              </div>
              {req.collectionProof && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={req.collectionProof} alt="Collection proof" className="mt-2 w-full rounded-xl border border-border object-cover" />
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Modal
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title="Reject this request?"
        footer={
          <>
            <Button variant="outline" onClick={() => setRejectOpen(false)} disabled={working === "reject"}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={reject} disabled={working === "reject"}>
              {working === "reject" ? <Spinner /> : <XCircle />} Reject Request
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">The customer will be notified with your reason.</p>
        <Textarea className="mt-3" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Reason for rejection (required)" />
      </Modal>

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel this request?"
        footer={
          <>
            <Button variant="outline" onClick={() => setCancelOpen(false)} disabled={working === "cancel"}>
              Keep Request
            </Button>
            <Button variant="destructive" onClick={cancel} disabled={working === "cancel"}>
              {working === "cancel" ? <Spinner /> : <Ban />} Cancel Request
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">The customer and assigned operator will be notified.</p>
        <Textarea className="mt-3" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Reason for cancellation (optional)" />
      </Modal>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete this request?"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleteOpen(false)} disabled={working === "delete"}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={remove} disabled={working === "delete"}>
              {working === "delete" ? <Spinner /> : <Trash2 />} Delete Permanently
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">This cannot be undone. Requests with collection or payment records cannot be deleted.</p>
      </Modal>
    </div>
  );
}
