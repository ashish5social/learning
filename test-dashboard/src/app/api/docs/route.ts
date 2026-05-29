import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { LEARNING_ROOT } from "@/lib/paths";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const filePath = searchParams.get("file");

  if (filePath) {
    // Read a specific file
    const safe = path.normalize(filePath).replace(/^(\.\.(\/|\\|$))+/, "");
    const full = path.join(LEARNING_ROOT, safe);
    if (!full.startsWith(LEARNING_ROOT) || !fs.existsSync(full)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const content = fs.readFileSync(full, "utf-8");
    return NextResponse.json({ content, path: safe });
  }

  // List all markdown files in the learning tree
  const mdFiles: { label: string; path: string; group: string }[] = [];

  const walk = (dir: string, rel: string, depth: number) => {
    if (depth > 4) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".") || entry.name === "node_modules" || entry.name === "venv" || entry.name === "target") continue;
      const full = path.join(dir, entry.name);
      const relPath = path.join(rel, entry.name);
      if (entry.isDirectory()) {
        walk(full, relPath, depth + 1);
      } else if (entry.name.endsWith(".md")) {
        const parts = relPath.split(path.sep);
        const group = parts.length > 1 ? parts.slice(0, -1).join(" / ") : "Root";
        const label = entry.name.replace(/^\d+_/, "").replace(/_/g, " ").replace(".md", "");
        mdFiles.push({ label, path: relPath, group });
      }
    }
  };

  walk(LEARNING_ROOT, "", 0);
  return NextResponse.json({ files: mdFiles });
}
