import type { Result } from "./suite.js";

export interface Report {
  suite: string;
  startedAt: string;
  durationMs: number;
  total: number;
  passed: number;
  failed: number;
  results: Result[];
  warnings: string[];
}

/** Escapes XML and removes characters XML 1.0 does not allow. */
const xml = (value: string) => value
  .replace(/[^\t\n\r -퟿-�\u{10000}-\u{10FFFF}]/gu, "�")
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

export function junit(report: Report): string {
  const seconds = (ms: number) => (ms / 1000).toFixed(3);
  const cases = report.results.map((r) => {
    const open = `    <testcase classname="${xml(report.suite)}" name="${xml(r.name)}" time="${seconds(r.durationMs)}"`;
    return r.passed ? `${open}/>`
      : `${open}>\n      <failure message="${xml(r.failures[0] ?? "Failed")}">${xml(r.failures.join("\n"))}</failure>\n    </testcase>`;
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    "<testsuites>",
    `  <testsuite name="${xml(report.suite)}" tests="${report.total}" failures="${report.failed}" errors="0" time="${seconds(report.durationMs)}" timestamp="${xml(report.startedAt)}">`,
    ...cases,
    "  </testsuite>",
    "</testsuites>",
    "",
  ].join("\n");
}
