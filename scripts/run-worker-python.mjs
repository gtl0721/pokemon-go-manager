import { existsSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { delimiter, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = fileURLToPath(new URL("..", import.meta.url));
const workerArguments = process.argv.slice(2);

if (workerArguments.length === 0) {
  console.error("No Python module or arguments were provided.");
  process.exit(2);
}

function pythonInsideVirtualEnvironment(virtualEnvironment) {
  return process.platform === "win32"
    ? join(virtualEnvironment, "Scripts", "python.exe")
    : join(virtualEnvironment, "bin", "python");
}

function resolveWorkerPython() {
  const configured = process.env.POKEMON_GO_WORKER_PYTHON?.trim();
  if (configured) return configured;

  const activeVirtualEnvironment = process.env.VIRTUAL_ENV?.trim();
  if (activeVirtualEnvironment) {
    const activePython = pythonInsideVirtualEnvironment(
      activeVirtualEnvironment,
    );
    if (existsSync(activePython)) return activePython;
  }

  const siblingEnvironment = resolve(repositoryRoot, "..", "env2");
  const siblingPython = pythonInsideVirtualEnvironment(siblingEnvironment);
  if (existsSync(siblingPython)) return siblingPython;

  console.error(
    [
      "Unable to locate the Python 3.11 Worker interpreter.",
      "Set it for the current shell before running pnpm:",
      process.platform === "win32"
        ? "$env:POKEMON_GO_WORKER_PYTHON = 'D:\\Python\\env2\\Scripts\\python.exe'"
        : "export POKEMON_GO_WORKER_PYTHON=/path/to/python3.11",
      `PATH entries are not used as a fallback (${delimiter} separated).`,
    ].join("\n"),
  );
  process.exit(1);
}

const workerPython = resolveWorkerPython();
const versionCheck = spawnSync(
  workerPython,
  [
    "-c",
    [
      "import sys",
      "expected = (3, 11)",
      "actual = sys.version_info[:2]",
      "raise SystemExit(0 if actual == expected else f'Worker requires Python 3.11; got {sys.version.split()[0]} from {sys.executable}')",
    ].join("; "),
  ],
  {
    cwd: repositoryRoot,
    encoding: "utf8",
    env: process.env,
  },
);

if (versionCheck.error) {
  console.error(
    `Unable to start Worker Python at ${workerPython}: ${versionCheck.error.message}`,
  );
  process.exit(1);
}
if (versionCheck.status !== 0) {
  if (versionCheck.stdout) process.stdout.write(versionCheck.stdout);
  if (versionCheck.stderr) process.stderr.write(versionCheck.stderr);
  process.exit(versionCheck.status ?? 1);
}

const child = spawn(workerPython, workerArguments, {
  cwd: repositoryRoot,
  env: process.env,
  stdio: "inherit",
});

child.on("error", (error) => {
  console.error(`Unable to start Worker Python at ${workerPython}: ${error.message}`);
  process.exitCode = 1;
});

child.on("exit", (code, signal) => {
  if (signal) {
    console.error(`Worker Python stopped by signal ${signal}.`);
    process.exitCode = 1;
    return;
  }
  process.exitCode = code ?? 1;
});
