"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Eye, Search, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, Input, PageHeader, Select, StatusBadge } from "@/components/ui/form";
import { Pagination, TableSkeleton, TableWrap, Td, Th } from "@/components/ui/table";
import { apiFetch } from "@/lib/api";
import { formatDate, formatWeight, label } from "@/lib/utils";

type Row = {
  _id: string;
  requestNumber: string;
  customerName: string;
  address: string;
  areaName: string;
  preferredDate: string;
  status: string;
  items: { categoryName: string; estimatedWeight: number; actualWeight?: number | null }[];
};

type Res = { items: Row[]; total: number; page: number; pages: number };

const STATUSES = ["APPROVED", "SCHEDULED", "COLLECTED", "AWAITING_PAYMENT", "PAID", "COMPLETED", "REJECTED", "CANCELLED"];

export default function OperatorRequestsPage() {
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
      setData(await apiFetch<Res>(`/api/operator/requests?${qs}`));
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
      <PageHeader title="My Assigned Requests" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_200px_180px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by request number or customer..." className="pl-10" />
        </div>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="ALL">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {label(s)}
            </option>
          ))}
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="pickup">Pickup date</option>
        </Select>
      </div>

      {loading && !data ? (
        <TableSkeleton rows={6} cols={7} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState icon={<Truck className="h-8 w-8" />} title="No assigned requests" description="Requests assigned to you by admin will show up here." />
      ) : (
        <>
          <div className={loading ? "opacity-60 transition" : "transition"}>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Request</Th>
                  <Th>Customer</Th>
                  <Th>Pickup Address</Th>
                  <Th>Preferred Date</Th>
                  <Th>Categories</Th>
                  <Th>Est. Weight</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => (
                  <tr key={r._id} className="hover:bg-muted/40">
                    <Td className="font-semibold">{r.requestNumber}</Td>
                    <Td>{r.customerName}</Td>
                    <Td className="max-w-56 truncate text-muted-foreground" title={r.address}>
                      {r.address}
                    </Td>
                    <Td>{formatDate(r.preferredDate)}</Td>
                    <Td className="max-w-44 truncate text-muted-foreground">{r.items.map((i) => i.categoryName).join(", ")}</Td>
                    <Td>{formatWeight(r.items.reduce((s, i) => s + (i.estimatedWeight || 0), 0))}</Td>
                    <Td>
                      <StatusBadge status={r.status} />
                    </Td>
                    <Td>
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/operator/requests/${r._id}`}>
                          <Eye /> Manage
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
