import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount?: number | null) {
  const value = Number(amount ?? 0);
  if (!Number.isFinite(value)) return "—";
  return `$${value.toFixed(2)}`;
}

export function formatWeight(kg?: number | null) {
  const value = Number(kg ?? 0);
  if (!Number.isFinite(value)) return "—";
  return `${Number.isInteger(value) ? value : value.toFixed(2)} kg`;
}

export function formatDate(date?: string | Date | null) {
  if (!date) return "—";
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

export function formatDateTime(date?: string | Date | null) {
  if (!date) return "—";
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

export const REQUEST_STATUSES = [
  "REQUESTED",
  "APPROVED",
  "REJECTED",
  "SCHEDULED",
  "COLLECTED",
  "AWAITING_PAYMENT",
  "PAID",
  "COMPLETED",
  "CANCELLED",
] as const;

export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const STATUS_LABELS: Record<string, string> = {
  REQUESTED: "Requested",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  SCHEDULED: "Scheduled",
  COLLECTED: "Collected",
  AWAITING_PAYMENT: "Awaiting Payment",
  PAID: "Paid",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  UNPAID: "Unpaid",
  PENDING: "Pending",
  FAILED: "Failed",
  PROCESSED: "Processed",
};

export const STATUS_STYLES: Record<string, string> = {
  REQUESTED: "bg-amber-50 text-amber-700 border-amber-200",
  APPROVED: "bg-sky-50 text-sky-700 border-sky-200",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-200",
  SCHEDULED: "bg-indigo-50 text-indigo-700 border-indigo-200",
  COLLECTED: "bg-orange-50 text-orange-700 border-orange-200",
  AWAITING_PAYMENT: "bg-yellow-50 text-yellow-800 border-yellow-200",
  PAID: "bg-emerald-50 text-emerald-700 border-emerald-200",
  COMPLETED: "bg-green-100 text-green-800 border-green-300",
  CANCELLED: "bg-slate-100 text-slate-600 border-slate-200",
  UNPAID: "bg-slate-100 text-slate-600 border-slate-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  FAILED: "bg-rose-50 text-rose-700 border-rose-200",
  PROCESSED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  ACTIVE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  INACTIVE: "bg-slate-100 text-slate-600 border-slate-200",
};

export function label(status?: string) {
  if (!status) return "—";
  return STATUS_LABELS[status] || status.replace(/_/g, " ");
}

export const TIME_SLOTS = [
  "08:00 AM - 10:00 AM",
  "10:00 AM - 12:00 PM",
  "12:00 PM - 02:00 PM",
  "02:00 PM - 04:00 PM",
  "04:00 PM - 06:00 PM",
];

export function shortName(name?: string) {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "User";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1]}`;
}

export function dashboardPath(role?: string) {
  if (role === "admin") return "/admin/dashboard";
  if (role === "operator") return "/operator/dashboard";
  return "/dashboard";
}
