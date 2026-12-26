"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CheckCircle2, ClipboardCheck, ClipboardList, Clock, Scale, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader, Skeleton, StatusBadge } from "@/components/ui/form";
import { StatCard } from "@/components/dashboard/stat-card";
import { Td, Th, TableWrap } from "@/components/ui/table";
import { apiFetch } from "@/lib/api";
import { formatDate, formatWeight, label } from "@/lib/utils";

const COLORS = ["#1d6b48", "#8cc94a", "#7dbfb3", "#d9a84a", "#6f63b8", "#f08a5d"];

type Data = {
  stats: {
    totalAssigned: number;
    newAssigned: number;
    scheduledPickups: number;
    collected: number;
    awaitingPayment: number;
    completed: number;
    totalCollectedWeight: number;
  };
  statusOverview: Record<string, number>;
  categoryDistribution: { name: string; weight: number; requests: number }[];
  recent: {
    _id: string;
    requestNumber: string;
    customerName: string;
    status: string;
    preferredDate: string;
    areaName: string;
  }[];
};

export default function OperatorDashboardPage() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<Data>("/api/operator/dashboard")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <EmptyState title="Could not load dashboard" description={error} />;
  if (!data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-56" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    );
  }

  const statusData = Object.entries(data.statusOverview).map(([name, count]) => ({ name: label(name), count }));
  const hasWeight = data.categoryDistribution.some((c) => c.weight > 0);

  return (
    <div className="space-y-6">
      <PageHeader title="Operator Dashboard">
        <Button asChild>
          <Link href="/operator/requests">
            <Truck /> Assigned Requests
          </Link>
        </Button>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Total Assigned" value={data.stats.totalAssigned} icon={ClipboardList} />
        <StatCard label="New Assigned" value={data.stats.newAssigned} icon={ClipboardCheck} tone="amber" />
        <StatCard label="Scheduled Pickups" value={data.stats.scheduledPickups} icon={Clock} tone="sky" />
        <StatCard label="Collected Requests" value={data.stats.collected} icon={Scale} tone="violet" />
        <StatCard label="Completed Requests" value={data.stats.completed} icon={CheckCircle2} tone="emerald" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Collection Statistics</CardTitle>
          </CardHeader>
          <CardContent>
            {statusData.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">No assigned requests yet.</p>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e9e2" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-18} textAnchor="end" height={56} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #dde3d9", fontSize: 12 }} />
                    <Bar dataKey="count" name="Requests" fill="#1d6b48" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Waste Category Distribution</CardTitle>
            <span className="text-xs font-semibold text-primary">Total: {formatWeight(data.stats.totalCollectedWeight)}</span>
          </CardHeader>
          <CardContent>
            {!hasWeight ? (
              <p className="py-10 text-center text-sm text-muted-foreground">Collected weights will appear here after pickups.</p>
            ) : (
              <div className="grid items-center gap-4 sm:grid-cols-2">
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={data.categoryDistribution} dataKey="weight" nameKey="name" innerRadius={44} outerRadius={78} paddingAngle={3}>
                        {data.categoryDistribution.map((_, i) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #dde3d9", fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2">
                  {data.categoryDistribution.map((c, i) => (
                    <div key={c.name} className="flex items-center justify-between gap-2 text-sm">
                      <span className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                        {c.name}
                      </span>
                      <span className="font-semibold">{formatWeight(c.weight)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Recently Updated Requests</CardTitle>
          <Button asChild variant="outline" size="sm">
            <Link href="/operator/requests">View all</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {data.recent.length === 0 ? (
            <EmptyState icon={<Truck className="h-8 w-8" />} title="No assigned requests" description="New requests assigned by admin will appear here." />
          ) : (
            <TableWrap>
              <thead>
                <tr>
                  <Th>Request</Th>
                  <Th>Customer</Th>
                  <Th>Area</Th>
                  <Th>Preferred Date</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {data.recent.map((r) => (
                  <tr key={r._id} className="hover:bg-muted/40">
                    <Td className="font-semibold">{r.requestNumber}</Td>
                    <Td>{r.customerName}</Td>
                    <Td className="text-muted-foreground">{r.areaName}</Td>
                    <Td>{formatDate(r.preferredDate)}</Td>
                    <Td>
                      <StatusBadge status={r.status} />
                    </Td>
                    <Td>
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/operator/requests/${r._id}`}>Open</Link>
                      </Button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
