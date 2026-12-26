"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Eye, Package, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, Input, PageHeader, Select, StatusBadge } from "@/components/ui/form";
import { Pagination, TableSkeleton, TableWrap, Td, Th } from "@/components/ui/table";
import { apiFetch } from "@/lib/api";
import { formatCurrency, formatDate, formatWeight, REQUEST_STATUSES, label } from "@/lib/utils";

type Row = {
  _id: string;
  requestNumber: string;
  status: string;
  paymentStatus: string;
  estimatedFee: number;
  finalFee: number;
  preferredDate: string;
  createdAt: string;
  areaName: string;
  items: { categoryName: string; estimatedWeight: number; actualWeight?: number | null }[];
};

type Res = { items: Row[]; total: number; page: number; pages: number };

export default function MyRequestsPage() {
  const [data, setData] = useState<Res | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "8", search, status, sort });
      setData(await apiFetch<Res>(`/api/customer/requests?${qs}`));
    } catch {
      setData({ items: [], total: 0, page: 1, pages: 1 });
    } finally {
      setLoading(false);
    }
  }, [page, search, status, sort]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => setPage(1), [search, status, sort]);

  return (
    <div className="space-y-6">
      <PageHeader title="My Collection Requests">
        <Button asChild>
          <Link href="/dashboard/request-pickup">New Request</Link>
        </Button>
      </PageHeader>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_200px_200px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by request number..." className="pl-10" />
        </div>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="ALL">All statuses</option>
          {REQUEST_STATUSES.map((s) => (
            <option key={s} value={s}>
              {label(s)}
            </option>
          ))}
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort requests">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="pickup">Pickup date</option>
          <option value="amount">Highest amount</option>
        </Select>
      </div>

      {loading && !data ? (
        <TableSkeleton rows={6} cols={7} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          icon={<Package className="h-8 w-8" />}
          title="No requests found"
          description="Try a different search or filter, or create a new collection request."
        />
      ) : (
        <>
          <div className={loading ? "opacity-60 transition" : "transition"}>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Request</Th>
                  <Th>Categories</Th>
                  <Th>Est. Weight</Th>
                  <Th>Pickup Date</Th>
                  <Th>Fee</Th>
                  <Th>Status</Th>
                  <Th>Payment</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => (
                  <tr key={r._id} className="hover:bg-muted/40">
                    <Td>
                      <p className="font-semibold">{r.requestNumber}</p>
                      <p className="text-xs text-muted-foreground">{formatDate(r.createdAt)}</p>
                    </Td>
                    <Td className="max-w-56 truncate text-muted-foreground">{r.items.map((i) => i.categoryName).join(", ")}</Td>
                    <Td>{formatWeight(r.items.reduce((s, i) => s + (i.actualWeight ?? i.estimatedWeight ?? 0), 0))}</Td>
                    <Td>{formatDate(r.preferredDate)}</Td>
                    <Td>{formatCurrency(r.finalFee || r.estimatedFee)}</Td>
                    <Td>
                      <StatusBadge status={r.status} />
                    </Td>
                    <Td>
                      <StatusBadge status={r.paymentStatus} />
                    </Td>
                    <Td>
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/dashboard/requests/${r._id}`}>
                          <Eye /> Details
                        </Link>
                      </Button>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          </div>
          <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
        </>
      )}
    </div>
  );
}
