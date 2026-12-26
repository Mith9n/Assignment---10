"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  Bell,
  Bot,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  Leaf,
  LogOut,
  MapPinned,
  Menu,
  Package,
  Recycle,
  Settings,
  ShieldCheck,
  Truck,
  User,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/site/logo";
import { Spinner } from "@/components/ui/form";
import { useSession, signOut, type AppUser } from "@/lib/auth-client";
import { apiFetch } from "@/lib/api";
import { cn, dashboardPath, formatDateTime, shortName } from "@/lib/utils";

type Role = "customer" | "operator" | "admin";
type NavItem = { href: string; label: string; icon: React.ElementType };

const NAV: Record<Role, NavItem[]> = {
  customer: [
    { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
    { href: "/dashboard/request-pickup", label: "Request Pickup", icon: Package },
    { href: "/dashboard/requests", label: "My Requests", icon: ClipboardList },
    { href: "/dashboard/payments", label: "Payments", icon: CreditCard },
    { href: "/dashboard/assistant", label: "AI Assistant", icon: Bot },
    { href: "/dashboard/profile", label: "Profile", icon: User },
  ],
  operator: [
    { href: "/operator/dashboard", label: "Overview", icon: LayoutDashboard },
    { href: "/operator/requests", label: "Assigned Requests", icon: Truck },
    { href: "/operator/recycling", label: "Recycling", icon: Recycle },
    { href: "/operator/profile", label: "Profile", icon: User },
  ],
  admin: [
    { href: "/admin/dashboard", label: "Overview", icon: LayoutDashboard },
    { href: "/admin/categories", label: "Categories", icon: Package },
    { href: "/admin/operators", label: "Operators", icon: Users },
    { href: "/admin/areas", label: "Service Areas", icon: MapPinned },
    { href: "/admin/requests", label: "Requests", icon: ClipboardList },
    { href: "/admin/profile", label: "Profile", icon: ShieldCheck },
  ],
};

const PROFILE: Record<Role, string> = {
  customer: "/dashboard/profile",
  operator: "/operator/profile",
  admin: "/admin/profile",
};

function initials(name?: string) {
  return (name || "U")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

type NotificationItem = { _id: string; title: string; message: string; link?: string; read: boolean; createdAt: string };

type SessionUser = AppUser & { active?: boolean };

export function DashboardShell({ role, children }: { role: Role; children: React.ReactNode }) {
  const { data: session, isPending } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const atomUser = session?.user as SessionUser | undefined;
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // undefined = session check is still running, null = signed out.
  const [verifiedUser, setVerifiedUser] = useState<SessionUser | null | undefined>(undefined);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);

  // The client session cache can be stale right after login or an account switch, so confirm
  // the session with the server before routing or showing access denied.
  useEffect(() => {
    if (isPending) return;
    let alive = true;
    fetch("/api/auth/get-session", { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!alive) return;
        const u = data?.user;
        setVerifiedUser(
          u
            ? {
                id: u.id,
                name: u.name,
                email: u.email,
                role: u.role,
                image: u.image || "",
                phone: u.phone || "",
                active: u.active !== false,
              }
            : null
        );
      })
      .catch(() => {
        if (!alive) return;
        setVerifiedUser(atomUser ?? null);
      });
    return () => {
      alive = false;
    };
  }, [isPending, atomUser]);

  useEffect(() => {
    if (verifiedUser === undefined) return;
    if (verifiedUser === null) {
      router.replace(`/login?next=${encodeURIComponent(pathname || "/")}`);
      return;
    }
    if (verifiedUser.active === false) {
      signOut().then(() => router.replace("/access-denied"));
      return;
    }
    if (verifiedUser.role !== role) {
      router.replace("/access-denied");
    }
  }, [verifiedUser, role, router, pathname]);

  const user = verifiedUser || undefined;
  const allowed = !!user && user.active !== false && user.role === role;

  const loadNotifications = useCallback(async () => {
    try {
      const data = await apiFetch<{ items: NotificationItem[]; unread: number }>("/api/notifications");
      setNotifications(data.items || []);
      setUnread(data.unread || 0);
    } catch {
      /* silent */
    }
  }, []);

  useEffect(() => {
    if (!allowed) return;
    const first = setTimeout(loadNotifications, 0);
    const t = setInterval(loadNotifications, 30000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [allowed, loadNotifications]);

  const handleLogout = async () => {
    await signOut();
    toast.success("You are logged out");
    router.push("/");
    router.refresh();
  };

  const openNotification = async (n: NotificationItem) => {
    if (!n.read) {
      try {
        await apiFetch(`/api/notifications/${n._id}/read`, { method: "PATCH" });
        loadNotifications();
      } catch {
        /* ignore */
      }
    }
    setNotifOpen(false);
    if (n.link && n.link.startsWith("/")) router.push(n.link);
  };

  const markAll = async () => {
    try {
      await apiFetch("/api/notifications/read-all", { method: "PATCH" });
      loadNotifications();
    } catch {
      /* ignore */
    }
  };

  if (isPending || !allowed || !user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background text-muted-foreground">
        <Spinner className="h-7 w-7 text-primary" />
        <p className="text-sm">Loading your dashboard...</p>
      </div>
    );
  }

  const nav = NAV[role];

  return (
    <div className="min-h-screen bg-background">
      {/* Sidebar (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-card lg:flex">
        <div className="flex h-16 items-center border-b border-border px-5">
          <Logo />
        </div>
        <div className="px-4 py-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-semibold uppercase tracking-wide text-primary">
            {role === "admin" ? <ShieldCheck className="h-3.5 w-3.5" /> : role === "operator" ? <Truck className="h-3.5 w-3.5" /> : <Leaf className="h-3.5 w-3.5" />}
            {role} panel
          </span>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
          {nav.map((item) => {
            const active = item.href.split("/").length === 2 ? pathname === item.href : pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors",
                  active ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground/75 hover:bg-secondary hover:text-foreground"
                )}
              >
                <item.icon className="h-4 w-4" /> {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-border p-3">
          <Link href="/" className="flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm text-muted-foreground hover:bg-secondary">
            <Settings className="h-4 w-4" /> Back to website
          </Link>
        </div>
      </aside>

      {/* Mobile sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setSidebarOpen(false)} />
          <aside className="relative z-10 flex h-full w-72 flex-col bg-card shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-border px-5">
              <Logo />
              <button onClick={() => setSidebarOpen(false)} className="rounded-lg p-2 hover:bg-secondary cursor-pointer" aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {nav.map((item) => {
                const active = item.href.split("/").length === 2 ? pathname === item.href : pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className={cn(
                      "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium",
                      active ? "bg-primary text-primary-foreground" : "text-foreground/80 hover:bg-secondary"
                    )}
                  >
                    <item.icon className="h-4 w-4" /> {item.label}
                  </Link>
                );
              })}
              <Link href="/" onClick={() => setSidebarOpen(false)} className="mt-2 flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm text-muted-foreground hover:bg-secondary">
                <Settings className="h-4 w-4" /> Back to website
              </Link>
            </nav>
          </aside>
        </div>
      )}

      {/* Main */}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border bg-background/90 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button className="rounded-xl p-2 hover:bg-secondary lg:hidden cursor-pointer" onClick={() => setSidebarOpen(true)} aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </button>
            <span className="hidden text-sm text-muted-foreground sm:block">
              Signed in as <span className="font-semibold text-foreground">{shortName(user.name)}</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <button
                onClick={() => setNotifOpen((v) => !v)}
                className="relative flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card hover:bg-secondary cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unread > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white">
                    {unread > 9 ? "9+" : unread}
                  </span>
                )}
              </button>
              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 z-20 mt-2 w-[min(360px,calc(100vw-2rem))] rounded-2xl border border-border bg-card shadow-xl">
                    <div className="flex items-center justify-between border-b border-border px-4 py-3">
                      <p className="font-heading text-base font-semibold">Notifications</p>
                      {unread > 0 && (
                        <button onClick={markAll} className="text-xs font-semibold text-primary hover:underline cursor-pointer">
                          Mark all as read
                        </button>
                      )}
                    </div>
                    <div className="max-h-96 overflow-y-auto p-1.5">
                      {notifications.length === 0 ? (
                        <p className="px-3 py-8 text-center text-sm text-muted-foreground">No notifications yet.</p>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n._id}
                            onClick={() => openNotification(n)}
                            className={cn(
                              "flex w-full cursor-pointer flex-col gap-0.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-secondary",
                              !n.read && "bg-secondary/50"
                            )}
                          >
                            <span className="flex items-center gap-2 text-sm font-semibold">
                              {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" />}
                              {n.title}
                            </span>
                            <span className="text-xs leading-relaxed text-muted-foreground">{n.message}</span>
                            <span className="text-[11px] text-muted-foreground/80">{formatDateTime(n.createdAt)}</span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button className="flex items-center gap-2 rounded-full border border-border bg-card p-1 text-sm font-medium hover:bg-secondary cursor-pointer" aria-label="Profile menu">
                  {user.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={user.image} alt={user.name} className="h-8 w-8 rounded-full object-cover" />
                  ) : (
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                      {initials(user.name)}
                    </span>
                  )}
                  <span className="sr-only">{shortName(user.name)}</span>
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content align="end" sideOffset={8} className="z-50 min-w-52 rounded-2xl border border-border bg-card p-1.5 shadow-xl">
                  <div className="px-3 py-2">
                    <p className="truncate text-sm font-semibold">{shortName(user.name)}</p>
                    <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                  </div>
                  <DropdownMenu.Separator className="my-1 h-px bg-border" />
                  <DropdownMenu.Item asChild>
                    <Link href={PROFILE[role]} className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-sm outline-none hover:bg-secondary">
                      <User className="h-4 w-4" /> Profile
                    </Link>
                  </DropdownMenu.Item>
                  <DropdownMenu.Item asChild>
                    <Link href={dashboardPath(user.role)} className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-sm outline-none hover:bg-secondary">
                      <LayoutDashboard className="h-4 w-4" /> Dashboard
                    </Link>
                  </DropdownMenu.Item>
                  <DropdownMenu.Item onSelect={handleLogout} className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-sm text-destructive outline-none hover:bg-rose-50">
                    <LogOut className="h-4 w-4" /> Logout
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
