"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardList, Eye, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, Input, PageHeader, Select, StatusBadge } from "@/components/ui/form";
import { Pagination, TableSkeleton, TableWrap, Td, Th } from "@/components/ui/table";
import { apiFetch } from "@/lib/api";
import { formatCurrency, formatDate, formatWeight, REQUEST_STATUSES, label } from "@/lib/utils";

type Row = {
  _id: string;
  requestNumber: string;
  customerName: string;
  customerEmail: string;
  areaName: string;
  status: string;
  paymentStatus: string;
  estimatedFee: number;
  finalFee: number;
  preferredDate: string;
  assignedOperatorName?: string;
  items: { categoryName: string; estimatedWeight: number; actualWeight?: number | null }[];
};

type Res = { items: Row[]; total: number; page: number; pages: number };

const PAYMENT_STATUSES = ["UNPAID", "PENDING", "PAID", "FAILED"];

export default function AdminRequestsPage() {
  const [data, setData] = useState<Res | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [paymentStatus, setPaymentStatus] = useState("ALL");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "8", search, status, paymentStatus, sort });
      setData(await apiFetch<Res>(`/api/admin/requests?${qs}`));
    } catch {
      setData({ items: [], total: 0, page: 1, pages: 1 });
    } finally {
      setLoading(false);
    }
  }, [page, search, status, paymentStatus, sort]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => setPage(1), [search, status, paymentStatus, sort]);

  return (
    <div className="space-y-6">
      <PageHeader title="Manage Collection Requests" />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_170px_170px_170px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search request number, customer name or email..." className="pl-10" />
        </div>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter request status">
          <option value="ALL">All statuses</option>
          {REQUEST_STATUSES.map((s) => (
            <option key={s} value={s}>
              {label(s)}
            </option>
          ))}
        </Select>
        <Select value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)} aria-label="Filter payment status">
          <option value="ALL">All payments</option>
          {PAYMENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {label(s)}
            </option>
          ))}
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="pickup">Pickup date</option>
          <option value="fee">Highest fee</option>
        </Select>
      </div>

      {loading && !data ? (
        <TableSkeleton rows={6} cols={8} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState icon={<ClipboardList className="h-8 w-8" />} title="No requests found" description="Try a different search or filter." />
      ) : (
        <>
          <div className={loading ? "opacity-60 transition" : "transition"}>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Request</Th>
                  <Th>Customer</Th>
                  <Th>Area</Th>
                  <Th>Operator</Th>
                  <Th>Preferred Date</Th>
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
                      <p className="text-xs text-muted-foreground">
                        {r.items.map((i) => i.categoryName).join(", ")} · {formatWeight(r.items.reduce((s, i) => s + (i.actualWeight ?? i.estimatedWeight ?? 0), 0))}
                      </p>
                    </Td>
                    <Td>
                      <p>{r.customerName}</p>
                      <p className="text-xs text-muted-foreground">{r.customerEmail}</p>
                    </Td>
                    <Td className="max-w-40 truncate text-muted-foreground">{r.areaName}</Td>
                    <Td>{r.assignedOperatorName || <span className="text-muted-foreground">Unassigned</span>}</Td>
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
                        <Link href={`/admin/requests/${r._id}`}>
                          <Eye /> View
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
