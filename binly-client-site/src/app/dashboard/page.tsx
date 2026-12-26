"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, CheckCircle2, ClipboardList, Clock, DollarSign, Package, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader, Skeleton, StatusBadge } from "@/components/ui/form";
import { StatCard } from "@/components/dashboard/stat-card";
import { Td, Th, TableWrap } from "@/components/ui/table";
import { apiFetch } from "@/lib/api";
import { formatCurrency, formatDate, formatWeight, label } from "@/lib/utils";

type RequestRow = {
  _id: string;
  requestNumber: string;
  status: string;
  paymentStatus: string;
  estimatedFee: number;
  finalFee: number;
  preferredDate: string;
  items: { categoryName: string; estimatedWeight: number }[];
};

type Data = {
  stats: {
    totalRequests: number;
    pendingRequests: number;
    scheduledPickups: number;
    completedCollections: number;
    totalWasteCollected: number;
    totalAmountPaid: number;
  };
  statusOverview: Record<string, number>;
  recent: RequestRow[];
};

export default function CustomerDashboardPage() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<Data>("/api/customer/dashboard")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <EmptyState title="Could not load dashboard" description={error} />;

  if (!data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-56" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  const { stats } = data;
  const overview = Object.entries(data.statusOverview);

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard Overview">
        <Button asChild>
          <Link href="/dashboard/request-pickup">
            <Package /> Request Pickup
          </Link>
        </Button>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Total Requests" value={stats.totalRequests} icon={ClipboardList} />
        <StatCard label="Pending Requests" value={stats.pendingRequests} icon={Clock} tone="amber" />
        <StatCard label="Scheduled Pickups" value={stats.scheduledPickups} icon={CalendarClock} tone="sky" />
        <StatCard label="Completed Collections" value={stats.completedCollections} icon={CheckCircle2} tone="emerald" />
        <StatCard label="Total Waste Collected" value={formatWeight(stats.totalWasteCollected)} icon={Scale} tone="violet" />
        <StatCard label="Total Amount Paid" value={formatCurrency(stats.totalAmountPaid)} icon={DollarSign} tone="emerald" />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Recent Collection Requests</CardTitle>
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/requests">
                View all <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {data.recent.length === 0 ? (
              <EmptyState
                icon={<Package className="h-8 w-8" />}
                title="No requests yet"
                description="Submit your first waste collection request and it will appear here."
                action={
                  <Button asChild size="sm">
                    <Link href="/dashboard/request-pickup">Request Pickup</Link>
                  </Button>
                }
              />
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Request</Th>
                    <Th>Categories</Th>
                    <Th>Preferred Date</Th>
                    <Th>Fee</Th>
                    <Th>Status</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {data.recent.map((r) => (
                    <tr key={r._id} className="hover:bg-muted/40">
                      <Td className="font-semibold">{r.requestNumber}</Td>
                      <Td className="text-muted-foreground">{r.items.map((i) => i.categoryName).join(", ")}</Td>
                      <Td>{formatDate(r.preferredDate)}</Td>
                      <Td>{formatCurrency(r.finalFee || r.estimatedFee)}</Td>
                      <Td>
                        <StatusBadge status={r.status} />
                      </Td>
                      <Td>
                        <Button asChild variant="ghost" size="sm">
                          <Link href={`/dashboard/requests/${r._id}`}>Details</Link>
                        </Button>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Request Status Overview</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {overview.length === 0 ? (
              <p className="text-sm text-muted-foreground">No status data yet.</p>
            ) : (
              overview.map(([status, count]) => (
                <div key={status}>
                  <div className="mb-1.5 flex items-center justify-between text-sm">
                    <span className="font-medium">{label(status)}</span>
                    <span className="text-muted-foreground">{count}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${Math.max(6, (count / Math.max(1, stats.totalRequests)) * 100)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
