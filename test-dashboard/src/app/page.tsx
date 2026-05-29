import { prisma } from "@/lib/db";
import Link from "next/link";
import { formatDuration, statusBg, statusIcon } from "@/lib/utils";
import { format } from "date-fns";
import { Play, CheckCircle2, XCircle, Clock, TrendingUp } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const runs = await prisma.testRun.findMany({
    orderBy: { startedAt: "desc" },
    take: 50,
  });

  const recent = runs.slice(0, 8);
  const total  = runs.length;
  const passed = runs.filter((r) => r.status === "passed").length;
  const failed = runs.filter((r) => r.status === "failed").length;
  const running = runs.filter((r) => r.status === "running").length;
  const passRate = total > 0 ? Math.round((passed / total) * 100) : 0;

  const stats = [
    { label: "Total Runs",  value: total,    icon: TrendingUp,    color: "text-info"    },
    { label: "Passed",      value: passed,   icon: CheckCircle2,  color: "text-success" },
    { label: "Failed",      value: failed,   icon: XCircle,       color: "text-danger"  },
    { label: "Pass Rate",   value: `${passRate}%`, icon: TrendingUp, color: "text-accent" },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Dashboard</h1>
          <p className="text-sm text-muted mt-0.5">Salesforce test automation overview</p>
        </div>
        <Link
          href="/run"
          className="flex items-center gap-2 px-4 py-2 bg-accent hover:bg-accent-hover rounded-lg text-sm font-medium text-white transition-colors"
        >
          <Play size={14} />
          Run Tests
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="bg-surface-1 rounded-xl border border-surface-3 p-5">
            <div className="flex items-center gap-2 mb-3">
              <Icon size={16} className={color} />
              <span className="text-xs text-muted font-medium">{label}</span>
            </div>
            <p className={`text-3xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Running now */}
      {running > 0 && (
        <div className="running-gradient rounded-xl p-4 flex items-center gap-3">
          <div className="w-2 h-2 rounded-full bg-white animate-pulse" />
          <p className="text-sm font-medium text-white">
            {running} run{running > 1 ? "s" : ""} currently in progress
          </p>
          <Link href="/runs" className="ml-auto text-xs text-white/70 hover:text-white underline">
            View →
          </Link>
        </div>
      )}

      {/* Recent runs */}
      <div className="bg-surface-1 rounded-xl border border-surface-3">
        <div className="flex items-center justify-between px-5 py-4 border-b border-surface-3">
          <h2 className="text-sm font-semibold text-white">Recent Runs</h2>
          <Link href="/runs" className="text-xs text-accent hover:text-accent-hover">
            View all →
          </Link>
        </div>

        {recent.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <Clock size={32} className="text-surface-4 mb-3" />
            <p className="text-sm text-muted">No test runs yet</p>
            <Link href="/run" className="mt-3 text-xs text-accent hover:underline">
              Start your first run →
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-surface-3">
            {recent.map((run) => (
              <Link
                key={run.id}
                href={`/runs/${run.id}`}
                className="flex items-center gap-4 px-5 py-3.5 hover:bg-surface-2 transition-colors group"
              >
                <span className="text-lg">{statusIcon(run.status)}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-white capitalize">
                      {run.framework} · {run.runType}
                    </span>
                    {run.testFilter && (
                      <span className="text-xs text-muted font-mono truncate max-w-[200px]">
                        {run.testFilter}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted mt-0.5">
                    {format(new Date(run.startedAt), "MMM d, HH:mm:ss")}
                    {run.totalTests != null && (
                      <> · {run.totalTests} tests</>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {run.passed != null && (
                    <div className="text-right">
                      <p className="text-xs text-success font-medium">{run.passed} ✓</p>
                      {(run.failed ?? 0) > 0 && (
                        <p className="text-xs text-danger font-medium">{run.failed} ✗</p>
                      )}
                    </div>
                  )}
                  <span className="text-xs text-muted">{formatDuration(run.durationMs)}</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${statusBg(run.status)}`}>
                    {run.status}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Quick links */}
      <div className="grid grid-cols-2 gap-4">
        {[
          { href: "/run?framework=python&runType=api", label: "▶ Python API Tests", sub: "Fast API validation" },
          { href: "/run?framework=python&runType=ui",  label: "▶ Python UI Tests",  sub: "Playwright browser tests" },
          { href: "/run?framework=java&runType=api",   label: "▶ Java API Tests",   sub: "RestAssured tests" },
          { href: "/run?framework=java&runType=ui",    label: "▶ Java UI Tests",    sub: "Selenium tests" },
        ].map(({ href, label, sub }) => (
          <Link
            key={href}
            href={href}
            className="bg-surface-1 hover:bg-surface-2 border border-surface-3 hover:border-accent/40 rounded-xl p-4 transition-all group"
          >
            <p className="text-sm font-medium text-white group-hover:text-accent">{label}</p>
            <p className="text-xs text-muted mt-1">{sub}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
