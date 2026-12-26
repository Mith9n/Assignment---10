import Link from "next/link";
import { ArrowRight, Recycle, Truck, Building2, Home, ClipboardCheck, Leaf } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { API_URL } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";

export const metadata = { title: "Our Services — Binly" };

type Category = { _id: string; name: string; description: string; image: string; pricePerKg: number };

async function getCategories(): Promise<Category[]> {
  try {
    const res = await fetch(`${API_URL}/api/categories`, { cache: "no-store" });
    if (!res.ok) return [];
    return (await res.json()) as Category[];
  } catch {
    return [];
  }
}

const baseServices = [
  { icon: Home, title: "Household waste pickup", text: "Regular or one-time pickup for everyday household waste, scheduled at your convenience." },
  { icon: Building2, title: "Business and office collection", text: "Reliable collection for offices, shops and small businesses with transparent per-kg pricing." },
  { icon: Truck, title: "Scheduled door-to-door pickup", text: "Choose a preferred date and time slot. An operator confirms your schedule before arrival." },
  { icon: ClipboardCheck, title: "Accurate weighing at pickup", text: "We weigh each category at your door and calculate the final fee from real weights." },
  { icon: Recycle, title: "Sorting and recycling", text: "Collected waste is sorted into recyclable and non-recyclable parts and sent to recycling centers." },
  { icon: Leaf, title: "Recycling report", text: "See how much of your waste was recycled after every completed collection." },
];

export default async function ServicesPage() {
  const categories = await getCategories();
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="max-w-3xl">
        <h1 className="font-heading text-4xl font-semibold sm:text-5xl">Our Services</h1>
        <p className="mt-4 leading-relaxed text-muted-foreground">
          Binly offers end-to-end waste management: from door-to-door pickup and accurate weighing to sorting and recycling.
          Every service is built around the waste categories our admin team manages.
        </p>
        <Button asChild className="mt-6">
          <Link href="/request-pickup">
            Request Pickup <ArrowRight />
          </Link>
        </Button>
      </div>

      <section className="mt-14">
        <h2 className="mb-8 font-heading text-3xl font-semibold">What We Offer</h2>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {baseServices.map((s) => (
            <Card key={s.title} className="h-full transition hover:-translate-y-1 hover:shadow-md">
              <CardContent className="space-y-3 p-6">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-secondary text-primary">
                  <s.icon className="h-6 w-6" />
                </span>
                <h3 className="font-heading text-xl font-semibold">{s.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{s.text}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="mt-16">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-heading text-3xl font-semibold">Collection Services by Category</h2>
          <Button asChild variant="outline" size="sm">
            <Link href="/waste-categories">All waste categories</Link>
          </Button>
        </div>
        {categories.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
            Available collection categories will be listed here once the admin adds them.
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((c) => (
              <Card key={c._id} className="group flex h-full flex-col overflow-hidden transition hover:shadow-lg">
                <div className="aspect-[16/10] overflow-hidden bg-muted">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.image} alt={c.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                </div>
                <CardContent className="flex flex-1 flex-col gap-3 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-heading text-xl font-semibold">{c.name}</h3>
                    <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-primary">
                      {formatCurrency(c.pricePerKg)} / kg
                    </span>
                  </div>
                  <p className="flex-1 text-sm leading-relaxed text-muted-foreground">{c.description}</p>
                  <Button asChild size="sm" className="self-start">
                    <Link href={`/waste-categories?category=${c._id}`}>
                      Request Pickup <ArrowRight />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
