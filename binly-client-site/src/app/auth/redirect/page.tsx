"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { authClient, type AppUser } from "@/lib/auth-client";
import { dashboardPath } from "@/lib/utils";
import { Spinner } from "@/components/ui/form";

export default function AuthRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    let alive = true;
    const run = async () => {
      for (let i = 0; i < 10; i++) {
        let user: AppUser | undefined;
        try {
          const session = await authClient.getSession();
          user = session?.data?.user as AppUser | undefined;
        } catch {
          // Transient session lookup failure: retry before falling back to login.
        }
        if (user) {
          if (alive) router.replace(dashboardPath(user.role));
          return;
        }
        await new Promise((r) => setTimeout(r, 400));
      }
      if (alive) router.replace("/login");
    };
    run();
    return () => {
      alive = false;
    };
  }, [router]);
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-muted-foreground">
      <Spinner className="h-6 w-6 text-primary" />
      <p className="text-sm">Finishing sign in...</p>
    </div>
  );
}
