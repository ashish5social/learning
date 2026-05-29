import { prisma } from "@/lib/db";
import Link from "next/link";
import { formatDuration, statusBg, statusIcon } from "@/lib/utils";
import { format } from "date-fns";
import { History } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function RunsPage() {
  const runs = await prisma.testRun.findMany({
    orderBy: { startedAt: "desc" },
    take: 200,
  });

  return (
    <div className="max-w-5xl mx-auto space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Run History</h1>
          <p className="text-sm text-muted mt-0.5">{runs.length} total runs</p>
        </div>
        <Link href="/run" className="text-xs px-3 py-2 bg-accent hover:bg-accent-hover rounded-lg text-white font-medium transition-colors">
          + New Run
        </Link>
      </div>

      {runs.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center bg-surface-1 rounded-xl border border-surface-3">
          <History size={40} className="text-surface-4 mb-4" />
          <p className="text-muted">No runs yet</p>
          <Link href="/run" className="mt-3 text-sm text-accent hover:underline">Start your first run →</Link>
        </div>
      ) : (
        <div className="bg-surface-1 rounded-xl border border-surface-3 overflow-hidden">
          {/* Table header */}
          <div className="grid grid-cols-[1.5fr_1fr_1fr_1fr_80px_100px] gap-4 px-5 py-3 border-b border-surface-3 text-xs font-semibold text-muted uppercase tracking-wider">
            <span>Run</span>
            <span>Type</span>
            <span>Results</span>
            <span>Duration</span>
            <span>Started</span>
            <span>Status</span>
          </div>

          <div className="divide-y divide-surface-3">
            {runs.map((run) => (
              <Link
                key={run.id}
                href={`/runs/${run.id}`}
                className="grid grid-cols-[1.5fr_1fr_1fr_1fr_80px_100px] gap-4 items-center px-5 py-3.5 hover:bg-surface-2 transition-colors group"
              >
                {/* Run ID + filter */}
                <div>
                  <span className="text-xs font-mono text-muted">{run.id.slice(0, 8)}…</span>
                  {run.testFilter && (
                    <p className="text-xs font-mono text-surface-4 truncate">{run.testFilter}</p>
                  )}
                </div>

                {/* Framework + type */}
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium text-white capitalize">{run.framework}</span>
                  <span className="text-xs text-muted capitalize">{run.runType}</span>
                </div>

                {/* Results */}
                <div className="flex items-center gap-2 text-xs">
                  {run.totalTests != null ? (
                    <>
                      <span className="text-success font-medium">{run.passed}✓</span>
                      {(run.failed ?? 0) > 0 && <span className="text-danger font-medium">{run.failed}✗</span>}
                      {(run.skipped ?? 0) > 0 && <span className="text-warning font-medium">{run.skipped}⏭</span>}
                      <span className="text-muted">/ {run.totalTests}</span>
                    </>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </div>

                {/* Duration */}
                <span className="text-xs text-muted">{formatDuration(run.durationMs)}</span>

                {/* Date */}
                <span className="text-xs text-muted">{format(new Date(run.startedAt), "MM/dd HH:mm")}</span>

                {/* Status */}
                <span className={`text-xs px-2.5 py-1 rounded-full border font-medium inline-block text-center ${statusBg(run.status)}`}>
                  {statusIcon(run.status)} {run.status}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
