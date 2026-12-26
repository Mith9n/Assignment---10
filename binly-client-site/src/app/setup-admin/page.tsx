"use client";

import { useState } from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input, Spinner } from "@/components/ui/form";
import { Logo } from "@/components/site/logo";

// One-time initial setup page. It only works while no Admin account exists.
export default function SetupAdminPage() {
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [blocked, setBlocked] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (form.name.trim().length < 2) errs.name = "Full name is required";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errs.email = "Enter a valid email";
    if (form.password.length < 8) errs.password = "Password must be at least 8 characters";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setLoading(true);
    try {
      const res = await fetch("/api/setup-admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 403) setBlocked(data.error || "Admin setup is already complete.");
        else toast.error(data.error || "Setup failed");
        return;
      }
      setDone(true);
    } catch {
      toast.error("Setup failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <Logo className="mb-8" />
      <Card className="w-full max-w-md">
        <CardContent className="p-7">
          <div className="mb-4 flex items-center gap-2 text-primary">
            <ShieldCheck className="h-6 w-6" />
            <h1 className="font-heading text-2xl font-semibold text-foreground">Initial Admin Setup</h1>
          </div>
          {done ? (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Admin account created for <span className="font-semibold text-foreground">{form.email}</span>. You can now log in.
              </p>
              <Button asChild className="w-full">
                <Link href="/login">Go to Login</Link>
              </Button>
            </div>
          ) : blocked ? (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">{blocked}</p>
              <Button asChild className="w-full">
                <Link href="/login">Go to Login</Link>
              </Button>
            </div>
          ) : (
            <>
              <p className="mb-5 text-sm text-muted-foreground">
                This secure page creates the first Admin account. It stops working as soon as an Admin exists.
              </p>
              <form onSubmit={submit} className="space-y-4" noValidate>
                <Field label="Full Name" error={errors.name} required>
                  <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
                </Field>
                <Field label="Email" error={errors.email} required>
                  <Input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
                </Field>
                <Field label="Phone" error={errors.phone}>
                  <Input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
                </Field>
                <Field label="Password" error={errors.password} hint="At least 8 characters" required>
                  <Input type="password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} />
                </Field>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? <Spinner /> : <ShieldCheck />} Create Admin Account
                </Button>
              </form>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
