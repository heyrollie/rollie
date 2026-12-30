/**
 * One tool's flags, read from its input schema: a required id is
 * a word, and so is the one a command is usually about; a boolean is `--flag` and `--no-flag`, an enum is a choice list,
 * an array repeats. Only what the caller typed is sent.
 */
import { usage } from "./failure.ts";
import type { Schema, Tool } from "./manifest.ts";
import { looksSecret } from "./secrets.ts";

/** Flags every command takes. */
export interface Globals {
  json: boolean;
  help: boolean;
  yes: boolean;
  dryRun: boolean;
  pay: boolean;
  maxPay?: string;
  baseUrl?: string;
  keyFile?: string;
}

const SWITCHES = {
  "--json": "json",
  "--help": "help",
  "-h": "help",
  "--yes": "yes",
  "--dry-run": "dryRun",
  "--pay": "pay",
} as const;
const VALUES = {
  "--max-pay": "maxPay",
  "--base-url": "baseUrl",
  "--key-file": "keyFile",
} as const;

/** Take the global flags out, wherever they stand; the rest is the command. */
export function takeGlobals(argv: readonly string[]): {
  globals: Globals;
  rest: string[];
} {
  const globals: Globals = {
    json: false,
    help: false,
    yes: false,
    dryRun: false,
    pay: false,
  };
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    const eq = a.startsWith("--") ? a.indexOf("=") : -1;
    const flag = eq > 0 ? a.slice(0, eq) : a;
    if (a in SWITCHES) globals[SWITCHES[a as keyof typeof SWITCHES]] = true;
    else if (flag in VALUES) {
      const v = eq > 0 ? a.slice(eq + 1) : argv[++i];
      if (v === undefined || v === "") throw usage(`${flag} needs a value`);
      globals[VALUES[flag as keyof typeof VALUES]] = v;
    } else rest.push(a);
  }
  return { globals, rest };
}

/** Required strings that name one thing, so they read as words, not flags. */
const NAMING = new Set([
  "id",
  "kind",
  "slug",
  "sym",
  "handle",
  "q",
  "url",
  "link",
  "target",
  "board",
  "name",
]);
/**
 * What a command is usually about, where its tool can do without it: with no
 * portfolio `portfolio get` lists them, and `forecasts set` works out a mix.
 */
const ABOUT: Readonly<Record<string, string>> = {
  size: "forecasts",
  replay: "forecasts",
  help: "topic",
  "portfolio get": "portfolio_id",
  "portfolio manage": "portfolio_id",
  "forecasts set": "portfolio_id",
  "group get": "slug",
};

/**
 * What a schema takes once null is set aside, and whether it takes null:
 * `type: ["string", "null"]` and `anyOf: [{string}, {null}]` both read as a
 * string that may be null.
 */
function plain(s: Schema): { of: Schema & { type?: string }; none: boolean } {
  if (Array.isArray(s.type)) {
    const types = (s.type as readonly string[]).filter((t) => t !== "null");
    return {
      of: { ...s, type: types.length === 1 ? types[0] : undefined },
      none: types.length < s.type.length,
    };
  }
  const some = s.anyOf?.filter((x) => x.type !== "null");
  if (some?.length === 1 && s.anyOf!.length === 2)
    return { of: plain({ ...s, anyOf: undefined, ...some[0] }).of, none: true };
  return { of: s as Schema & { type?: string }, none: false };
}

export function positionals(tool: Tool): string[] {
  const props = tool.input.properties ?? {};
  const about = ABOUT[tool.cli];
  const needed = (tool.input.required ?? []).filter(
    (k) =>
      k !== about &&
      props[k] !== undefined &&
      plain(props[k]!).of.type === "string" &&
      (k.endsWith("_id") || NAMING.has(k)),
  );
  return about !== undefined && about in props ? [about, ...needed] : needed;
}

export const flagOf = (key: string) => `--${key.replaceAll("_", "-")}`;

/** `HYPE:7,ETH:-4`, as the site writes a portfolio. */
export function forecastsOf(text: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const part of text.split(",")) {
    const m = /^\s*([A-Za-z0-9:_.@-]+?)\s*[:=]\s*([+−-]?\d+)\s*$/.exec(part);
    if (m === null)
      throw usage(
        `"${part.trim()}" is not a forecast. A forecast reads HYPE:7 or ETH:-4`,
      );
    const n = Number(m[2]!.replace("−", "-"));
    if (n < -10 || n > 10)
      throw usage(
        `${m[1]} is ${n}. A forecast is a whole number from −10 very bearish to +10 very bullish, 0 none`,
      );
    // xyz markets keep their own case: xyz:NVDA.
    const sym = m[1]!.includes(":") ? m[1]! : m[1]!.toUpperCase();
    if (sym in out) throw usage(`${sym} is there twice`);
    out[sym] = n;
  }
  return out;
}

const choices = (s: Schema): readonly unknown[] | null =>
  s.enum ??
  (s.anyOf?.every((x) => x.const !== undefined)
    ? s.anyOf.map((x) => x.const)
    : null);

function json(name: string, text: string, want: "object" | "array" | "any") {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    throw usage(`${name} takes JSON, and this does not read as JSON`);
  }
  const is = Array.isArray(v) ? "array" : v === null ? "null" : typeof v;
  if (want !== "any" && is !== want)
    throw usage(`${name} takes a JSON ${want}`);
  return v;
}

/** One flag's text as its schema takes it; JSON for a mix, one of a list for a choice. */
export function value(
  name: string,
  key: string,
  schema: Schema,
  text: string,
): unknown {
  const { of: s, none } = plain(schema);
  if (none && text === "null") return null;
  if (looksSecret(text))
    throw usage(
      `${name} holds what looks like a key. A Rollie key is read from ROLLIE_KEY, a wallet key from ROLLIE_WALLET_KEY or --key-file`,
    );
  const list = choices(s);
  if (list !== null) {
    const hit = list.find((x) => String(x) === text);
    if (hit === undefined)
      throw usage(`${name} is one of: ${list.map(String).join(", ")}`);
    return hit;
  }
  if (s.type === "integer" || s.type === "number") {
    const n = Number(text.replace("−", "-"));
    if (text.trim() === "" || !Number.isFinite(n))
      throw usage(`${name} takes a number`);
    if (s.type === "integer" && !Number.isInteger(n))
      throw usage(`${name} takes a whole number`);
    return n;
  }
  if (s.type === "object") {
    if (key === "forecasts" && !text.trimStart().startsWith("{"))
      return forecastsOf(text);
    return json(name, text, "object");
  }
  if (s.type === "array") return json(name, text, "array");
  if (s.type === undefined) return json(name, text, "any");
  return text;
}

/** The input a command line gives, holding only what was typed. */
export function parseInput(
  tool: Tool,
  argv: readonly string[],
): Record<string, unknown> {
  const props = tool.input.properties ?? {};
  const byFlag = new Map(Object.keys(props).map((k) => [flagOf(k), k]));
  const places = positionals(tool);
  const words: string[] = [];
  const out: Record<string, unknown> = {};
  const put = (key: string, v: unknown, repeats: boolean) => {
    if (repeats) {
      const add = Array.isArray(v) ? v : [v];
      out[key] = [...((out[key] as unknown[] | undefined) ?? []), ...add];
    } else if (key in out) throw usage(`${flagOf(key)} is there twice`);
    else out[key] = v;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (!a.startsWith("--")) {
      words.push(a);
      continue;
    }
    const eq = a.indexOf("=");
    const flag = eq > 0 ? a.slice(0, eq) : a;
    const off = flag.startsWith("--no-")
      ? byFlag.get(`--${flag.slice(5)}`)
      : undefined;
    const key = byFlag.get(flag) ?? off;
    if (key === undefined) throw usage(`there is no ${flag} here`);
    const s = plain(props[key]!).of;
    if (s.type === "boolean") {
      if (eq > 0) throw usage(`${flag} takes no value`);
      put(key, off === undefined, false);
      continue;
    }
    if (off !== undefined && !byFlag.has(flag))
      throw usage(`there is no ${flag} here`);
    const text = eq > 0 ? a.slice(eq + 1) : argv[++i];
    if (text === undefined || (eq < 0 && text.startsWith("--")))
      throw usage(`${flag} needs a value`);
    const repeats = s.type === "array";
    const v =
      repeats && s.items !== undefined && !text.trimStart().startsWith("[")
        ? value(flag, key, s.items, text)
        : value(flag, key, props[key]!, text);
    put(key, v, repeats);
  }
  const open = places.filter((k) => !(k in out));
  if (words.length > open.length)
    throw usage(
      open.length === 0 && places.length === 0
        ? `"${words[0]}" is not a flag this command has`
        : `this command takes ${places.length} word${places.length === 1 ? "" : "s"}: ${places.join(", ")}`,
    );
  words.forEach((w, i) =>
    put(open[i]!, value(open[i]!, open[i]!, props[open[i]!]!, w), false),
  );
  // The CLI fills this one itself (commands.ts), so nobody is asked for it.
  const missing = (tool.input.required ?? []).filter(
    (k) => !(k in out) && k !== "idempotency_key",
  );
  if (missing.length > 0)
    throw usage(
      `it still needs ${missing.map((k) => (places.includes(k) ? `<${k}>` : flagOf(k))).join(", ")}`,
    );
  return out;
}

/** The command line a ready call is (`next_call`), quoted for a shell. */
export function commandLine(
  prefix: string,
  tool: Tool,
  args: Readonly<Record<string, unknown>>,
): string {
  const quote = (v: string) =>
    /^[A-Za-z0-9_./:@,+−-]+$/.test(v) && !v.startsWith("--")
      ? v
      : `'${v.replaceAll("'", `'\\''`)}'`;
  const text = (v: unknown) =>
    quote(typeof v === "object" && v !== null ? JSON.stringify(v) : String(v));
  const places = positionals(tool);
  const words = places.filter((k) => k in args).map((k) => text(args[k]));
  const flags = Object.entries(args)
    .filter(([k]) => !places.includes(k))
    .map(([k, v]) =>
      typeof v === "boolean"
        ? v
          ? flagOf(k)
          : `--no-${flagOf(k).slice(2)}`
        : `${flagOf(k)} ${text(v)}`,
    );
  return [prefix, tool.cli, ...words, ...flags].join(" ");
}

function shape(key: string, schema: Schema): string {
  const { of: s, none } = plain(schema);
  if (s.type === "boolean")
    return `${flagOf(key)} | --no-${flagOf(key).slice(2)}`;
  const list = choices(s);
  const what =
    list !== null
      ? list.map(String).join("|")
      : key === "forecasts"
        ? "HYPE:7,ETH:-4"
        : s.type === "integer" || s.type === "number"
          ? "number"
          : s.type === "string"
            ? "text"
            : "json";
  return `${flagOf(key)} <${what}${none ? "|null" : ""}>${s.type === "array" ? " (repeats)" : ""}`;
}

/** The usual call: the words and flags a command cannot do without. */
export function usualCall(tool: Tool): string {
  const props = tool.input.properties ?? {};
  const places = positionals(tool);
  const needed = tool.input.required ?? [];
  const example = (k: string) =>
    k === "forecasts" ? '"HYPE:7,ETH:-4"' : `<${k.replaceAll("_", "-")}>`;
  return [
    "rollie",
    tool.cli,
    ...places.map((k) =>
      needed.includes(k) ? example(k) : example(k).replace(/^<(.*)>$/, "[$1]"),
    ),
    ...needed
      .filter((k) => !places.includes(k) && k !== "idempotency_key")
      .map((k) =>
        props[k]?.type === "boolean" ? flagOf(k) : `${flagOf(k)} ${example(k)}`,
      ),
  ].join(" ");
}

/** A command's whole usage: its tool's own words, then every argument. */
export function toolUsage(tool: Tool): string {
  const props = tool.input.properties ?? {};
  const required = new Set(tool.input.required ?? []);
  const places = positionals(tool);
  const lines = [usualCall(tool), "", tool.description, ""];
  for (const [k, s] of Object.entries(props)) {
    const word = k.replaceAll("_", "-");
    const head = !places.includes(k)
      ? shape(k, s)
      : required.has(k)
        ? `<${word}>`
        : `[${word}]`;
    lines.push(`  ${head}${required.has(k) ? "  (required)" : ""}`);
    if (s.description !== undefined) lines.push(`      ${s.description}`);
  }
  return lines.join("\n").trimEnd();
}
