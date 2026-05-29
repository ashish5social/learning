"use client";
import { Suspense, useState, useEffect, useRef, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Play, RefreshCw, ChevronDown, Terminal, CheckCircle2, XCircle } from "lucide-react";
import { cn, statusBg } from "@/lib/utils";
import Convert from "ansi-to-html";

const ansiConvert = new Convert({ escapeXML: true, fg: "#e2e8f0", bg: "#0a0a12" });

type Framework = "python" | "java";
type RunType   = "api" | "ui" | "all";

function RunPageInner() {
  const router      = useRouter();
  const params      = useSearchParams();
  const [framework, setFramework] = useState<Framework>((params.get("framework") as Framework) ?? "python");
  const [runType,   setRunType]   = useState<RunType>((params.get("runType") as RunType) ?? "api");
  const [filter,    setFilter]    = useState("");
  const [tests,     setTests]     = useState<string[]>([]);
  const [loadingTests, setLoadingTests] = useState(false);
  const [running,   setRunning]   = useState(false);
  const [logs,      setLogs]      = useState<string[]>([]);
  const [done,      setDone]      = useState(false);
  const [runId,     setRunId]     = useState<string | null>(null);
  const [result,    setResult]    = useState<{ status: string; passed: number; failed: number; total: number } | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const esRef  = useRef<EventSource | null>(null);

  // Fetch available tests
  const fetchTests = useCallback(async () => {
    setLoadingTests(true);
    try {
      const r = await fetch(`/api/tests?framework=${framework}&runType=${runType}`);
      const d = await r.json();
      setTests(d.tests ?? []);
    } finally {
      setLoadingTests(false);
    }
  }, [framework, runType]);

  useEffect(() => { fetchTests(); }, [fetchTests]);

  // Auto-scroll logs
  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [logs]);

  const startRun = async () => {
    setRunning(true);
    setDone(false);
    setLogs([]);
    setResult(null);

    const resp = await fetch("/api/runs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ framework, runType, testFilter: filter || undefined }),
    });
    const { runId: id } = await resp.json();
    setRunId(id);

    // SSE stream
    if (esRef.current) esRef.current.close();
    const es = new EventSource(`/api/stream/${id}`);
    esRef.current = es;

    es.onmessage = (e) => {
      if (e.data === "__DONE__") {
        es.close();
        setRunning(false);
        setDone(true);
        // Refresh to get final result
        fetch(`/api/runs/${id}`).then((r) => r.json()).then((d) => {
          setResult({ status: d.status, passed: d.passed ?? 0, failed: d.failed ?? 0, total: d.totalTests ?? 0 });
        });
        return;
      }
      const text = e.data.replace(/\\n/g, "\n");
      setLogs((prev) => [...prev, text]);
    };

    es.onerror = () => {
      es.close();
      setRunning(false);
    };
  };

  const logHtml = logs.join("").split("\n").map((line) => {
    try { return ansiConvert.toHtml(line); } catch { return line; }
  }).join("<br/>");

  return (
    <div className="max-w-5xl mx-auto space-y-5 animate-fade-in">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white">Run Tests</h1>
        <p className="text-sm text-muted mt-0.5">Configure and launch your test suite</p>
      </div>

      {/* Config panel */}
      <div className="bg-surface-1 rounded-xl border border-surface-3 p-5 space-y-5">
        {/* Framework selector */}
        <div>
          <label className="text-xs font-semibold text-muted uppercase tracking-wider block mb-2">
            Framework
          </label>
          <div className="flex gap-2">
            {(["python", "java"] as Framework[]).map((f) => (
              <button
                key={f}
                onClick={() => setFramework(f)}
                className={cn(
                  "flex-1 py-3 rounded-lg border text-sm font-medium capitalize transition-all",
                  framework === f
                    ? "bg-accent/15 border-accent/40 text-accent"
                    : "bg-surface-2 border-surface-3 text-muted hover:text-white hover:border-surface-4"
                )}
              >
                {f === "python" ? "🐍 Python (Playwright + Requests)" : "☕ Java (Selenium + RestAssured)"}
              </button>
            ))}
          </div>
        </div>

        {/* Run type */}
        <div>
          <label className="text-xs font-semibold text-muted uppercase tracking-wider block mb-2">
            Test Type
          </label>
          <div className="flex gap-2">
            {([
              { value: "api", label: "API Tests",  desc: "Fast, no browser" },
              { value: "ui",  label: "UI Tests",   desc: "Browser automation" },
              { value: "all", label: "All Tests",  desc: "Full suite" },
            ] as { value: RunType; label: string; desc: string }[]).map(({ value, label, desc }) => (
              <button
                key={value}
                onClick={() => setRunType(value)}
                className={cn(
                  "flex-1 py-2.5 px-3 rounded-lg border text-left transition-all",
                  runType === value
                    ? "bg-accent/15 border-accent/40"
                    : "bg-surface-2 border-surface-3 hover:border-surface-4"
                )}
              >
                <p className={cn("text-sm font-medium", runType === value ? "text-accent" : "text-white")}>
                  {label}
                </p>
                <p className="text-xs text-muted">{desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Filter */}
        <div>
          <label className="text-xs font-semibold text-muted uppercase tracking-wider block mb-2">
            Filter (optional)
          </label>
          <div className="flex gap-2">
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={framework === "python" ? "e.g. test_create_account or -m smoke" : "e.g. AccountApiTest#testCreateAccountViaApi"}
              className="flex-1 bg-surface-2 border border-surface-3 rounded-lg px-3 py-2 text-sm text-white placeholder:text-surface-4 focus:outline-none focus:border-accent/50"
            />
          </div>

          {/* Test list */}
          {tests.length > 0 && (
            <div className="mt-2 max-h-40 overflow-y-auto bg-surface-2 rounded-lg border border-surface-3 divide-y divide-surface-3">
              {(loadingTests ? [] : tests).map((t) => (
                <button
                  key={t}
                  onClick={() => setFilter(t.split("::").pop() ?? t)}
                  className="w-full text-left px-3 py-1.5 text-xs font-mono text-muted hover:text-white hover:bg-surface-3 transition-colors"
                >
                  {t}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Run button */}
        <button
          onClick={startRun}
          disabled={running}
          className={cn(
            "w-full flex items-center justify-center gap-2 py-3 rounded-lg font-semibold text-sm transition-all",
            running
              ? "bg-surface-3 text-muted cursor-not-allowed"
              : "bg-accent hover:bg-accent-hover text-white"
          )}
        >
          {running ? (
            <><RefreshCw size={15} className="animate-spin" /> Running…</>
          ) : (
            <><Play size={15} /> Run {framework === "python" ? "Python" : "Java"} {runType.toUpperCase()} Tests</>
          )}
        </button>
      </div>

      {/* Result banner */}
      {done && result && (
        <div className={cn(
          "flex items-center gap-3 p-4 rounded-xl border animate-slide-up",
          result.status === "passed"
            ? "bg-success/10 border-success/20"
            : "bg-danger/10 border-danger/20"
        )}>
          {result.status === "passed"
            ? <CheckCircle2 size={20} className="text-success" />
            : <XCircle size={20} className="text-danger" />}
          <div className="flex-1">
            <p className={cn("font-semibold", result.status === "passed" ? "text-success" : "text-danger")}>
              {result.status === "passed" ? "All tests passed!" : "Some tests failed"}
            </p>
            <p className="text-xs text-muted">
              {result.passed} passed · {result.failed} failed · {result.total} total
            </p>
          </div>
          {runId && (
            <button
              onClick={() => router.push(`/runs/${runId}`)}
              className="text-xs px-3 py-1.5 bg-surface-3 hover:bg-surface-4 rounded-lg text-white transition-colors"
            >
              Full Report →
            </button>
          )}
        </div>
      )}

      {/* Live log */}
      {(running || logs.length > 0) && (
        <div className="bg-surface-1 rounded-xl border border-surface-3 overflow-hidden animate-slide-up">
          <div className="flex items-center gap-2 px-4 py-3 border-b border-surface-3 bg-surface-2">
            <Terminal size={14} className="text-muted" />
            <span className="text-xs font-semibold text-muted uppercase tracking-wider">Live Output</span>
            {running && (
              <span className="ml-auto flex items-center gap-1.5 text-xs text-info">
                <span className="w-1.5 h-1.5 rounded-full bg-info animate-pulse" />
                streaming
              </span>
            )}
          </div>
          <div
            ref={logRef}
            className="log-output p-4 h-80 overflow-y-auto bg-[#0a0a12] text-[#e2e8f0]"
            dangerouslySetInnerHTML={{ __html: logHtml }}
          />
        </div>
      )}
    </div>
  );
}

export default function RunPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center h-64"><div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" /></div>}>
      <RunPageInner />
    </Suspense>
  );
}
