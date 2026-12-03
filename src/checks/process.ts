import * as cp from "node:child_process";
import type { CheckFn, CheckResult } from "../types.js";

export function commandCheck(
  cmd: string,
  options: { minVersion?: string; versionFlag?: string } = {},
): CheckFn {
  const versionFlag = options.versionFlag ?? "--version";

  return (): CheckResult => {
    const found = findCommand(cmd);
    if (!found) {
      return {
        status: "fail",
        message: `${cmd} not found on PATH`,
        hint: `Install ${cmd} and ensure it is on your PATH`,
      };
    }

    if (!options.minVersion) {
      return { status: "ok", message: `${cmd} found at ${found}` };
    }

    try {
      const raw = cp.execFileSync(cmd, [versionFlag], {
        encoding: "utf8",
        timeout: 5000,
        stdio: ["ignore", "pipe", "pipe"],
      }) as string;
      const firstLine = (raw + "").split("\n")[0];
      const version = extractVersion(firstLine);

      if (!version) {
        return { status: "warn", message: `${cmd} found but version unreadable: ${firstLine}` };
      }
      if (versionGte(version, options.minVersion)) {
        return { status: "ok", message: `${cmd} ${version}` };
      }
      return {
        status: "fail",
        message: `${cmd} ${version} is below minimum ${options.minVersion}`,
        hint: `Upgrade ${cmd} to ${options.minVersion} or higher`,
      };
    } catch (err) {
      return {
        status: "warn",
        message: `${cmd} found but version check failed: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  };
}

export function execCheck(
  command: string,
  options: {
    cwd?: string;
    expectedExitCode?: number;
    stdoutMatch?: RegExp;
    stderrMatch?: RegExp;
    timeoutMs?: number;
  } = {},
): CheckFn {
  const expectedExitCode = options.expectedExitCode ?? 0;
  const timeoutMs = options.timeoutMs ?? 5000;

  return (): CheckResult => {
    const result = cp.spawnSync(command, {
      cwd: options.cwd,
      timeout: timeoutMs,
      shell: true,
      encoding: "utf8",
    });

    const stdout = result.stdout ?? "";
    const stderr = result.stderr ?? "";
    const timedOut = result.error != null && (result.error as NodeJS.ErrnoException).code === "ETIMEDOUT";
    const exitCode = timedOut ? null : result.status;

    const details = {
      command,
      exit_code: exitCode,
      stdout: truncate(stdout),
      stderr: truncate(stderr),
    };

    if (timedOut) {
      return {
        status: "fail",
        message: `${command} timed out after ${timeoutMs}ms`,
        details,
      };
    }
    if (exitCode !== expectedExitCode) {
      return {
        status: "fail",
        message: `${command} exited with code ${exitCode}, expected ${expectedExitCode}`,
        hint: stderr.trim().split("\n")[0] || undefined,
        details,
      };
    }
    if (options.stdoutMatch && !options.stdoutMatch.test(stdout)) {
      return {
        status: "fail",
        message: `${command} stdout did not match ${options.stdoutMatch}`,
        details,
      };
    }
    if (options.stderrMatch && !options.stderrMatch.test(stderr)) {
      return {
        status: "fail",
        message: `${command} stderr did not match ${options.stderrMatch}`,
        details,
      };
    }
    return { status: "ok", message: `${command} exited ${exitCode}`, details };
  };
}

function truncate(s: string, max = 2000): string {
  return s.length > max ? s.slice(0, max) + "…" : s;
}

export function gitStatusCheck(options: { cwd?: string } = {}): CheckFn {
  return (): CheckResult => {
    try {
      const raw = cp.execFileSync("git", ["status", "--porcelain"], {
        encoding: "utf8",
        timeout: 5000,
        cwd: options.cwd,
        stdio: ["ignore", "pipe", "pipe"],
      }) as string;

      const changed = raw.split("\n").filter((l) => l.trim().length > 0);
      if (changed.length === 0) {
        return { status: "ok", message: "working tree clean" };
      }
      return {
        status: "fail",
        message: `${changed.length} uncommitted change(s)`,
        hint: "Run: git status",
      };
    } catch (err) {
      return {
        status: "fail",
        message: `git status failed: ${err instanceof Error ? err.message : String(err)}`,
        hint: "Ensure git is installed and this directory is a git repository",
      };
    }
  };
}

function findCommand(cmd: string): string | null {
  try {
    const result = cp.execFileSync(
      process.platform === "win32" ? "where" : "which",
      [cmd],
      { encoding: "utf8", timeout: 3000, stdio: ["ignore", "pipe", "ignore"] },
    ) as string;
    return result.trim().split("\n")[0] || null;
  } catch {
    return null;
  }
}

function extractVersion(text: string): string | null {
  const m = text.match(/(\d+\.\d+(?:\.\d+)?)/);
  return m ? m[1] : null;
}

function versionGte(v: string, minimum: string): boolean {
  const parse = (s: string) => s.split(".").map(Number);
  const a = parse(v);
  const b = parse(minimum);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const ai = a[i] ?? 0;
    const bi = b[i] ?? 0;
    if (ai !== bi) return ai > bi;
  }
  return true;
}
