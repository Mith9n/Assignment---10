"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CreditCard, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, Modal, PageHeader, StatusBadge } from "@/components/ui/form";
import { Pagination, TableSkeleton, TableWrap, Td, Th } from "@/components/ui/table";
import { apiFetch } from "@/lib/api";
import { formatCurrency, formatDateTime } from "@/lib/utils";

type Payment = {
  _id: string;
  requestId: string;
  requestNumber: string;
  amount: number;
  currency: string;
  method: string;
  transactionId: string;
  status: string;
  paidAt?: string;
  createdAt: string;
  gatewayResponse?: Record<string, unknown>;
};

type Res = { items: Payment[]; total: number; page: number; pages: number };

export default function PaymentsPage() {
  const [data, setData] = useState<Res | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Payment | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await apiFetch<Res>(`/api/payments/my?page=${page}&limit=8`));
    } catch {
      setData({ items: [], total: 0, page: 1, pages: 1 });
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader title="Payment History" />
      {loading && !data ? (
        <TableSkeleton rows={6} cols={6} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          icon={<CreditCard className="h-8 w-8" />}
          title="No payments yet"
          description="Payment records will appear here after you pay a collection fee."
        />
      ) : (
        <>
          <div className={loading ? "opacity-60 transition" : "transition"}>
            <TableWrap>
              <thead>
                <tr>
                  <Th>Request Number</Th>
                  <Th>Transaction ID</Th>
                  <Th>Amount</Th>
                  <Th>Method</Th>
                  <Th>Date</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {data.items.map((p) => (
                  <tr key={p._id} className="hover:bg-muted/40">
                    <Td className="font-semibold">{p.requestNumber}</Td>
                    <Td className="max-w-44 truncate font-mono text-xs text-muted-foreground">{p.transactionId || "—"}</Td>
                    <Td>{formatCurrency(p.amount)}</Td>
                    <Td className="capitalize">{p.method}</Td>
                    <Td>{formatDateTime(p.paidAt || p.createdAt)}</Td>
                    <Td>
                      <StatusBadge status={p.status} />
                    </Td>
                    <Td>
                      <Button size="sm" variant="outline" onClick={() => setSelected(p)}>
                        <Eye /> View Details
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

      <Modal open={!!selected} onClose={() => setSelected(null)} title="Transaction Details">
        {selected && (
          <div className="space-y-3 text-sm">
            {[
              ["Request number", selected.requestNumber],
              ["Transaction ID", selected.transactionId || "—"],
              ["Amount", formatCurrency(selected.amount)],
              ["Currency", (selected.currency || "usd").toUpperCase()],
              ["Method", selected.method],
              ["Status", selected.status],
              ["Date", formatDateTime(selected.paidAt || selected.createdAt)],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-4 border-b border-border/70 pb-2">
                <span className="text-muted-foreground">{k}</span>
                <span className="text-right font-medium break-all">{v}</span>
              </div>
            ))}
            <Button asChild variant="outline" className="mt-2 w-full">
              <Link href={`/dashboard/requests/${selected.requestId}`}>View Collection Request</Link>
            </Button>
          </div>
        )}
      </Modal>
    </div>
  );
}
