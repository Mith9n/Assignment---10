import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  CalendarCheck,
  ClipboardList,
  CreditCard,
  Leaf,
  Recycle,
  ShieldCheck,
  Sparkles,
  Trash2,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { API_URL } from "@/lib/api";
import { formatCurrency } from "@/lib/utils";

type Category = {
  _id: string;
  name: string;
  description: string;
  image: string;
  pricePerKg: number;
  examples?: string[];
};

async function getCategories(): Promise<Category[]> {
  try {
    const res = await fetch(`${API_URL}/api/categories`, { cache: "no-store" });
    if (!res.ok) return [];
    return (await res.json()) as Category[];
  } catch {
    return [];
  }
}

const benefits = [
  {
    icon: CalendarCheck,
    title: "Easy scheduling",
    text: "Pick a date and time slot that suits you. Our team handles the rest.",
  },
  {
    icon: Wallet,
    title: "Fair, transparent pricing",
    text: "You see the price per kilogram before you request. You only pay for what we actually collect.",
  },
  {
    icon: Truck,
    title: "Reliable pickup",
    text: "Trained operators arrive on time and record the weight on the spot.",
  },
  {
    icon: ShieldCheck,
    title: "Secure payments",
    text: "Pay online through our verified payment gateway. Every payment is checked on our server.",
  },
];

const steps = [
  { icon: ClipboardList, title: "Submit a request", text: "Choose waste categories, add estimated weights and pick a time." },
  { icon: BadgeCheck, title: "Admin approves", text: "Our team reviews your request and assigns an operator." },
  { icon: Truck, title: "Operator collects", text: "The operator confirms the schedule and collects your waste." },
  { icon: CreditCard, title: "Pay the fee", text: "We weigh the waste and show the final fee. You pay online." },
  { icon: Recycle, title: "Sorted and recycled", text: "Waste is sorted into recyclable and non-recyclable parts." },
];

export default async function HomePage() {
  const categories = await getCategories();
  const activeCategories = categories.slice(0, 6);

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -right-40 -top-40 h-[420px] w-[420px] rounded-full bg-accent/30 blur-3xl" />
        <div className="mx-auto grid w-full max-w-7xl items-center gap-8 px-4 pb-14 pt-9 sm:gap-10 sm:px-6 sm:pb-16 sm:pt-12 lg:grid-cols-2 lg:gap-14 lg:px-8 lg:pb-24 lg:pt-20">
          <div className="order-2 animate-fade-up lg:order-1">
            <h1 className="font-heading text-[clamp(2rem,9.2vw,2.35rem)] font-semibold leading-[1.14] tracking-[-0.01em] text-foreground sm:text-5xl lg:text-6xl">
              Waste{" "}
              <span className="-mx-0.5 inline-block -rotate-[1.5deg] bg-[#c9ec6a] px-2 py-0.5 lg:mx-0 lg:rotate-0 lg:px-1 lg:py-0">Collection</span>
              <br className="lg:hidden" /> Made{" "}
              <span className="relative inline-block text-primary">
                Simple
                <svg className="absolute -bottom-3.5 left-0 w-full sm:-bottom-5" viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden>
                  <defs>
                    <linearGradient id="hero-underline" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#d4f07a" />
                      <stop offset="45%" stopColor="#8ad64f" />
                      <stop offset="100%" stopColor="#1d6b48" />
                    </linearGradient>
                  </defs>
                  <path d="M4 9c42-6.5 96-8.5 192-3.5" stroke="url(#hero-underline)" strokeWidth="8" fill="none" strokeLinecap="round" />
                </svg>
              </span>
            </h1>
            <p className="mt-6 max-w-lg text-[15px] leading-relaxed text-muted-foreground sm:mt-7 sm:text-lg">
              Request a pickup in minutes, track it from approval to recycling, and pay only for what we collect.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center">
              <Button asChild size="lg" className="w-full sm:w-auto">
                <Link href="/request-pickup">
                  Request Waste Pickup <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="w-full sm:w-auto">
                <Link href="/services">Explore Services</Link>
              </Button>
            </div>
            <div className="mt-8 grid max-w-lg grid-cols-3 divide-x divide-border overflow-hidden rounded-2xl border border-border bg-card/80 sm:mt-10 sm:rounded-3xl">
              {[
                { value: "5+", label: "Waste categories" },
                { value: "100%", label: "Server-verified payment" },
                { value: "24h", label: "Typical review time" },
              ].map((s) => (
                <div key={s.label} className="px-3 py-3 sm:px-4 sm:py-3.5">
                  <p className="font-heading text-xl font-semibold text-primary sm:text-2xl">{s.value}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground sm:text-xs">{s.label}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="relative order-1 mb-5 animate-fade-up sm:mb-0 lg:order-2" style={{ animationDelay: "120ms" }}>
            <div className="overflow-hidden rounded-[1.5rem] border border-border bg-card shadow-xl shadow-primary/10 sm:rounded-[2rem]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/hero.jpg" alt="Binly collection truck with recycling bins" className="h-56 w-full object-cover object-center sm:h-auto sm:object-fill" />
            </div>
            <div className="absolute -bottom-4 left-3 flex items-center gap-2.5 rounded-xl border border-border bg-card px-3 py-2 shadow-lg sm:-bottom-5 sm:left-8 sm:gap-3 sm:rounded-2xl sm:px-4 sm:py-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground sm:h-10 sm:w-10">
                <Leaf className="h-4 w-4 sm:h-5 sm:w-5" />
              </span>
              <div>
                <p className="text-xs font-semibold sm:text-sm">Recycle more</p>
                <p className="text-[11px] text-muted-foreground sm:text-xs">Sort waste, cut landfill</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Dynamic waste categories */}
      <section className="bg-white/60 py-16 sm:py-20">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-heading text-3xl font-semibold sm:text-4xl">Waste Categories We Collect</h2>
            <Button asChild variant="outline" size="sm">
              <Link href="/waste-categories">
                View all categories <ArrowRight />
              </Link>
            </Button>
          </div>
          {activeCategories.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
              Categories will appear here as soon as the admin adds them.
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {activeCategories.map((c) => (
                <Card key={c._id} className="group overflow-hidden transition hover:-translate-y-1 hover:shadow-lg">
                  <div className="aspect-[4/3] overflow-hidden bg-muted">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={c.image}
                      alt={c.name}
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                  </div>
                  <CardContent className="space-y-3 p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-heading text-xl font-semibold">{c.name}</h3>
                      <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-primary">
                        {formatCurrency(c.pricePerKg)} / kg
                      </span>
                    </div>
                    <p className="line-clamp-2 text-sm text-muted-foreground">{c.description}</p>
                    <Link
                      href={`/waste-categories?category=${c._id}`}
                      className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:gap-2 transition-all"
                    >
                      Learn More <ArrowRight className="h-4 w-4" />
                    </Link>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Why choose us */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="mb-10 font-heading text-3xl font-semibold sm:text-4xl">Why Choose Us?</h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {benefits.map((b) => (
              <Card key={b.title} className="h-full transition hover:border-primary/40 hover:shadow-md">
                <CardContent className="space-y-3 p-6">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-secondary text-primary">
                    <b.icon className="h-6 w-6" />
                  </span>
                  <h3 className="font-heading text-lg font-semibold">{b.title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{b.text}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="bg-[#123326] py-16 text-[#e7f3ea] sm:py-20">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="mb-12 font-heading text-3xl font-semibold text-white sm:text-4xl">How It Works</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {steps.map((s, i) => (
              <div key={s.title} className="relative rounded-2xl border border-white/10 bg-white/5 p-6">
                <span className="absolute right-5 top-5 font-heading text-3xl font-semibold text-accent/40">{i + 1}</span>
                <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                  <s.icon className="h-6 w-6" />
                </span>
                <h3 className="font-heading text-lg font-semibold text-white">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#b9cfc0]">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Recycling awareness */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto grid w-full max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div className="space-y-5">
            <h2 className="font-heading text-3xl font-semibold sm:text-4xl">Why Recycling Matters</h2>
            <p className="leading-relaxed text-muted-foreground">
              Every year, millions of tonnes of plastic, paper, glass and metal end up in landfills or waterways. Recycling
              keeps these materials in use, saves energy, and cuts greenhouse gas emissions.
            </p>
            <ul className="space-y-3 text-sm">
              {[
                "Recycling aluminium uses about 95% less energy than making new aluminium.",
                "Recycling one tonne of paper saves around 17 trees.",
                "Glass can be recycled again and again without losing quality.",
                "Composting organic waste turns scraps into healthy soil.",
              ].map((t) => (
                <li key={t} className="flex items-start gap-3 rounded-xl border border-border bg-card px-4 py-3">
                  <Recycle className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              { icon: Trash2, stat: "2.01B", label: "tonnes of waste generated globally each year" },
              { icon: Recycle, stat: "Only 22%", label: "of waste is properly recycled worldwide" },
              { icon: Leaf, stat: "3x", label: "more value kept when waste is sorted at the source" },
              { icon: Users, stat: "Every home", label: "can help by separating recyclables from mixed waste" },
            ].map((s) => (
              <Card key={s.label} className="bg-secondary/60">
                <CardContent className="space-y-2 p-5">
                  <s.icon className="h-6 w-6 text-primary" />
                  <p className="font-heading text-2xl font-semibold text-primary">{s.stat}</p>
                  <p className="text-xs leading-relaxed text-muted-foreground">{s.label}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Extra section: What happens to your waste */}
      <section className="bg-white/60 py-16 sm:py-20">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="mb-10 font-heading text-3xl font-semibold sm:text-4xl">What Happens to Your Waste</h2>
          <div className="grid gap-6 md:grid-cols-3">
            {[
              {
                title: "Collected and weighed",
                text: "Our operator weighs each category at your door and records the actual amount. The final fee uses those real weights.",
              },
              {
                title: "Sorted by hand and machine",
                text: "Waste is split into recyclable and non-recyclable portions. You can see the exact numbers in your request details.",
              },
              {
                title: "Sent to recycling centers",
                text: "Recyclables go to partner centers that turn them back into usable raw materials.",
              },
            ].map((x) => (
              <Card key={x.title}>
                <CardContent className="space-y-3 p-6">
                  <Sparkles className="h-6 w-6 text-primary" />
                  <h3 className="font-heading text-lg font-semibold">{x.title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{x.text}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Extra section: CTA */}
      <section className="pb-20 pt-4">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-[2rem] bg-primary px-6 py-12 text-primary-foreground sm:px-12">
            <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-accent/25 blur-2xl" />
            <div className="pointer-events-none absolute -bottom-20 left-1/3 h-64 w-64 rounded-full bg-accent/15 blur-2xl" />
            <div className="relative flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
              <div className="max-w-xl">
                <h2 className="font-heading text-3xl font-semibold sm:text-4xl">Ready for a cleaner home?</h2>
                <p className="mt-3 text-sm leading-relaxed text-primary-foreground/80 sm:text-base">
                  Create a free account, tell us what you need collected, and we will take it from there.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button asChild size="lg" variant="accent">
                  <Link href="/register">Get Started Free</Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="border-white/30 bg-transparent text-white hover:bg-white/10">
                  <Link href="/login">Login</Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
