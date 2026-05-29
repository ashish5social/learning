import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { startRun } from "@/lib/runner";

export async function GET() {
  const runs = await prisma.testRun.findMany({
    orderBy: { startedAt: "desc" },
    take: 100,
    include: { results: false },
  });
  return NextResponse.json(runs);
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { framework, runType, testFilter } = body;

  if (!["python", "java"].includes(framework)) {
    return NextResponse.json({ error: "Invalid framework" }, { status: 400 });
  }
  if (!["api", "ui", "all"].includes(runType)) {
    return NextResponse.json({ error: "Invalid runType" }, { status: 400 });
  }

  const runId = await startRun({ framework, runType, testFilter });
  return NextResponse.json({ runId }, { status: 201 });
}
