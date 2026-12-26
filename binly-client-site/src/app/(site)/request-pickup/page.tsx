"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession, type AppUser } from "@/lib/auth-client";
import { dashboardPath } from "@/lib/utils";
import { Spinner } from "@/components/ui/form";

function RedirectInner() {
  const { data: session, isPending } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (isPending) return;
    const user = session?.user as AppUser | undefined;
    const qs = searchParams.toString();
    if (!user) {
      const next = `/dashboard/request-pickup${qs ? `?${qs}` : ""}`;
      router.replace(`/login?next=${encodeURIComponent(next)}`);
    } else if (user.role === "customer") {
      router.replace(`/dashboard/request-pickup${qs ? `?${qs}` : ""}`);
    } else {
      router.replace(dashboardPath(user.role));
    }
  }, [isPending, session, router, searchParams]);

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-muted-foreground">
      <Spinner className="h-6 w-6 text-primary" />
      <p className="text-sm">Taking you to the pickup request page...</p>
    </div>
  );
}

export default function RequestPickupRedirectPage() {
  return (
    <Suspense fallback={<div className="min-h-[50vh]" />}>
      <RedirectInner />
    </Suspense>
  );
}
