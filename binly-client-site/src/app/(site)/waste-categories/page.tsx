"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Recycle, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, Input, Modal, Skeleton } from "@/components/ui/form";
import { apiFetch } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";

type Category = {
  _id: string;
  name: string;
  description: string;
  image: string;
  pricePerKg: number;
  examples?: string[];
  active: boolean;
};

function CategoriesContent() {
  const searchParams = useSearchParams();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Category | null>(null);

  useEffect(() => {
    let alive = true;
    apiFetch<Category[]>("/api/categories", { auth: false })
      .then((data) => {
        if (!alive) return;
        setCategories(data);
        const id = searchParams.get("category");
        if (id) setSelected(data.find((c) => c._id === id) || null);
      })
      .catch((e) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [searchParams]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (c) => c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q)
    );
  }, [categories, query]);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <h1 className="font-heading text-4xl font-semibold sm:text-5xl">Waste Categories</h1>
          <p className="mt-4 leading-relaxed text-muted-foreground">
            Browse the waste categories we collect. Choose a category to see accepted items, the price per kilogram, and to
            request a pickup.
          </p>
        </div>
        <div className="relative w-full md:max-w-xs">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search categories..."
            className="pl-10"
            aria-label="Search waste categories"
          />
        </div>
      </div>

      <div className="mt-10">
        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="rounded-2xl border border-border bg-card p-4">
                <Skeleton className="aspect-[4/3] w-full" />
                <Skeleton className="mt-4 h-5 w-1/2" />
                <Skeleton className="mt-2 h-4 w-full" />
                <Skeleton className="mt-2 h-4 w-2/3" />
              </div>
            ))}
          </div>
        ) : error ? (
          <EmptyState icon={<Recycle className="h-8 w-8" />} title="Could not load categories" description={error} />
        ) : filtered.length === 0 ? (
          <EmptyState icon={<Recycle className="h-8 w-8" />} title="No categories found" description="Try a different search, or check back later." />
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((c) => (
              <Card key={c._id} className="group flex h-full flex-col overflow-hidden transition hover:-translate-y-1 hover:shadow-lg">
                <div className="aspect-[4/3] overflow-hidden bg-muted">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.image} alt={c.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                </div>
                <CardContent className="flex flex-1 flex-col gap-3 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-heading text-xl font-semibold">{c.name}</h2>
                    <span className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-primary">
                      {formatCurrency(c.pricePerKg)} / kg
                    </span>
                  </div>
                  <p className="line-clamp-3 flex-1 text-sm leading-relaxed text-muted-foreground">{c.description}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => setSelected(c)}>
                      Details
                    </Button>
                    <Button asChild size="sm">
                      <Link href={`/request-pickup?category=${c._id}`}>
                        Request Pickup <ArrowRight />
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Modal open={!!selected} onClose={() => setSelected(null)} title={selected?.name || ""} wide>
        {selected && (
          <div className="grid gap-6 sm:grid-cols-2">
            <div className="overflow-hidden rounded-2xl border border-border bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={selected.image} alt={selected.name} className="h-full w-full object-cover" />
            </div>
            <div className="space-y-4">
              <div>
                <p className="text-sm text-muted-foreground">Collection price</p>
                <p className="font-heading text-2xl font-semibold text-primary">{formatCurrency(selected.pricePerKg)} per kg</p>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">{selected.description}</p>
              {selected.examples && selected.examples.length > 0 && (
                <div>
                  <p className="mb-2 text-sm font-semibold">Accepted waste examples</p>
                  <div className="flex flex-wrap gap-2">
                    {selected.examples.map((ex) => (
                      <span key={ex} className="rounded-full border border-border bg-secondary/60 px-3 py-1 text-xs font-medium">
                        {ex}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <Button asChild className="w-full">
                <Link href={`/request-pickup?category=${selected._id}`}>Request Pickup for {selected.name}</Link>
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function WasteCategoriesPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-14"><Skeleton className="h-96 w-full" /></div>}>
      <CategoriesContent />
    </Suspense>
  );
}
