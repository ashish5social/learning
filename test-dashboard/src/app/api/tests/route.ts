import { NextRequest, NextResponse } from "next/server";
import { execSync } from "child_process";
import { getPytestBin, PYTHON_PROJECT, JAVA_PROJECT } from "@/lib/paths";
import fs from "fs";
import path from "path";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const framework = searchParams.get("framework") ?? "python";
  const runType   = searchParams.get("runType")   ?? "all";

  try {
    if (framework === "python") {
      return NextResponse.json(collectPythonTests(runType));
    } else {
      return NextResponse.json(collectJavaTests(runType));
    }
  } catch (e: any) {
    return NextResponse.json({ tests: [], error: e.message });
  }
}

function collectPythonTests(runType: string) {
  const pytest = getPytestBin();
  const testPath =
    runType === "api" ? "tests/api/" :
    runType === "ui"  ? "tests/test_account_creation.py" :
    "tests/";

  try {
    const out = execSync(`"${pytest}" ${testPath} --collect-only -q --no-header 2>/dev/null`, {
      cwd: PYTHON_PROJECT,
      timeout: 15000,
      encoding: "utf-8",
    });
    const tests = out
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.includes("::") && !l.startsWith("no tests"));
    return { tests };
  } catch {
    return { tests: [] };
  }
}

function collectJavaTests(runType: string) {
  const surefireDir = path.join(JAVA_PROJECT, "src", "test", "java");
  const tests: string[] = [];

  if (!fs.existsSync(surefireDir)) return { tests };

  const walk = (dir: string) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      if (f.isDirectory()) {
        walk(path.join(dir, f.name));
      } else if (f.name.endsWith("Test.java")) {
        const content = fs.readFileSync(path.join(dir, f.name), "utf-8");
        const cls = f.name.replace(".java", "");
        if (runType === "api" && !f.name.includes("Api")) continue;
        if (runType === "ui"  && f.name.includes("Api")) continue;
        const regex = /@Test[\s\S]*?public\s+\w+\s+(\w+)\s*\(/g;
        const methods: string[] = [];
        let match: RegExpExecArray | null;
        while ((match = regex.exec(content)) !== null) {
          methods.push(`${cls}#${match[1]}`);
        }
        tests.push(...methods);
      }
    }
  };

  walk(surefireDir);
  return { tests };
}
