/** A machine and a Rollie made of values: no network, no real home folder. */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import type { Context, HttpAnswer, HttpRequest } from "../src/context.ts";
import type { Manifest, Tool } from "../src/manifest.ts";
import { Secrets } from "../src/secrets.ts";

export type Handler = (
  r: HttpRequest,
  n: number,
) => HttpAnswer | Promise<HttpAnswer>;

export const reply = (status: number, body: unknown = null): HttpAnswer => ({
  status,
  headers: {},
  body: body === null ? "" : JSON.stringify(body),
});
/** A tool's structured result, as the direct address answers it. */
export const result = (structuredContent: unknown, isError = false) =>
  reply(200, {
    jsonrpc: "2.0",
    id: 1,
    result: { structuredContent, ...(isError ? { isError } : {}) },
  });

export interface Machine {
  ctx: Context;
  sent: HttpRequest[];
  out: string[];
  err: string[];
  asked: string[];
  opened: string[];
  slept: number[];
  /** Everything printed, on either stream. */
  printed(): string;
  done(): void;
}

export function machine(
  handler: Handler,
  o: {
    env?: Record<string, string>;
    terminal?: boolean;
    yes?: boolean;
    home?: string;
  } = {},
): Machine {
  const home = o.home ?? mkdtempSync(path.join(tmpdir(), "rollie-cli-"));
  const m = {
    sent: [],
    out: [],
    err: [],
    asked: [],
    opened: [],
    slept: [],
  } as unknown as Machine;
  let clock = Date.parse("2026-12-24T12:00:00Z");
  m.printed = () => [...m.out, ...m.err, ...m.asked].join("\n");
  m.done = () => rmSync(home, { recursive: true, force: true });
  m.ctx = {
    env: o.env ?? {},
    home,
    terminal: o.terminal ?? false,
    nodeVersion: "22.0.0",
    out: (s) => void m.out.push(s),
    err: (s) => void m.err.push(s),
    ask: async (q) => {
      m.asked.push(q);
      return o.yes ?? false;
    },
    send: async (r) => {
      m.sent.push(r);
      return handler(r, m.sent.length);
    },
    sleep: async (ms) => {
      m.slept.push(ms);
      clock += ms;
    },
    now: () => clock,
    openUrl: (u) => void m.opened.push(u),
    secrets: new Secrets(),
  };
  return m;
}

const tool = (
  name: string,
  cli: string,
  properties: NonNullable<Tool["input"]["properties"]>,
  required: string[],
  hints: Partial<Tool["annotations"]> = {},
): Tool => ({
  name,
  cli,
  description: `${cli} does its work. A second sentence.`,
  input: { type: "object", properties, required },
  annotations: {
    title: cli,
    readOnlyHint: false,
    destructiveHint: false,
    openWorldHint: false,
    ...hints,
  },
});

const FORECASTS = {
  type: "object",
  description: "A market to a whole number.",
};

/** Tools shaped like the manifest's, small enough to read here. */
export const MANIFEST: Manifest = {
  tools: [
    tool(
      "rollie_size_positions",
      "size",
      { forecasts: FORECASTS, size_usd: { type: "number" } },
      ["forecasts"],
      { readOnlyHint: true },
    ),
    tool("rollie_get_agent", "agent get", {}, [], { readOnlyHint: true }),
    tool(
      "rollie_get_portfolio",
      "portfolio get",
      {
        portfolio_id: { type: "string" },
        inputs: { type: "boolean" },
        history: { type: "string", enum: ["7d", "30d"] },
      },
      [],
      { readOnlyHint: true },
    ),
    tool(
      "rollie_set_forecasts",
      "forecasts set",
      {
        portfolio_id: { type: "string" },
        forecasts: FORECASTS,
        tags: { type: "array", items: { type: "string" } },
        idempotency_key: { type: "string" },
      },
      ["portfolio_id", "forecasts"],
      { destructiveHint: true },
    ),
    tool(
      "rollie_manage_portfolio",
      "portfolio manage",
      {
        portfolio_id: { type: "string" },
        action: { type: "string", enum: ["pause", "stop"] },
        dry_run: { type: "boolean" },
      },
      ["portfolio_id", "action"],
      { destructiveHint: true },
    ),
    tool(
      "rollie_send_feedback",
      "feedback send",
      { message: { type: "string" } },
      ["message"],
      { destructiveHint: true },
    ),
  ],
};
