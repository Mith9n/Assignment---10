"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  DollarSign,
  Package,
  Recycle,
  Scale,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader, Skeleton } from "@/components/ui/form";
import { StatCard } from "@/components/dashboard/stat-card";
import { apiFetch } from "@/lib/api";
import { formatCurrency, formatWeight } from "@/lib/utils";

const COLORS = ["#1d6b48", "#8cc94a", "#7dbfb3", "#d9a84a", "#6f63b8", "#f08a5d", "#9ca3af", "#e11d48", "#0ea5e9"];

type Data = {
  stats: {
    totalCustomers: number;
    totalOperators: number;
    totalRequests: number;
    pendingRequests: number;
    scheduledPickups: number;
    completedRequests: number;
    totalWasteCollected: number;
    totalRecycledWaste: number;
    totalRevenue: number;
  };
  statusDistribution: { name: string; value: number }[];
  monthlyRequests: { month: string; count: number }[];
  monthlyRevenue: { month: string; revenue: number }[];
  categoryDistribution: { name: string; weight: number; requests: number }[];
  recycledVsNon: { name: string; value: number }[];
  areaStats: { _id: string; requests: number; weight: number }[];
  centerPerformance: { name: string; recycled: number; nonRecycled: number; items: number }[];
};

const tooltipStyle = { borderRadius: 12, border: "1px solid #dde3d9", fontSize: 12 };

export default function AdminDashboardPage() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<Data>("/api/admin/dashboard")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <EmptyState title="Could not load dashboard" description={error} />;
  if (!data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-56" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 9 }).map((_, i) => (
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

  const { stats } = data;
  const recycledPie = data.recycledVsNon.filter((x) => x.value > 0);

  return (
    <div className="space-y-6">
      <PageHeader title="Admin Dashboard" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Total Customers" value={stats.totalCustomers} icon={Users} />
        <StatCard label="Total Operators" value={stats.totalOperators} icon={ShieldCheck} tone="sky" />
        <StatCard label="Total Collection Requests" value={stats.totalRequests} icon={ClipboardList} />
        <StatCard label="Pending Requests" value={stats.pendingRequests} icon={Clock} tone="amber" />
        <StatCard label="Scheduled Pickups" value={stats.scheduledPickups} icon={CalendarClock} tone="sky" />
        <StatCard label="Completed Requests" value={stats.completedRequests} icon={CheckCircle2} tone="emerald" />
        <StatCard label="Total Waste Collected" value={formatWeight(stats.totalWasteCollected)} icon={Scale} tone="violet" />
        <StatCard label="Total Recycled Waste" value={formatWeight(stats.totalRecycledWaste)} icon={Recycle} tone="emerald" />
        <StatCard label="Total Revenue" value={formatCurrency(stats.totalRevenue)} icon={DollarSign} tone="emerald" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Monthly Collection Requests</CardTitle>
          </CardHeader>
          <CardContent>
            {data.monthlyRequests.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">No request data yet.</p>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.monthlyRequests} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e9e2" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Line type="monotone" dataKey="count" name="Requests" stroke="#1d6b48" strokeWidth={3} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Monthly Revenue</CardTitle>
          </CardHeader>
          <CardContent>
            {data.monthlyRevenue.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">No payment data yet.</p>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthlyRevenue} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e9e2" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`$${Number(v).toFixed(2)}`, "Revenue"]} />
                    <Bar dataKey="revenue" name="Revenue" fill="#8cc94a" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Waste Category Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            {data.categoryDistribution.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">No collection data yet.</p>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.categoryDistribution} layout="vertical" margin={{ top: 4, right: 16, left: 12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e5e9e2" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${Number(v)} kg`, "Collected"]} />
                    <Bar dataKey="weight" name="Collected Weight" radius={[0, 8, 8, 0]}>
                      {data.categoryDistribution.map((_, i) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recycled vs Non-Recycled Waste</CardTitle>
          </CardHeader>
          <CardContent>
            {recycledPie.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">Recycling data will appear after collections are processed.</p>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={recycledPie} dataKey="value" nameKey="name" innerRadius={50} outerRadius={86} paddingAngle={3}>
                      {recycledPie.map((_, i) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${Number(v)} kg`, ""]} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Collection Request Status Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            {data.statusDistribution.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">No request data yet.</p>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.statusDistribution} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e9e2" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-15} textAnchor="end" height={50} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="value" name="Requests" radius={[8, 8, 0, 0]}>
                      {data.statusDistribution.map((_, i) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Area-wise Collection Statistics</CardTitle>
          </CardHeader>
          <CardContent>
            {data.areaStats.length === 0 ? (
              <p className="text-sm text-muted-foreground">No area data yet.</p>
            ) : (
              <div className="space-y-3">
                {data.areaStats.map((a) => (
                  <div key={a._id || "unknown"} className="flex items-center justify-between gap-3 rounded-xl border border-border px-4 py-2.5 text-sm">
                    <span className="font-medium">{a._id || "Unknown area"}</span>
                    <span className="text-muted-foreground">
                      {a.requests} request{a.requests === 1 ? "" : "s"} · est. {formatWeight(a.weight)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recycling Center Performance</CardTitle>
          </CardHeader>
          <CardContent>
            {data.centerPerformance.length === 0 ? (
              <p className="text-sm text-muted-foreground">No recycling data yet.</p>
            ) : (
              <div className="space-y-3">
                {data.centerPerformance.map((c) => (
                  <div key={c.name} className="flex items-center justify-between gap-3 rounded-xl border border-border px-4 py-2.5 text-sm">
                    <span className="flex items-center gap-2 font-medium">
                      <Package className="h-4 w-4 text-primary" /> {c.name || "Unassigned center"}
                    </span>
                    <span className="text-muted-foreground">
                      {formatWeight(c.recycled)} recycled · {formatWeight(c.nonRecycled)} non-recyclable · {c.items} item{c.items === 1 ? "" : "s"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <Link href="/admin/requests">Manage Requests</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/admin/operators">Manage Operators</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/admin/categories">Manage Categories</Link>
        </Button>
      </div>
    </div>
  );
}
