import Link from "next/link";
import { LogIn, ShieldAlert } from "lucide-react";

export default function UnauthorizedPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
        <ShieldAlert className="h-8 w-8" />
      </span>
      <p className="font-heading text-6xl font-semibold text-primary">401</p>
      <h1 className="font-heading text-2xl font-semibold">Login required</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        You need to be logged in to view this page. Please log in with your Binly account to continue.
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Link
          href="/login"
          className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          <LogIn className="h-4 w-4" /> Go to Login
        </Link>
        <Link
          href="/"
          className="inline-flex h-10 items-center rounded-full border border-border bg-card px-5 text-sm font-semibold hover:bg-secondary"
        >
          Back to Home
        </Link>
      </div>
    </div>
  );
}
