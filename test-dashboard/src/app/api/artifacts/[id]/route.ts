import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { RUNS_DIR, PYTHON_PROJECT } from "@/lib/paths";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type") ?? "log";

  if (type === "screenshot") {
    const name = searchParams.get("name") ?? "";
    const safe = path.basename(name);
    const filePath = path.join(PYTHON_PROJECT, "screenshots", safe);
    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const buf = fs.readFileSync(filePath);
    return new Response(buf, { headers: { "Content-Type": "image/png" } });
  }

  const logPath = path.join(RUNS_DIR, params.id, "output.log");
  if (!fs.existsSync(logPath)) {
    return NextResponse.json({ error: "Log not found" }, { status: 404 });
  }
  const content = fs.readFileSync(logPath, "utf-8");
  return new Response(content, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
