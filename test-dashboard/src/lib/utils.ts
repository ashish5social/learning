import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDuration(ms: number | null | undefined): string {
  if (!ms) return "—";
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  const m = Math.floor(ms / 60000);
  const s = Math.round((ms % 60000) / 1000);
  return `${m}m ${s}s`;
}

export function statusColor(status: string): string {
  switch (status) {
    case "passed":  return "text-success";
    case "failed":  return "text-danger";
    case "error":   return "text-danger";
    case "skipped": return "text-warning";
    case "running": return "text-info";
    default:        return "text-muted";
  }
}

export function statusBg(status: string): string {
  switch (status) {
    case "passed":  return "bg-success/10 text-success border-success/20";
    case "failed":  return "bg-danger/10 text-danger border-danger/20";
    case "error":   return "bg-danger/10 text-danger border-danger/20";
    case "skipped": return "bg-warning/10 text-warning border-warning/20";
    case "running": return "bg-info/10 text-info border-info/20";
    case "queued":  return "bg-surface-3 text-muted border-surface-4";
    default:        return "bg-surface-3 text-muted border-surface-4";
  }
}

export function statusIcon(status: string): string {
  switch (status) {
    case "passed":  return "✅";
    case "failed":  return "❌";
    case "error":   return "💥";
    case "skipped": return "⏭️";
    case "running": return "⚡";
    case "queued":  return "🕐";
    default:        return "❓";
  }
}
