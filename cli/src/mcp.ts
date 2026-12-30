/**
 * One tool call: a single stateless JSON-RPC request to the direct address,
 * so the input, the answer, the refusals and the live rule are the
 * tool's own. A 401 is the one answer that is not JSON-RPC.
 */
import { commandLine } from "./args.ts";
import { bodyOf, exchange, refusal } from "./api.ts";
import type { Context } from "./context.ts";
import { EXIT, Failure, type Exit } from "./failure.ts";
import type { Tool } from "./manifest.ts";
import { COMMAND } from "./pkg.ts";

export const MCP_PATH = "/mcp/direct";
const REVISION = "2025-11-25";

export type Answer = Record<string, unknown>;
export const isAnswer = (v: unknown): v is Answer =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Each cause of the server's refusals, as an exit code. */
const EXIT_OF: Record<string, Exit> = {
  invalid_input: EXIT.validation,
  not_found: EXIT.notFound,
  conflict: EXIT.conflict,
  auth_required: EXIT.auth,
  permission_off: EXIT.auth,
  mode_limit: EXIT.auth,
  user_step: EXIT.auth,
  payment_required: EXIT.auth,
  rate_limited: EXIT.limit,
  limit: EXIT.limit,
};

/** A ready call from the server, as the command that makes it. */
export function readyCommand(
  tools: readonly Tool[],
  next: unknown,
): string | null {
  if (!isAnswer(next) || typeof next.tool !== "string") return null;
  const tool = tools.find((t) => t.name === next.tool);
  return tool === undefined
    ? null
    : commandLine(
        COMMAND,
        tool,
        isAnswer(next.arguments) ? next.arguments : {},
      );
}

async function rpc(
  ctx: Context,
  base: string,
  method: string,
  params: unknown,
  bearer: string | undefined,
  idempotencyKey?: string,
): Promise<Answer> {
  const a = await exchange(ctx, base, {
    method: "POST",
    path: MCP_PATH,
    headers: { "mcp-protocol-version": REVISION },
    body: { jsonrpc: "2.0", id: 1, method, params },
    ...(bearer === undefined ? {} : { bearer }),
    ...(idempotencyKey === undefined ? {} : { idempotencyKey }),
  });
  if (a.status === 401) throw refusal(a, bearer !== undefined);
  let body: unknown;
  try {
    body = bodyOf(a);
  } catch (e) {
    if (a.status >= 400) throw refusal(a, bearer !== undefined);
    throw e;
  }
  if (isAnswer(body) && isAnswer(body.result)) return body.result;
  const error = isAnswer(body) && isAnswer(body.error) ? body.error : null;
  if (typeof error?.message === "string" && a.status < 500)
    throw new Failure(EXIT.validation, error.message, { body });
  throw refusal(a, bearer !== undefined);
}

/** The names of the tools this caller is served. */
export async function served(
  ctx: Context,
  base: string,
  bearer: string | undefined,
): Promise<string[]> {
  const r = await rpc(ctx, base, "tools/list", {}, bearer);
  return (Array.isArray(r.tools) ? r.tools : [])
    .map((t) => (isAnswer(t) ? t.name : undefined))
    .filter((n) => typeof n === "string");
}

/** The tool's structured result, or its refusal thrown. */
export async function callTool(
  ctx: Context,
  base: string,
  tools: readonly Tool[],
  tool: Tool,
  input: Answer,
  bearer: string | undefined,
): Promise<Answer> {
  const key = input.idempotency_key;
  const r = await rpc(
    ctx,
    base,
    "tools/call",
    { name: tool.name, arguments: input },
    bearer,
    // A read is safe to send twice too; the key says a lost write is as well.
    typeof key === "string" ? key : undefined,
  );
  const out = r.structuredContent;
  if (!isAnswer(out))
    throw new Failure(EXIT.error, "The answer held no result.", { body: r });
  const e = out.error;
  if (r.isError !== true && !isAnswer(e)) return out;
  const err = isAnswer(e) ? e : {};
  const more: string[] = [];
  if (typeof err.next === "string") more.push(err.next);
  if (typeof err.retry_after_s === "number")
    more.push(`It can be tried again in ${err.retry_after_s} s.`);
  if (Array.isArray(err.allowed))
    more.push(`Allowed: ${err.allowed.join(", ")}`);
  const ready = readyCommand(tools, err.next_call);
  if (ready !== null) more.push(`Next: ${ready}`);
  if (typeof err.link === "string") more.push(err.link);
  if (typeof err.request_id === "string")
    more.push(`Request ${err.request_id}`);
  throw new Failure(
    EXIT_OF[String(err.cause)] ?? EXIT.error,
    typeof err.message === "string"
      ? err.message
      : "The tool answered with an error.",
    { body: out, more },
  );
}
