import Link from "next/link";
import { Ban, Home } from "lucide-react";

export default function AccessDeniedPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
        <Ban className="h-8 w-8" />
      </span>
      <p className="font-heading text-6xl font-semibold text-primary">403</p>
      <h1 className="font-heading text-2xl font-semibold">Access denied</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        Your account does not have permission to open this page. You may have tried to open a dashboard that belongs to another role.
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Link
          href="/login"
          className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          Switch Account
        </Link>
        <Link
          href="/"
          className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-card px-5 text-sm font-semibold hover:bg-secondary"
        >
          <Home className="h-4 w-4" /> Back to Home
        </Link>
      </div>
    </div>
  );
}
