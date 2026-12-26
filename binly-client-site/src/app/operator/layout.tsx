import { DashboardShell } from "@/components/dashboard/shell";

export default function OperatorLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell role="operator">{children}</DashboardShell>;
}
