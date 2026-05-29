"use client";
import { useState, useEffect, useCallback } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import rehypeRaw from "rehype-raw";
import { BookOpen, Search, ChevronRight, FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import "highlight.js/styles/github-dark.css";

interface DocFile { label: string; path: string; group: string; }

export default function DocsPage() {
  const [files,   setFiles]   = useState<DocFile[]>([]);
  const [groups,  setGroups]  = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [content,  setContent]  = useState<string>("");
  const [loading,  setLoading]  = useState(false);
  const [search,   setSearch]   = useState("");

  useEffect(() => {
    fetch("/api/docs").then((r) => r.json()).then((d) => {
      setFiles(d.files ?? []);
      const g = [...new Set<string>((d.files ?? []).map((f: DocFile) => f.group))];
      setGroups(g);
    });
  }, []);

  const openFile = useCallback(async (path: string) => {
    setSelected(path);
    setLoading(true);
    const r = await fetch(`/api/docs?file=${encodeURIComponent(path)}`);
    const d = await r.json();
    setContent(d.content ?? "");
    setLoading(false);
  }, []);

  const filtered = files.filter((f) =>
    !search || f.label.toLowerCase().includes(search.toLowerCase()) || f.path.toLowerCase().includes(search.toLowerCase())
  );

  const filteredGroups = groups.filter((g) =>
    filtered.some((f) => f.group === g)
  );

  return (
    <div className="flex gap-5 h-[calc(100vh-3rem)] animate-fade-in">
      {/* Sidebar */}
      <div className="w-64 shrink-0 flex flex-col bg-surface-1 rounded-xl border border-surface-3 overflow-hidden">
        <div className="px-4 py-4 border-b border-surface-3">
          <div className="flex items-center gap-2 mb-3">
            <BookOpen size={16} className="text-accent" />
            <span className="text-sm font-semibold text-white">Documentation</span>
          </div>
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search docs…"
              className="w-full bg-surface-2 border border-surface-3 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-surface-4 focus:outline-none focus:border-accent/50"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-2">
          {filteredGroups.map((group) => (
            <div key={group} className="mb-1">
              <p className="px-4 py-1.5 text-[10px] font-semibold text-surface-4 uppercase tracking-wider">
                {group}
              </p>
              {filtered.filter((f) => f.group === group).map((f) => (
                <button
                  key={f.path}
                  onClick={() => openFile(f.path)}
                  className={cn(
                    "w-full text-left flex items-center gap-2 px-4 py-2 text-xs transition-colors",
                    selected === f.path
                      ? "bg-accent/15 text-accent border-r-2 border-accent"
                      : "text-muted hover:text-white hover:bg-surface-2"
                  )}
                >
                  <FileText size={11} className="shrink-0" />
                  <span className="truncate">{f.label}</span>
                </button>
              ))}
            </div>
          ))}

          {filtered.length === 0 && (
            <p className="px-4 py-6 text-xs text-muted text-center">No documents found</p>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 bg-surface-1 rounded-xl border border-surface-3 overflow-hidden flex flex-col">
        {!selected ? (
          <div className="flex flex-col items-center justify-center flex-1 text-center">
            <BookOpen size={48} className="text-surface-4 mb-4" />
            <p className="text-muted text-sm font-medium">Select a document to read</p>
            <p className="text-muted text-xs mt-1">Browse API docs, UI testing guides, pytest deep-dives and more</p>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center flex-1">
            <div className="w-6 h-6 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto px-8 py-6">
            <div className="md-content max-w-3xl">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                rehypePlugins={[rehypeHighlight, rehypeRaw]}
              >
                {content}
              </ReactMarkdown>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
