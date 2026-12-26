"use client";

import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { apiFetch } from "@/lib/api";

function CancelledInner() {
  const params = useSearchParams();
  const requestId = params.get("requestId") || "";

  useEffect(() => {
    if (!requestId) return;
    apiFetch("/api/payments/cancel", { method: "POST", body: { requestId } }).catch(() => {});
  }, [requestId]);

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col justify-center px-4 py-20">
      <Card>
        <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
          <XCircle className="h-14 w-14 text-amber-500" />
          <h1 className="font-heading text-2xl font-semibold">Payment cancelled</h1>
          <p className="text-sm text-muted-foreground">
            Your payment was cancelled and you were not charged. You can retry the payment any time from your request page.
          </p>
          <div className="mt-2 flex gap-2">
            <Button asChild>
              <Link href={requestId ? `/dashboard/requests/${requestId}` : "/dashboard/requests"}>Back to Request</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/dashboard/requests">My Requests</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function PaymentCancelledPage() {
  return (
    <Suspense fallback={<div className="min-h-[60vh]" />}>
      <CancelledInner />
    </Suspense>
  );
}
