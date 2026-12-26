import Link from "next/link";
import { Leaf, Target, HeartHandshake, Recycle, ShieldCheck, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const metadata = { title: "About Us — Binly" };

export default function AboutPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="grid items-center gap-10 lg:grid-cols-2">
        <div>
          <h1 className="font-heading text-4xl font-semibold sm:text-5xl">We make waste collection simple and sustainable.</h1>
          <p className="mt-5 leading-relaxed text-muted-foreground">
            Binly is a smart waste collection and recycling platform for homes and businesses. We connect people who want
            to dispose of waste responsibly with a trained collection team. Every request is tracked from the moment you
            submit it until the waste is sorted and recycled.
          </p>
          <p className="mt-4 leading-relaxed text-muted-foreground">
            Our goal is to reduce improper waste disposal by making responsible recycling easier than throwing waste away.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/request-pickup">Request a Pickup</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/services">See Our Services</Link>
            </Button>
          </div>
        </div>
        <div className="overflow-hidden rounded-[2rem] border border-border bg-card shadow-lg">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/hero.jpg" alt="Binly waste collection" className="h-auto w-full" />
        </div>
      </div>

      <section className="mt-20">
        <h2 className="mb-8 font-heading text-3xl font-semibold">What We Stand For</h2>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { icon: Target, title: "Our mission", text: "Make proper waste disposal the easiest choice for every household and business." },
            { icon: Leaf, title: "Our vision", text: "Cleaner cities where most waste is sorted, recycled and kept out of landfills." },
            { icon: HeartHandshake, title: "Our promise", text: "Fair prices, honest weights, and clear tracking at every step." },
            { icon: Recycle, title: "Recycling first", text: "We split every collection into recyclable and non-recyclable amounts and report both." },
            { icon: ShieldCheck, title: "Trust and safety", text: "Verified operators, secure accounts, and server-verified payments." },
            { icon: Truck, title: "Reliable service", text: "Operators confirm every schedule and notify you when pickup is on the way." },
          ].map((x) => (
            <Card key={x.title}>
              <CardContent className="space-y-3 p-6">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-secondary text-primary">
                  <x.icon className="h-5 w-5" />
                </span>
                <h3 className="font-heading text-lg font-semibold">{x.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{x.text}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="mt-20 rounded-[2rem] bg-[#123326] px-6 py-12 text-white sm:px-12">
        <h2 className="font-heading text-3xl font-semibold">How Binly serves three kinds of users</h2>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {[
            { title: "Customers", text: "Request pickups, track progress, pay securely, and view recycling results." },
            { title: "Operators", text: "See assigned pickups, confirm schedules, record real weights and recycling data." },
            { title: "Admins", text: "Manage categories, areas, operators, pricing and every collection request." },
          ].map((r) => (
            <div key={r.title} className="rounded-2xl border border-white/10 bg-white/5 p-6">
              <h3 className="font-heading text-xl font-semibold text-accent">{r.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#b9cfc0]">{r.text}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
