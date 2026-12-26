"use client";

import { useEffect, useState } from "react";
import { Camera, Save, User } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input, PageHeader, Skeleton, Spinner } from "@/components/ui/form";
import { apiFetch, MAX_IMAGE_BYTES, MAX_IMAGE_ERROR, uploadImage } from "@/lib/api";
import { formatDate } from "@/lib/utils";

type Profile = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  image?: string;
  createdAt?: string;
};

export function ProfilePanel() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [form, setForm] = useState({ name: "", phone: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    apiFetch<Profile>("/api/me")
      .then((p) => {
        setProfile(p);
        setForm({ name: p.name || "", phone: p.phone || "" });
      })
      .catch((e) => toast.error(e.message))
      .finally(() => setLoading(false));
  }, []);

  const handleImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) {
      toast.error("Only JPG, PNG, WEBP or GIF images are allowed");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error(MAX_IMAGE_ERROR);
      return;
    }
    setUploading(true);
    try {
      const url = await uploadImage(file);
      const updated = await apiFetch<Profile>("/api/me", { method: "PATCH", body: { image: url } });
      setProfile((p) => (p ? { ...p, image: updated.image } : p));
      toast.success("Profile image updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (form.name.trim().length < 2) errs.name = "Full name is required";
    if (form.phone.trim() && !/^[+\d][\d\s-]{6,}$/.test(form.phone.trim())) errs.phone = "Enter a valid phone number";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const updated = await apiFetch<Profile>("/api/me", { method: "PATCH", body: form });
      setProfile((p) => ({ ...(p as Profile), ...updated }));
      toast.success("Profile updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="My Profile" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardContent className="flex flex-col items-center gap-4 p-6 text-center">
            <div className="relative">
              {profile?.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={profile.image} alt={profile.name} className="h-28 w-28 rounded-full border-4 border-secondary object-cover" />
              ) : (
                <span className="flex h-28 w-28 items-center justify-center rounded-full bg-secondary text-primary">
                  <User className="h-12 w-12" />
                </span>
              )}
              <label className="absolute bottom-0 right-0 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground shadow hover:bg-primary/90">
                {uploading ? <Spinner /> : <Camera className="h-4 w-4" />}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={handleImage} />
              </label>
            </div>
            <div>
              <p className="font-heading text-xl font-semibold">{profile?.name}</p>
              <p className="text-sm text-muted-foreground">{profile?.email}</p>
              <span className="mt-2 inline-block rounded-full bg-secondary px-3 py-1 text-xs font-semibold uppercase tracking-wide text-primary">
                {profile?.role}
              </span>
            </div>
            {profile?.createdAt && (
              <p className="text-xs text-muted-foreground">Member since {formatDate(profile.createdAt)}</p>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardContent className="p-6">
            <h2 className="font-heading text-lg font-semibold">Profile Information</h2>
            <form onSubmit={save} className="mt-5 space-y-4" noValidate>
              <Field label="Full Name" error={errors.name} required>
                <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
              </Field>
              <Field label="Email Address" hint="Email address cannot be changed.">
                <Input value={profile?.email || ""} disabled />
              </Field>
              <Field label="Phone Number" error={errors.phone}>
                <Input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+880 1700 000000" />
              </Field>
              <Button type="submit" disabled={saving}>
                {saving ? <Spinner /> : <Save />} {saving ? "Saving..." : "Save Changes"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
