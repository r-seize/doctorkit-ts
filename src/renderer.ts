import type { CheckStatus, InternalFixResult, InternalResult } from "./types.js";

// ---------------------------------------------------------------------------
// ANSI escape codes
// ---------------------------------------------------------------------------

// Foreground colors - used for the summary line and inline tags (slow, etc.)
const COLORS: Record<CheckStatus, string> = {
  ok:      "\x1b[32m",
  warn:    "\x1b[33m",
  fail:    "\x1b[31m",
  skipped: "\x1b[90m",
  error:   "\x1b[35m",
};

export const RESET      = "\x1b[0m";
export const BOLD       = "\x1b[1m";
const DIM               = "\x1b[2m";
export const CLEAR_LINE = "\x1b[2K\r"; // erase current line, carriage-return

// Exported so Doctor can colorize group headers and summary parts.
export { COLORS };

// ---------------------------------------------------------------------------
// Badge system - colored background labels instead of Unicode symbols
// ---------------------------------------------------------------------------

const BADGES: Record<CheckStatus, string> = {
  ok:      "[GOOD]",
  warn:    "[WARN]",
  fail:    "[FAIL]",
  skipped: "[SKIPPED]",
  error:   "[ERROR]",
};

// Each entry is bg_color + fg_color (applied together before the label text)
const BADGE_COLORS: Record<CheckStatus, string> = {
  ok:      "\x1b[42m\x1b[30m",   // green bg, black text
  warn:    "\x1b[43m\x1b[30m",   // yellow bg, black text
  fail:    "\x1b[41m\x1b[97m",   // red bg, bright-white text
  skipped: "\x1b[44m\x1b[97m",   // blue bg, bright-white text
  error:   "\x1b[45m\x1b[97m",   // magenta bg, bright-white text
};

// ---------------------------------------------------------------------------
// Fix badge system
// ---------------------------------------------------------------------------

const FIX_BADGES: Record<string, string> = {
  fixed:      "[FIXED]",
  fix_failed: "[FIX FAILED]",
  fix_error:  "[FIX ERROR]",
};

const FIX_BADGE_COLORS: Record<string, string> = {
  fixed:      "\x1b[42m\x1b[30m",   // green bg, black text
  fix_failed: "\x1b[41m\x1b[97m",   // red bg, bright-white text
  fix_error:  "\x1b[45m\x1b[97m",   // magenta bg, bright-white text
};

// ---------------------------------------------------------------------------
// Public helpers
// ---------------------------------------------------------------------------

export function colorize(text: string, useColor: boolean, code: string): string {
  return useColor ? `${code}${text}${RESET}` : text;
}

function fixBadge(status: string, useColor: boolean): string {
  const label = FIX_BADGES[status] ?? `[${status.toUpperCase()}]`;
  if (!useColor) return label;
  return `${FIX_BADGE_COLORS[status] ?? ""}${label}${RESET}`;
}

export function printFixSection(
  results: InternalResult[],
  { useColor, writeln }: { useColor: boolean; writeln: (s: string) => void },
): void {
  const fixResults = results.filter((r) => r.fix_result != null);
  if (fixResults.length === 0) return;
  writeln("\n" + colorize("[fixes]", useColor, BOLD));
  for (const r of fixResults) {
    const fr = r.fix_result as InternalFixResult;
    const b = fixBadge(fr.status, useColor);
    writeln(`  ${b} ${r.name}: ${fr.message}`);
    if (fr.status === "fix_error" && fr.exc_stack) {
      for (const line of fr.exc_stack.split("\n")) {
        writeln(colorize(`    ${line}`, useColor, DIM));
      }
    }
  }
}

function badge(status: CheckStatus, useColor: boolean): string {
  const label = BADGES[status] ?? `[${status.toUpperCase()}]`;
  if (!useColor) return label;
  return `${BADGE_COLORS[status] ?? ""}${label}${RESET}`;
}

export function printResult(
  r: InternalResult,
  {
    verbose,
    useColor,
    writeln,
  }: { verbose: boolean; useColor: boolean; writeln: (s: string) => void },
): void {
  const b = badge(r.status, useColor);

  if (r.status === "ok") {
    if (r.is_slow) {
      const slowTag = colorize("<- slow", useColor, COLORS.warn);
      writeln(`  ${b} ${r.name} (${Math.round(r.duration_ms)}ms) ${slowTag}`);
    } else if (verbose) {
      writeln(`  ${b} ${r.name}: ${r.message} (${Math.round(r.duration_ms)}ms)`);
    } else {
      writeln(`  ${b} ${r.name}`);
    }
    return;
  }

  if (r.status === "skipped") {
    const reason = r.skip_reason ? ` (${r.skip_reason})` : "";
    writeln(`  ${b} ${colorize(r.name, useColor, DIM)}${reason}`);
    return;
  }

  // fail / warn / error
  const dur = r.duration_ms ? ` (${Math.round(r.duration_ms)}ms)` : "";
  writeln(`  ${b} ${r.name}: ${r.message}${dur}`);
  if (r.hint) {
    writeln(colorize(`    -> ${r.hint}`, useColor, DIM));
  }
  if (verbose && r.details) {
    for (const [key, value] of Object.entries(r.details)) {
      writeln(colorize(`    ${key}: ${formatDetailValue(value)}`, useColor, DIM));
    }
  }
  if (r.status === "error" && verbose && r.exc_stack) {
    for (const line of r.exc_stack.split("\n")) {
      writeln(colorize(`    ${line}`, useColor, DIM));
    }
  }
}

function formatDetailValue(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

// ---------------------------------------------------------------------------
// TAP version 13 renderer
// ---------------------------------------------------------------------------

export function renderTap(results: InternalResult[]): string {
  const lines: string[] = ["TAP version 13", `1..${results.length}`];

  results.forEach((r, i) => {
    const n = i + 1;
    const prefix = `${r.tag}/${r.name}`;

    if (r.status === "skipped") {
      const reason = r.skip_reason ? ` # SKIP ${r.skip_reason}` : " # SKIP";
      lines.push(`ok ${n} - ${prefix}${reason}`);
    } else if (r.status === "ok") {
      lines.push(`ok ${n} - ${prefix}`);
    } else {
      // warn, fail, error
      const passed = r.status === "warn";
      lines.push(`${passed ? "ok" : "not ok"} ${n} - ${prefix}`);
      lines.push("  ---");
      if (r.status === "warn") lines.push(`  severity: warn`);
      if (r.status === "error") lines.push(`  severity: error`);
      lines.push(`  message: ${JSON.stringify(r.message)}`);
      if (r.hint) lines.push(`  hint: ${JSON.stringify(r.hint)}`);
      if (r.details) lines.push(`  details: ${JSON.stringify(r.details)}`);
      lines.push(`  duration_ms: ${Math.round(r.duration_ms)}`);
      if (r.exc_stack) lines.push(`  stack: ${JSON.stringify(r.exc_stack)}`);
      lines.push("  ...");
    }
  });

  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// GitHub Actions workflow command annotations
// ---------------------------------------------------------------------------

// Escaping rules per the GitHub Actions workflow commands spec:
// https://docs.github.com/en/actions/using-workflows/workflow-commands-for-github-actions
function ghaEscapeData(s: string): string {
  return s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
}

function ghaEscapeProperty(s: string): string {
  return ghaEscapeData(s).replace(/:/g, "%3A").replace(/,/g, "%2C");
}

/**
 * Render a single `::error::`/`::warning::` workflow command for a
 * fail/warn/error result, so it surfaces as a GitHub Actions annotation.
 * Returns `null` for statuses that don't warrant an annotation.
 */
export function ghaAnnotation(r: InternalResult): string | null {
  if (r.status !== "fail" && r.status !== "warn" && r.status !== "error") return null;

  const command = r.status === "warn" ? "warning" : "error";
  const title = ghaEscapeProperty(`${r.tag}/${r.name}`);
  const body = r.hint ? `${r.message} — ${r.hint}` : r.message;

  return `::${command} title=${title}::${ghaEscapeData(body)}`;
}

// ---------------------------------------------------------------------------
// Markdown summary renderer
// ---------------------------------------------------------------------------

const MARKDOWN_LABELS: Record<CheckStatus, string> = {
  ok: "OK",
  warn: "WARN",
  fail: "FAIL",
  skipped: "SKIPPED",
  error: "ERROR",
};

function escapeMarkdownCell(s: string): string {
  return s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

/**
 * Render check results as a Markdown table plus a bold summary line -
 * suitable for `$GITHUB_STEP_SUMMARY` or a PR comment body.
 */
export function renderMarkdown(results: InternalResult[], totalMs: number): string {
  const lines: string[] = [
    "## doctorkit results",
    "",
    "| Status | Check | Tag | Duration | Message |",
    "|---|---|---|---|---|",
  ];

  for (const r of results) {
    const status = MARKDOWN_LABELS[r.status] ?? r.status.toUpperCase();
    const duration = r.duration_ms ? `${Math.round(r.duration_ms)}ms` : "-";
    const message =
      r.status === "skipped"
        ? r.skip_reason ?? ""
        : r.hint
          ? `${r.message} — ${r.hint}`
          : r.message;

    lines.push(
      `| ${status} | ${escapeMarkdownCell(r.name)} | ${escapeMarkdownCell(r.tag)} | ${duration} | ${escapeMarkdownCell(message)} |`,
    );
  }

  const okN = results.filter((r) => r.status === "ok").length;
  const warnN = results.filter((r) => r.status === "warn").length;
  const failN = results.filter((r) => r.status === "fail" || r.status === "error").length;
  const skipN = results.filter((r) => r.status === "skipped").length;

  const parts: string[] = [];
  if (okN) parts.push(`${okN} ok`);
  if (warnN) parts.push(`${warnN} warn`);
  if (failN) parts.push(`${failN} fail`);
  if (skipN) parts.push(`${skipN} skipped`);

  lines.push("", `**${parts.join(", ") || "0 checks"} - ${totalMs}ms total**`);

  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// JUnit XML renderer
// ---------------------------------------------------------------------------

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderJunitXml(results: InternalResult[]): string {
  const seenTags: string[] = [];
  const byTag = new Map<string, InternalResult[]>();
  for (const r of results) {
    if (!byTag.has(r.tag)) {
      seenTags.push(r.tag);
      byTag.set(r.tag, []);
    }
    byTag.get(r.tag)!.push(r);
  }

  const lines: string[] = ['<?xml version="1.0" encoding="UTF-8"?>', "<testsuites>"];

  for (const tag of seenTags) {
    const tagResults = byTag.get(tag)!;
    const failCount = tagResults.filter(
      (r) => r.status === "fail" || r.status === "error",
    ).length;
    const skipCount = tagResults.filter((r) => r.status === "skipped").length;
    const totalTime = tagResults.reduce((s, r) => s + r.duration_ms, 0) / 1000;

    lines.push(
      `  <testsuite name="${escapeXml(tag)}" tests="${tagResults.length}" ` +
        `failures="${failCount}" skipped="${skipCount}" time="${totalTime.toFixed(3)}">`,
    );

    for (const r of tagResults) {
      const t = (r.duration_ms / 1000).toFixed(3);
      lines.push(
        `    <testcase name="${escapeXml(r.name)}" classname="${escapeXml(tag)}" time="${t}">`,
      );

      if (r.status === "skipped") {
        const msg = r.skip_reason ? ` message="${escapeXml(r.skip_reason)}"` : "";
        lines.push(`      <skipped${msg}/>`);
      } else if (r.status === "fail" || r.status === "error") {
        lines.push(`      <failure message="${escapeXml(r.message)}">`);
        if (r.exc_stack) lines.push(escapeXml(r.exc_stack));
        lines.push(`      </failure>`);
      }

      lines.push(`    </testcase>`);
    }

    lines.push(`  </testsuite>`);
  }

  lines.push("</testsuites>");
  return lines.join("\n");
}
