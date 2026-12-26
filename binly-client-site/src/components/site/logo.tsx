import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({ className, light = false }: { className?: string; light?: boolean }) {
  return (
    <Link href="/" className={cn("inline-flex items-center", className)} aria-label="Binly home">
      {light ? (
        <span className="inline-flex items-center rounded-xl bg-white px-4 py-2 shadow-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo.png" alt="Binly" className="h-10 w-auto object-contain" />
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/images/logo.png" alt="Binly" className="h-12 w-auto object-contain sm:h-14" />
      )}
    </Link>
  );
}
