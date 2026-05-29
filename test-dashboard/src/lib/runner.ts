import { spawn } from "child_process";
import { EventEmitter } from "events";
import fs from "fs";
import path from "path";
import { prisma } from "./db";
import {
  PYTHON_PROJECT,
  JAVA_PROJECT,
  getPytestBin,
  getMvnBin,
  runDir,
} from "./paths";

// Global map: runId → EventEmitter (for SSE streaming)
export const runEmitters = new Map<string, EventEmitter>();

export interface StartRunInput {
  framework: "python" | "java";
  runType: "api" | "ui" | "all";
  testFilter?: string;
}

export async function startRun(input: StartRunInput): Promise<string> {
  const run = await prisma.testRun.create({
    data: {
      framework: input.framework,
      runType:   input.runType,
      testFilter: input.testFilter || null,
      status:    "running",
    },
  });

  const emitter = new EventEmitter();
  emitter.setMaxListeners(50);
  runEmitters.set(run.id, emitter);

  const dir = runDir(run.id);
  const logPath = path.join(dir, "output.log");
  const logStream = fs.createWriteStream(logPath, { flags: "a" });

  // Build the command
  const { cmd, args, cwd } = buildCommand(input, run.id, dir);

  emit(emitter, logStream, `\n🚀 Starting ${input.framework.toUpperCase()} ${input.runType.toUpperCase()} tests...\n`);
  emit(emitter, logStream, `📁 Working dir: ${cwd}\n`);
  emit(emitter, logStream, `⚙️  Command: ${cmd} ${args.join(" ")}\n`);
  emit(emitter, logStream, `${"─".repeat(70)}\n`);

  const proc = spawn(cmd, args, {
    cwd,
    env: {
      ...process.env,
      PYTHONUNBUFFERED: "1",
      FORCE_COLOR: "1",
      TERM: "xterm-256color",
    },
    shell: process.platform === "win32",
  });

  const startMs = Date.now();

  proc.stdout.on("data", (chunk: Buffer) => {
    const text = chunk.toString();
    emit(emitter, logStream, text);
  });

  proc.stderr.on("data", (chunk: Buffer) => {
    const text = chunk.toString();
    emit(emitter, logStream, text);
  });

  proc.on("error", async (err) => {
    emit(emitter, logStream, `\n❌ Process error: ${err.message}\n`);
    await finalise(run.id, emitter, logStream, startMs, 1, dir, input);
  });

  proc.on("close", async (code) => {
    emit(emitter, logStream, `\n${"─".repeat(70)}\n`);
    emit(emitter, logStream, code === 0
      ? `✅ Tests completed successfully (exit code 0)\n`
      : `❌ Tests finished with exit code ${code}\n`
    );
    await finalise(run.id, emitter, logStream, startMs, code ?? 1, dir, input);
  });

  return run.id;
}

function buildCommand(
  input: StartRunInput,
  runId: string,
  outDir: string
): { cmd: string; args: string[]; cwd: string } {
  if (input.framework === "python") {
    const pytest = getPytestBin();
    const jsonReport = path.join(outDir, "report.json");
    const htmlReport = path.join(outDir, "report.html");

    const args: string[] = [
      "-s", "-v",
      `--json-report`, `--json-report-file=${jsonReport}`,
      `--html=${htmlReport}`, `--self-contained-html`,
    ];

    // Test paths
    if (input.runType === "api") {
      args.push("tests/api/");
    } else if (input.runType === "ui") {
      args.push("tests/test_account_creation.py");
    } else {
      args.push("tests/");
    }

    if (input.testFilter) {
      args.push("-k", input.testFilter);
    }

    return { cmd: pytest, args, cwd: PYTHON_PROJECT };
  } else {
    const mvn = getMvnBin();
    const args = ["test", "-Dsurefire.useFile=false"];

    if (input.runType === "api") {
      args.push("-Dtest=AccountApiTest");
    } else if (input.runType === "ui") {
      args.push("-Dtest=AccountCreationTest");
    }
    // "all" uses testng.xml — no extra args needed

    if (input.testFilter) {
      const current = args.find((a) => a.startsWith("-Dtest="));
      if (current) {
        const idx = args.indexOf(current);
        args[idx] = `${current}#${input.testFilter}`;
      } else {
        args.push(`-Dtest=${input.testFilter}`);
      }
    }

    return { cmd: mvn, args, cwd: JAVA_PROJECT };
  }
}

function emit(emitter: EventEmitter, logStream: fs.WriteStream, text: string) {
  emitter.emit("log", text);
  logStream.write(text);
}

async function finalise(
  runId: string,
  emitter: EventEmitter,
  logStream: fs.WriteStream,
  startMs: number,
  exitCode: number,
  outDir: string,
  input: StartRunInput
) {
  const durationMs = Date.now() - startMs;

  // Parse results
  const results = await parseResults(outDir, input.framework, runId);

  const passed  = results.filter((r) => r.status === "passed").length;
  const failed  = results.filter((r) => r.status === "failed").length;
  const skipped = results.filter((r) => r.status === "skipped").length;
  const total   = results.length;

  const status = exitCode === 0 ? "passed" : "failed";

  await prisma.testRun.update({
    where: { id: runId },
    data: {
      status,
      completedAt: new Date(),
      durationMs,
      totalTests: total || null,
      passed:     total ? passed  : null,
      failed:     total ? failed  : null,
      skipped:    total ? skipped : null,
    },
  });

  if (results.length > 0) {
    await prisma.testResult.createMany({
      data: results.map((r) => ({ ...r, runId })),
    });
  }

  emit(emitter, logStream,
    `\n📊 Results: ${passed} passed, ${failed} failed, ${skipped} skipped — ${(durationMs / 1000).toFixed(1)}s\n`
  );

  emitter.emit("done", { status, passed, failed, skipped, total, durationMs });
  logStream.end();

  // Cleanup emitter after a delay (allow late SSE clients to receive "done")
  setTimeout(() => {
    runEmitters.delete(runId);
    emitter.removeAllListeners();
  }, 30_000);
}

// ── Result parsers ────────────────────────────────────────────────────────────

interface ParsedResult {
  id: string;
  name: string;
  nodeid: string | null;
  status: string;
  durationMs: number | null;
  errorMsg: string | null;
  stdout: string | null;
}

async function parseResults(
  outDir: string,
  framework: "python" | "java",
  runId: string
): Promise<Omit<ParsedResult, "runId">[]> {
  try {
    if (framework === "python") {
      return parsePytestJson(path.join(outDir, "report.json"));
    } else {
      return parseSurefireXml(path.join(JAVA_PROJECT, "target", "surefire-reports"));
    }
  } catch {
    return [];
  }
}

function parsePytestJson(jsonPath: string): Omit<ParsedResult, "runId">[] {
  if (!fs.existsSync(jsonPath)) return [];
  const data = JSON.parse(fs.readFileSync(jsonPath, "utf-8"));
  const tests: Omit<ParsedResult, "runId">[] = [];

  for (const t of (data.tests || [])) {
    const outcome = t.outcome as string;
    const status =
      outcome === "passed"  ? "passed"  :
      outcome === "failed"  ? "failed"  :
      outcome === "skipped" ? "skipped" : "error";

    tests.push({
      id:        t.nodeid,
      name:      t.nodeid.split("::").pop() ?? t.nodeid,
      nodeid:    t.nodeid,
      status,
      durationMs: t.duration ? Math.round(t.duration * 1000) : null,
      errorMsg:  t.call?.longrepr ?? t.setup?.longrepr ?? null,
      stdout:    t.call?.stdout ?? null,
    });
  }
  return tests;
}

function parseSurefireXml(reportsDir: string): Omit<ParsedResult, "runId">[] {
  if (!fs.existsSync(reportsDir)) return [];
  const results: Omit<ParsedResult, "runId">[] = [];
  const xmlFiles = fs.readdirSync(reportsDir).filter((f) => f.endsWith(".xml"));

  for (const file of xmlFiles) {
    const content = fs.readFileSync(path.join(reportsDir, file), "utf-8");
    const testcaseRegex =
      /<testcase[^>]+name="([^"]+)"[^>]*(?:time="([^"]*)")?[^>]*(?:\/|>([\s\S]*?)<\/testcase)>/g;
    let m: RegExpExecArray | null;

    while ((m = testcaseRegex.exec(content)) !== null) {
      const name = m[1];
      const timeStr = m[2];
      const inner = m[3] || "";
      const failed  = inner.includes("<failure") || inner.includes("<error");
      const skipped = inner.includes("<skipped");

      const errorMatch = inner.match(/<(?:failure|error)[^>]*>([\s\S]*?)<\/(?:failure|error)>/);

      results.push({
        id:        `${file}::${name}`,
        name,
        nodeid:    null,
        status:    failed ? "failed" : skipped ? "skipped" : "passed",
        durationMs: timeStr ? Math.round(parseFloat(timeStr) * 1000) : null,
        errorMsg:  errorMatch ? errorMatch[1].trim() : null,
        stdout:    null,
      });
    }
  }
  return results;
}
