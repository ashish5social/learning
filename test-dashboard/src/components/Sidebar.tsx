"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard, Play, History, BookOpen, Settings, Zap,
} from "lucide-react";

const nav = [
  { href: "/",       label: "Dashboard", icon: LayoutDashboard },
  { href: "/run",    label: "Run Tests",  icon: Play            },
  { href: "/runs",   label: "History",    icon: History         },
  { href: "/docs",   label: "Docs",       icon: BookOpen        },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-60 flex flex-col bg-surface-1 border-r border-surface-3 shrink-0">
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-5 py-5 border-b border-surface-3">
        <div className="w-8 h-8 rounded-lg bg-accent flex items-center justify-center">
          <Zap size={16} className="text-white" />
        </div>
        <div>
          <p className="text-sm font-semibold text-white leading-tight">Test Dashboard</p>
          <p className="text-[10px] text-muted">Automation Control</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-4 px-3 space-y-1">
        {nav.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || (href !== "/" && pathname.startsWith(href));
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all",
                active
                  ? "bg-accent/15 text-accent border border-accent/20"
                  : "text-muted hover:text-white hover:bg-surface-2"
              )}
            >
              <Icon size={16} />
              {label}
            </Link>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="px-5 py-4 border-t border-surface-3">
        <p className="text-[11px] text-muted">
          Python + Java Automation
        </p>
        <p className="text-[10px] text-surface-4 mt-0.5">
          Salesforce Lightning
        </p>
      </div>
    </aside>
  );
}
