"use client";
import { useEffect, useState, useRef } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { formatDuration, statusBg, statusIcon } from "@/lib/utils";
import { format } from "date-fns";
import {
  Terminal, FileText, ImageIcon, ArrowLeft,
  CheckCircle2, XCircle, Clock, ChevronDown, ChevronRight
} from "lucide-react";
import Convert from "ansi-to-html";
import ReactMarkdown from "react-markdown";

const ansi = new Convert({ escapeXML: true, fg: "#e2e8f0", bg: "#0a0a12" });

interface TestResult {
  id: string; name: string; nodeid: string | null;
  status: string; durationMs: number | null; errorMsg: string | null;
}

interface RunDetail {
  id: string; framework: string; runType: string; testFilter: string | null;
  status: string; startedAt: string; completedAt: string | null;
  durationMs: number | null; totalTests: number | null;
  passed: number | null; failed: number | null; skipped: number | null;
  results: TestResult[]; hasLog: boolean; hasReport: boolean;
  screenshots: string[];
}

type Tab = "results" | "logs" | "screenshots";

export default function RunDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [run, setRun]   = useState<RunDetail | null>(null);
  const [tab, setTab]   = useState<Tab>("results");
  const [logs, setLogs] = useState<string>("");
  const [streaming, setStreaming] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch(`/api/runs/${id}`).then((r) => r.json()).then(setRun);
  }, [id]);

  // Poll if still running
  useEffect(() => {
    if (!run || run.status !== "running") return;
    const t = setInterval(() => {
      fetch(`/api/runs/${id}`).then((r) => r.json()).then(setRun);
    }, 3000);
    return () => clearInterval(t);
  }, [run, id]);

  // Stream logs when Logs tab selected
  useEffect(() => {
    if (tab !== "logs" || !run) return;
    setLogs("");
    setStreaming(true);
    const es = new EventSource(`/api/stream/${id}`);
    es.onmessage = (e) => {
      if (e.data === "__DONE__") { es.close(); setStreaming(false); return; }
      const text = e.data.replace(/\\n/g, "\n");
      setLogs((prev) => prev + text);
    };
    es.onerror = () => { es.close(); setStreaming(false); };
    return () => es.close();
  }, [tab, id, run]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [logs]);

  if (!run) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-muted">Loading…</p>
        </div>
      </div>
    );
  }

  const logHtml = logs.split("\n").map((l) => {
    try { return ansi.toHtml(l); } catch { return l; }
  }).join("<br/>");

  const toggleExpand = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const tabs: { id: Tab; label: string; icon: React.ElementType }[] = [
    { id: "results",     label: "Results",     icon: CheckCircle2 },
    { id: "logs",        label: "Logs",        icon: Terminal      },
    { id: "screenshots", label: "Screenshots", icon: ImageIcon     },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-5 animate-fade-in">
      {/* Back + header */}
      <div className="flex items-start gap-4">
        <Link href="/runs" className="mt-1 text-muted hover:text-white transition-colors">
          <ArrowLeft size={18} />
        </Link>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold text-white capitalize">
              {run.framework} · {run.runType} Run
            </h1>
            <span className={`text-xs px-2.5 py-1 rounded-full border font-medium ${statusBg(run.status)}`}>
              {statusIcon(run.status)} {run.status}
            </span>
            {run.status === "running" && (
              <span className="flex items-center gap-1.5 text-xs text-info">
                <span className="w-1.5 h-1.5 rounded-full bg-info animate-pulse" />
                live
              </span>
            )}
          </div>
          <p className="text-xs text-muted mt-1 font-mono">{run.id}</p>
          {run.testFilter && (
            <p className="text-xs text-muted mt-0.5">Filter: <span className="text-white font-mono">{run.testFilter}</span></p>
          )}
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Total",   value: run.totalTests ?? "—", color: "text-white" },
          { label: "Passed",  value: run.passed  ?? "—", color: "text-success" },
          { label: "Failed",  value: run.failed  ?? "—", color: "text-danger" },
          { label: "Duration", value: formatDuration(run.durationMs), color: "text-info" },
        ].map(({ label, value, color }) => (
          <div key={label} className="bg-surface-1 rounded-xl border border-surface-3 p-4">
            <p className="text-xs text-muted mb-1">{label}</p>
            <p className={`text-2xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="bg-surface-1 rounded-xl border border-surface-3 overflow-hidden">
        <div className="flex border-b border-surface-3">
          {tabs.map(({ id: tid, label, icon: Icon }) => (
            <button
              key={tid}
              onClick={() => setTab(tid)}
              className={`flex items-center gap-2 px-5 py-3.5 text-sm font-medium border-b-2 transition-colors ${
                tab === tid
                  ? "border-accent text-accent"
                  : "border-transparent text-muted hover:text-white"
              }`}
            >
              <Icon size={14} />
              {label}
              {tid === "screenshots" && run.screenshots.length > 0 && (
                <span className="text-xs bg-surface-3 px-1.5 py-0.5 rounded-full">
                  {run.screenshots.length}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Results tab */}
        {tab === "results" && (
          <div className="divide-y divide-surface-3">
            {run.results.length === 0 ? (
              <div className="py-12 text-center text-muted text-sm">
                {run.status === "running" ? "Tests are running…" : "No parsed results yet — check Logs tab"}
              </div>
            ) : (
              run.results.map((r) => (
                <div key={r.id}>
                  <button
                    onClick={() => r.errorMsg && toggleExpand(r.id)}
                    className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-surface-2 transition-colors text-left"
                  >
                    <span className="text-base">{statusIcon(r.status)}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-white truncate">{r.name}</p>
                      {r.nodeid && r.nodeid !== r.name && (
                        <p className="text-xs font-mono text-muted truncate">{r.nodeid}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs text-muted">{formatDuration(r.durationMs)}</span>
                      <span className={`text-xs px-2 py-0.5 rounded-full border ${statusBg(r.status)}`}>
                        {r.status}
                      </span>
                      {r.errorMsg && (
                        expanded.has(r.id)
                          ? <ChevronDown size={14} className="text-muted" />
                          : <ChevronRight size={14} className="text-muted" />
                      )}
                    </div>
                  </button>
                  {r.errorMsg && expanded.has(r.id) && (
                    <div className="px-5 pb-4">
                      <pre className="text-xs font-mono text-danger bg-danger/5 border border-danger/10 rounded-lg p-3 overflow-x-auto whitespace-pre-wrap">
                        {r.errorMsg}
                      </pre>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* Logs tab */}
        {tab === "logs" && (
          <div>
            <div className="flex items-center gap-2 px-4 py-2.5 bg-surface-2 border-b border-surface-3">
              {streaming && (
                <span className="flex items-center gap-1.5 text-xs text-info">
                  <span className="w-1.5 h-1.5 rounded-full bg-info animate-pulse" />
                  streaming
                </span>
              )}
              {!streaming && logs && (
                <span className="text-xs text-muted">
                  {logs.split("\n").length} lines
                </span>
              )}
            </div>
            <div
              ref={logRef}
              className="log-output p-4 h-[500px] overflow-y-auto bg-[#0a0a12] text-[#e2e8f0] text-xs"
              dangerouslySetInnerHTML={{ __html: logHtml || '<span style="color:#4a4a6a">Waiting for logs…</span>' }}
            />
          </div>
        )}

        {/* Screenshots tab */}
        {tab === "screenshots" && (
          <div className="p-5">
            {run.screenshots.length === 0 ? (
              <div className="py-12 text-center text-muted text-sm">
                No screenshots found
                <p className="text-xs mt-1">Screenshots are saved to sf-playwright-tests/screenshots/ on UI test failure</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                {run.screenshots.map((name) => (
                  <div key={name} className="bg-surface-2 rounded-lg border border-surface-3 overflow-hidden">
                    <div className="aspect-video bg-surface-3 flex items-center justify-center">
                      <img
                        src={`/api/screenshot?name=${encodeURIComponent(name)}`}
                        alt={name}
                        className="w-full h-full object-contain"
                        onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                      />
                    </div>
                    <p className="text-xs text-muted px-3 py-2 truncate">{name}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Timing info */}
      <div className="text-xs text-muted flex gap-6">
        <span>Started: {format(new Date(run.startedAt), "MMM d, yyyy HH:mm:ss")}</span>
        {run.completedAt && (
          <span>Completed: {format(new Date(run.completedAt), "HH:mm:ss")}</span>
        )}
      </div>
    </div>
  );
}
