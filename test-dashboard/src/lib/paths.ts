import path from "path";
import fs from "fs";

// Root of the `learning/` folder
export const LEARNING_ROOT = path.resolve(process.cwd(), "..");

export const PYTHON_PROJECT = path.join(LEARNING_ROOT, "sf-playwright-tests");
export const JAVA_PROJECT   = path.join(LEARNING_ROOT, "sf-selenium-tests");
export const DATA_DIR       = path.join(process.cwd(), "data");
export const RUNS_DIR       = path.join(DATA_DIR, "runs");

// Python executable inside the venv
export function getPythonBin(): string {
  const venvPy = path.join(PYTHON_PROJECT, "venv", "bin", "python");
  if (fs.existsSync(venvPy)) return venvPy;
  // Windows
  const venvPyWin = path.join(PYTHON_PROJECT, "venv", "Scripts", "python.exe");
  if (fs.existsSync(venvPyWin)) return venvPyWin;
  return "python3";
}

export function getPytestBin(): string {
  const venvPytest = path.join(PYTHON_PROJECT, "venv", "bin", "pytest");
  if (fs.existsSync(venvPytest)) return venvPytest;
  const venvPytestWin = path.join(PYTHON_PROJECT, "venv", "Scripts", "pytest.exe");
  if (fs.existsSync(venvPytestWin)) return venvPytestWin;
  return "pytest";
}

// Maven: prefer bundled mvn inside java project, then system mvn
export function getMvnBin(): string {
  const bundled = path.join(JAVA_PROJECT, "apache-maven-3.9.9", "bin", "mvn");
  if (fs.existsSync(bundled)) return bundled;
  const wrapper = path.join(JAVA_PROJECT, "mvnw");
  if (fs.existsSync(wrapper)) return wrapper;
  return "mvn";
}

export function runDir(runId: string): string {
  const d = path.join(RUNS_DIR, runId);
  fs.mkdirSync(d, { recursive: true });
  return d;
}
