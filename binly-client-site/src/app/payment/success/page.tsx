"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Spinner } from "@/components/ui/form";
import { apiFetch } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";

type Result = { paid: boolean; requestId?: string; requestNumber?: string; amount?: number; reason?: string; error?: string };

function SuccessInner() {
  const params = useSearchParams();
  const sessionId = params.get("session_id") || "";
  const [result, setResult] = useState<Result | null>(() =>
    sessionId ? null : { paid: false, error: "Missing payment session reference." }
  );
  const [loading, setLoading] = useState(Boolean(sessionId));

  useEffect(() => {
    if (!sessionId) return;
    let alive = true;
    apiFetch<Result>(`/api/payments/verify?session_id=${encodeURIComponent(sessionId)}`)
      .then((r) => alive && setResult(r))
      .catch((e) => alive && setResult({ paid: false, error: e instanceof Error ? e.message : "Could not verify payment" }))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [sessionId]);

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col justify-center px-4 py-20">
      <Card>
        <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
          {loading ? (
            <>
              <Spinner className="h-8 w-8 text-primary" />
              <h1 className="font-heading text-2xl font-semibold">Verifying your payment...</h1>
              <p className="text-sm text-muted-foreground">Please wait. We confirm every payment with the gateway on our server.</p>
            </>
          ) : result?.paid ? (
            <>
              <CheckCircle2 className="h-14 w-14 text-emerald-600" />
              <h1 className="font-heading text-2xl font-semibold">Payment successful</h1>
              <p className="text-sm text-muted-foreground">
                Payment {result.requestNumber ? `for ${result.requestNumber}` : ""} is verified
                {result.amount ? ` (${formatCurrency(result.amount)})` : ""}. Our operator will record the recycling next.
              </p>
              <div className="mt-2 flex gap-2">
                <Button asChild>
                  <Link href={result.requestId ? `/dashboard/requests/${result.requestId}` : "/dashboard/requests"}>View Request</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/dashboard/payments">Payment History</Link>
                </Button>
              </div>
            </>
          ) : (
            <>
              <XCircle className="h-14 w-14 text-destructive" />
              <h1 className="font-heading text-2xl font-semibold">Payment not completed</h1>
              <p className="text-sm text-muted-foreground">
                {result?.error || result?.reason || "We could not verify this payment."} You can try again from your request page.
              </p>
              <div className="mt-2 flex gap-2">
                <Button asChild>
                  <Link href={result?.requestId ? `/dashboard/requests/${result.requestId}` : "/dashboard/requests"}>Back to Request</Link>
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function PaymentSuccessPage() {
  return (
    <Suspense fallback={<div className="min-h-[60vh]" />}>
      <SuccessInner />
    </Suspense>
  );
}
