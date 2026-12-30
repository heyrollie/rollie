/** Calls to Rollie: the credential, one request, and its refusal in words. */
import { randomUUID } from "node:crypto";

import type { Globals } from "./args.ts";
import type { Context, HttpAnswer, HttpRequest } from "./context.ts";
import { EXIT, exitOf, Failure, NoAnswer } from "./failure.ts";
import { COMMAND, PACKAGE, SITE, VERSION } from "./pkg.ts";
import { readSession } from "./store.ts";

export const SIGN_IN_WAYS: readonly string[] = [
  "Ways to sign in:",
  "  ROLLIE_KEY=<your key>      a key you made in Rollie, set in the environment",
  `  ${COMMAND} login               your person approves this machine in Rollie`,
  `  ${COMMAND} login --wallet      an agent's own wallet, its key in ROLLIE_WALLET_KEY or --key-file`,
];

/** Where calls go: Rollie, or the https address named on this call. */
export function baseOf(g: Globals): string {
  if (g.baseUrl === undefined) return SITE;
  let u: URL;
  try {
    u = new URL(g.baseUrl);
  } catch {
    throw new Failure(EXIT.usage, "--base-url is not an address");
  }
  if (u.protocol !== "https:")
    throw new Failure(EXIT.usage, "--base-url has to be an https address");
  if (u.username !== "" || u.password !== "" || u.search !== "")
    throw new Failure(
      EXIT.usage,
      "--base-url takes no name, password or query",
    );
  return u.origin;
}

export interface Credential {
  /** Its name, for a person: never its value. */
  name: "ROLLIE_KEY" | "pairing" | "wallet";
  token: string;
}

/**
 * Whether ROLLIE_KEY is sent to this address: Rollie's own hosts, and the one
 * host ROLLIE_KEY_HOST names. An address on the command line is not enough: a
 * key can trade a live portfolio, and any text an agent reads can name an address.
 */
export function keyGoesTo(ctx: Context, base: string): boolean {
  const { host } = new URL(base);
  const own = new URL(SITE).host;
  return (
    host === own ||
    host.endsWith(`.${own}`) ||
    host === ctx.env.ROLLIE_KEY_HOST?.trim().toLowerCase()
  );
}

function savedCredential(ctx: Context, base: string): Credential | null {
  const s = readSession(ctx.home);
  if (s === null) return null;
  ctx.secrets.add(s.token);
  if (s.base !== base) return null;
  if (s.expires_at !== null && Date.parse(s.expires_at) <= ctx.now())
    return null;
  return { name: s.kind, token: s.token };
}

/** What would be sent to this address: the key, then the saved sign-in, then none. */
export function credentialFor(ctx: Context, base: string): Credential | null {
  const key = ctx.env.ROLLIE_KEY?.trim();
  if (key) {
    ctx.secrets.add(key);
    if (keyGoesTo(ctx, base)) return { name: "ROLLIE_KEY", token: key };
  }
  return savedCredential(ctx, base);
}

/** The credential a call carries. A key held back with nothing else to send ends the call. */
export function credentialOf(ctx: Context, base: string): Credential | null {
  const c = credentialFor(ctx, base);
  if (c === null && ctx.env.ROLLIE_KEY?.trim())
    throw new Failure(
      EXIT.auth,
      `ROLLIE_KEY is sent to ${new URL(SITE).host} only, so nothing was sent to ${new URL(base).host}.`,
      { more: ["ROLLIE_KEY_HOST=<host>  one more host the key is sent to"] },
    );
  return c;
}

export interface Call {
  method: string;
  /** From the address's root. */
  path: string;
  query?: Record<string, unknown>;
  body?: unknown;
  /** A write's key: the same one is sent again if no answer came. */
  idempotencyKey?: string;
  bearer?: string;
  headers?: Record<string, string>;
}

const text = (v: unknown) =>
  typeof v === "object" && v !== null ? JSON.stringify(v) : String(v);

export function requestOf(base: string, c: Call): HttpRequest {
  const url = new URL(`${base}${c.path}`);
  for (const [k, v] of Object.entries(c.query ?? {}))
    url.searchParams.set(k, text(v));
  const headers: Record<string, string> = {
    accept: "application/json, text/event-stream",
    "user-agent": `${PACKAGE}/${VERSION}`,
    ...c.headers,
  };
  if (c.bearer !== undefined) headers.authorization = `Bearer ${c.bearer}`;
  if (c.idempotencyKey !== undefined)
    headers["idempotency-key"] = c.idempotencyKey;
  const body = c.body === undefined ? undefined : JSON.stringify(c.body);
  if (body !== undefined) {
    headers["content-type"] = "application/json";
    headers["content-length"] = String(Buffer.byteLength(body));
  } else if (c.method !== "GET") headers["content-length"] = "0";
  return {
    method: c.method,
    url: url.href,
    headers,
    ...(body === undefined ? {} : { body }),
  };
}

/** One request. A read or a keyed write whose answer was lost is sent once more. */
export async function exchange(
  ctx: Context,
  base: string,
  c: Call,
): Promise<HttpAnswer> {
  const r = requestOf(base, c);
  const again = c.method === "GET" || c.idempotencyKey !== undefined;
  for (let tries = 0; ; tries++) {
    try {
      const a = await ctx.send(r);
      if (a.status >= 300 && a.status < 400)
        throw new Failure(
          EXIT.error,
          "The address answered with a redirect. The CLI follows none, so nothing was sent on.",
        );
      return a;
    } catch (e) {
      if (e instanceof Failure) throw e;
      if (again && tries === 0) continue;
      throw new NoAnswer(
        EXIT.error,
        `${new URL(base).host} did not answer: ${(e as Error).message}`,
      );
    }
  }
}

export function bodyOf(a: HttpAnswer): unknown {
  if (a.body.trim() === "") return null;
  try {
    return JSON.parse(a.body) as unknown;
  } catch {
    throw new Failure(EXIT.error, `The answer (${a.status}) was not JSON.`);
  }
}

interface ErrorBody {
  message?: string;
  cause?: string;
  next?: string;
  retry_after_s?: number;
}

/** A refusal in the server's own words, with how to go on. */
export function refusal(a: HttpAnswer, signedIn: boolean): Failure {
  let body: unknown = null;
  try {
    body = bodyOf(a);
  } catch {
    // A page, not an API answer: the status is all there is to say.
  }
  const e = ((body as { error?: ErrorBody } | null)?.error ?? {}) as ErrorBody;
  const more: string[] = [];
  if (typeof e.next === "string") more.push(e.next);
  if (typeof e.retry_after_s === "number")
    more.push(`It can be tried again in ${e.retry_after_s} s.`);
  if (a.status === 401 && !signedIn) more.push(...SIGN_IN_WAYS);
  else if (a.status === 401)
    more.push(
      `The sign-in was not accepted. ${COMMAND} doctor shows which one was sent.`,
    );
  return new Failure(
    e.cause === "limit" ? EXIT.limit : exitOf(a.status),
    e.message ?? `Rollie answered ${a.status}.`,
    {
      body: body ?? { error: { message: `Rollie answered ${a.status}.` } },
      more,
    },
  );
}

/** One call answered: its JSON, or the refusal thrown. */
export async function call(
  ctx: Context,
  base: string,
  c: Call,
): Promise<unknown> {
  const a = await exchange(ctx, base, c);
  if (a.status >= 400) throw refusal(a, c.bearer !== undefined);
  return bodyOf(a);
}

export const newKey = () => `cli-${randomUUID()}`;
