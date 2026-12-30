/**
 * An answer for a person: what happened, the facts in aligned
 * columns, the link in full, and the next command ready to run. No colour.
 */
import { isAnswer, readyCommand, type Answer } from "./mcp.ts";
import type { Tool } from "./manifest.ts";

/** Text from the server never moves the cursor or hides a line. */
export const plain = (s: string) =>
  s.replace(
    /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,
    "",
  );

/** Keys printed in their own place, or that only an agent uses. */
const PLACED = new Set(["say", "next", "next_call", "link", "text"]);
const MAX_ROWS = 50;

const label = (k: string) => k.replaceAll("_", " ");
const isForecasts = (k: string, v: unknown): v is Record<string, number> =>
  k === "forecasts" &&
  isAnswer(v) &&
  Object.values(v).every((n) => typeof n === "number");

function cell(k: string, v: unknown): string {
  if (v === null || v === undefined) return "–";
  if (typeof v === "boolean") return v ? "yes" : "no";
  if (typeof v === "number") return String(v).replace("-", "−");
  if (typeof v === "string") return plain(v).replaceAll("\n", " ");
  if (isForecasts(k, v)) return forecastsLine(v);
  if (Array.isArray(v) && v.every((x) => typeof x !== "object"))
    return v.map((x) => cell("", x)).join(", ");
  return plain(JSON.stringify(v));
}

/** `BTC +6 · SOL −4`, the biggest first: the sign says the side. */
const forecastsLine = (v: Record<string, number>) =>
  Object.entries(v)
    .sort(([, a], [, b]) => Math.abs(b) - Math.abs(a))
    .map(
      ([s, n]) => `${plain(s)} ${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}`,
    )
    .join(" · ");

/** Rows in columns; a column of numbers sits to the right. */
export function table(rows: readonly Answer[]): string[] {
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((k) =>
    rows.some((r) => r[k] !== null && r[k] !== undefined),
  );
  const cells = rows
    .slice(0, MAX_ROWS)
    .map((r) => keys.map((k) => cell(k, r[k])));
  const width = keys.map((k, i) =>
    Math.max(label(k).length, ...cells.map((c) => [...c[i]!].length)),
  );
  const numeric = keys.map((k) =>
    rows.every(
      (r) => r[k] === null || r[k] === undefined || typeof r[k] === "number",
    ),
  );
  const line = (c: readonly string[]) =>
    c
      .map((x, i) => {
        const pad = " ".repeat(width[i]! - [...x].length);
        return numeric[i] ? pad + x : x + pad;
      })
      .join("  ")
      .trimEnd();
  const out = [line(keys.map(label)), ...cells.map(line)];
  if (rows.length > MAX_ROWS)
    out.push(`${rows.length - MAX_ROWS} more with --json`);
  return out;
}

const isRows = (v: unknown): v is Answer[] =>
  Array.isArray(v) && v.length > 0 && v.every(isAnswer);

function facts(o: Answer, indent: string): string[] {
  const shown = Object.entries(o).filter(([k]) => !PLACED.has(k));
  const flat = shown.filter(
    ([k, v]) => !isRows(v) && (!isAnswer(v) || isForecasts(k, v)),
  );
  const wide = Math.max(0, ...flat.map(([k]) => label(k).length));
  const out = flat.map(
    ([k, v]) => `${indent}${label(k).padEnd(wide)}  ${cell(k, v)}`,
  );
  for (const [k, v] of shown) {
    if (isRows(v))
      out.push(
        "",
        `${indent}${label(k)}`,
        ...table(v).map((l) => `${indent}  ${l}`),
      );
    else if (isAnswer(v) && !isForecasts(k, v))
      out.push(`${indent}${label(k)}`, ...facts(v, `${indent}  `));
  }
  return out;
}

export function forPerson(o: Answer, tools: readonly Tool[]): string {
  const out: string[] = [];
  if (typeof o.say === "string") out.push(plain(o.say), "");
  out.push(...facts(o, ""));
  if (typeof o.link === "string") out.push("", plain(o.link));
  const ready = readyCommand(tools, o.next_call);
  if (typeof o.next === "string" || ready !== null) out.push("");
  if (typeof o.next === "string") out.push(plain(o.next));
  if (ready !== null) out.push(`Next: ${plain(ready)}`);
  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
