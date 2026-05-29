import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import fs from "fs";
import path from "path";
import { RUNS_DIR } from "@/lib/paths";

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const run = await prisma.testRun.findUnique({
    where:   { id: params.id },
    include: { results: { orderBy: { status: "asc" } } },
  });
  if (!run) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Check if log file exists
  const logPath = path.join(RUNS_DIR, run.id, "output.log");
  const hasLog  = fs.existsSync(logPath);
  const hasReport = fs.existsSync(path.join(RUNS_DIR, run.id, "report.html"));

  // Check screenshots from Python project
  const screenshotsDir = path.join(process.cwd(), "..", "sf-playwright-tests", "screenshots");
  const screenshots: string[] = [];
  if (fs.existsSync(screenshotsDir)) {
    fs.readdirSync(screenshotsDir)
      .filter((f) => f.endsWith(".png"))
      .forEach((f) => screenshots.push(f));
  }

  return NextResponse.json({ ...run, hasLog, hasReport, screenshots });
}
