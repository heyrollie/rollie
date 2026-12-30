/** The hand-written commands. */
import type { Globals } from "./args.ts";
import { value, forecastsOf } from "./args.ts";
import {
  call,
  credentialFor,
  credentialOf,
  keyGoesTo,
  exchange,
  newKey,
  SIGN_IN_WAYS,
  type Credential,
} from "./api.ts";
import type { Context } from "./context.ts";
import { EXIT, Failure, NoAnswer, usage } from "./failure.ts";
import type { Tool } from "./manifest.ts";
import { callTool, isAnswer, served, type Answer } from "./mcp.ts";
import { catalog, isRoute, paidCall } from "./pay.ts";
import { API, COMMAND, SITE } from "./pkg.ts";
import { walletFrom } from "./sign.ts";
import {
  clearSession,
  payingOn,
  readSession,
  setPaying,
  writeSession,
} from "./store.ts";

export interface Run {
  ctx: Context;
  g: Globals;
  base: string;
  tools: readonly Tool[];
  args: readonly string[];
}

const PAIRING = `${API}/agents/pairing-requests`;
const CLAIM_STATUS = `${API}/agents/claim-status`;
/** Ends the one credential it is called with. */
export const SIGN_OUT = `${API}/agents/sign-out`;
const POLL_MS = 3_000;

const str = (o: Answer, k: string, what: string): string => {
  const v = o[k];
  if (typeof v !== "string" || v === "")
    throw new Failure(EXIT.error, `${what} came back without its ${k}.`);
  return v;
};
const answer = (v: unknown, what: string): Answer => {
  if (!isAnswer(v)) throw new Failure(EXIT.error, `${what} came back empty.`);
  return v;
};
const noWords = (args: readonly string[]) => {
  if (args.length > 0)
    throw usage(`"${args[0]}" is not something this command takes`);
};
const noPreview = (g: Globals, name: string) => {
  if (g.dryRun)
    throw usage(`${COMMAND} ${name} has no preview, so --dry-run did nothing`);
};

/** `--flag value`, taken out of the words. */
function takeFlag(args: string[], flag: string): string | undefined {
  const i = args.findIndex((a) => a === flag || a.startsWith(`${flag}=`));
  if (i < 0) return undefined;
  const joined = args[i]!.startsWith(`${flag}=`);
  const v = joined ? args[i]!.slice(flag.length + 1) : args[i + 1];
  if (v === undefined || v === "" || (!joined && v.startsWith("--")))
    throw usage(`${flag} needs a value`);
  args.splice(i, joined ? 1 : 2);
  return v;
}

function keyNote(ctx: Context): void {
  if (ctx.env.ROLLIE_KEY?.trim())
    ctx.err("ROLLIE_KEY is set here, and calls use it before this sign-in.");
}

export async function login(r: Run): Promise<Answer> {
  noPreview(r.g, "login");
  const args = [...r.args];
  const wallet = args.indexOf("--wallet");
  if (wallet >= 0) args.splice(wallet, 1);
  const name = takeFlag(args, "--name");
  noWords(args);
  return wallet >= 0 ? loginWallet(r) : loginPairing(r, name ?? "Rollie CLI");
}

async function loginPairing(r: Run, name: string): Promise<Answer> {
  const { ctx, base } = r;
  const what = "The pairing request";
  const p = answer(
    await call(ctx, base, {
      method: "POST",
      path: PAIRING,
      body: { name },
      idempotencyKey: newKey(),
    }),
    what,
  );
  const secret = str(p, "secret", what);
  ctx.secrets.add(secret);
  const link = str(p, "link", what);
  if (link.includes(secret))
    throw new Failure(
      EXIT.error,
      "The pairing link held its secret, so it is not shown.",
    );
  const words = Array.isArray(p.words) ? p.words : [];
  if (words.length !== 2)
    throw new Failure(EXIT.error, `${what} came back without its words.`);
  const until = Date.parse(str(p, "expires_at", what));
  for (const line of [
    `Code   ${str(p, "code", what)}`,
    `Words  ${words.join(" ")}`,
    `Page   ${str(p, "page", what)}`,
    `Link   ${link}`,
    "",
    "Your person opens the link, or types the code on the page, then taps these two words.",
  ])
    ctx.err(line);
  while (ctx.now() < until) {
    await ctx.sleep(POLL_MS);
    let s: Answer;
    try {
      s = answer(
        await call(ctx, base, {
          method: "GET",
          path: CLAIM_STATUS,
          bearer: secret,
        }),
        "The answer",
      );
    } catch (e) {
      // No answer or a limit is not the person's answer: ask again.
      if (
        e instanceof NoAnswer ||
        (e instanceof Failure && e.exit === EXIT.limit)
      )
        continue;
      throw e;
    }
    if (s.state === "declined")
      throw new Failure(EXIT.auth, "It was declined in Rollie.");
    if (s.state === "expired") break;
    if (s.state !== "approved") continue;
    const token = str(s, "token", "The approval");
    ctx.secrets.add(token);
    const joined = isAnswer(s.account) ? s.account.name : undefined;
    const account =
      typeof joined === "string" ? joined : "your person's account";
    writeSession(ctx.home, {
      kind: "pairing",
      token,
      base,
      account,
      expires_at: null,
    });
    keyNote(ctx);
    return {
      say: `This machine is connected to ${account}.`,
      account,
      by: "pairing",
    };
  }
  throw new Failure(EXIT.auth, "The code ran out before it was approved.", {
    more: [`${COMMAND} login makes a new one.`],
  });
}

async function loginWallet(r: Run): Promise<Answer> {
  const { ctx, base } = r;
  const wallet = await walletFrom(ctx, r.g.keyFile);
  if (wallet === null)
    throw new Failure(EXIT.auth, "No wallet key was found.", {
      more: ["Set it in ROLLIE_WALLET_KEY, or pass --key-file <file>."],
    });
  const c = answer(
    await call(ctx, base, {
      method: "POST",
      path: `${API}/agents/wallet/challenge`,
      idempotencyKey: newKey(),
      body: { address: wallet.address, purpose: "sign-in" },
    }),
    "The text to sign",
  );
  const message = str(c, "message", "The text to sign");
  const lines = message.split("\n");
  // Only a sign-in to the address called, for this wallet, is ever signed.
  if (
    lines[0] !==
      `${new URL(base).host} wants you to sign in with your Ethereum account:` ||
    lines[1]?.toLowerCase() !== wallet.address.toLowerCase()
  )
    throw new Failure(
      EXIT.error,
      "The text to sign is not a sign-in to this address. Nothing was signed.",
    );
  const s = answer(
    await call(ctx, base, {
      method: "POST",
      path: `${API}/agents/wallet/session`,
      idempotencyKey: newKey(),
      body: {
        address: wallet.address,
        message,
        signature: await wallet.signMessage(message),
      },
    }),
    "The sign-in",
  );
  const token = str(s, "token", "The sign-in");
  ctx.secrets.add(token);
  const expires_at = str(s, "expires_at", "The sign-in");
  writeSession(ctx.home, {
    kind: "wallet",
    token,
    base,
    account: wallet.address,
    expires_at,
  });
  keyNote(ctx);
  return {
    say: `Signed in as the wallet ${wallet.address} until ${expires_at}.`,
    account: wallet.address,
    by: "wallet",
    expires_at,
  };
}

export async function logout(r: Run): Promise<Answer> {
  noPreview(r.g, "logout");
  noWords(r.args);
  const { ctx } = r;
  const s = readSession(ctx.home);
  if (s === null) return { say: "No sign-in is saved here.", ended: false };
  ctx.secrets.add(s.token);
  let ended = false;
  try {
    // To the address the sign-in was made at, and no other.
    const a = await exchange(ctx, s.base, {
      method: "POST",
      path: SIGN_OUT,
      idempotencyKey: newKey(),
      bearer: s.token,
    });
    ended = (a.status >= 200 && a.status < 300) || a.status === 401;
  } catch {
    // Said below: Rollie could not confirm.
  }
  clearSession(ctx.home);
  return ended
    ? {
        say: "Signed out. The sign-in has ended at Rollie and is gone from here.",
        ended,
      }
    : {
        say: "The sign-in is gone from here. Rollie did not confirm that it ended.",
        ended,
        next: "It ends for certain when the agent is disconnected in Rollie, under Agents.",
        link: `${s.base}/app/agents`,
      };
}

const signInName = (c: Credential) =>
  c.name === "ROLLIE_KEY" ? "ROLLIE_KEY" : `a saved ${c.name} sign-in`;

export async function whoami(r: Run): Promise<Answer> {
  noPreview(r.g, "whoami");
  noWords(r.args);
  const c = credentialOf(r.ctx, r.base);
  if (c === null)
    throw new Failure(EXIT.auth, "Not signed in.", { more: SIGN_IN_WAYS });
  const tool = r.tools.find((t) => t.name === "rollie_get_agent");
  if (tool === undefined) return { signed_in_by: signInName(c) };
  return {
    signed_in_by: signInName(c),
    ...(await callTool(r.ctx, r.base, r.tools, tool, {}, c.token)),
  };
}

export async function doctor(r: Run): Promise<Answer> {
  noPreview(r.g, "doctor");
  noWords(r.args);
  const { ctx, base, tools } = r;
  const c = credentialFor(ctx, base);
  const saved = readSession(ctx.home);
  let open: string[] | null = null;
  let why: string | null = null;
  try {
    open = await served(ctx, base, undefined);
  } catch (e) {
    why = (e as Error).message;
  }
  let accepted: boolean | null = null;
  if (c !== null && open !== null)
    try {
      await served(ctx, base, c.token);
      accepted = true;
    } catch (e) {
      if (e instanceof Failure && e.exit === EXIT.auth) accepted = false;
    }
  const found = [
    ...(ctx.env.ROLLIE_KEY?.trim()
      ? [
          `ROLLIE_KEY${keyGoesTo(ctx, base) ? "" : ", not sent to this address"}`,
        ]
      : []),
    ...(saved === null
      ? []
      : [
          `a saved ${saved.kind} sign-in${
            saved.base !== base
              ? ` for ${new URL(saved.base).host}`
              : saved.expires_at !== null &&
                  Date.parse(saved.expires_at) <= ctx.now()
                ? ", ended"
                : ""
          }`,
        ]),
    ...(ctx.env.ROLLIE_WALLET_KEY?.trim() ? ["ROLLIE_WALLET_KEY"] : []),
  ];
  const shortest =
    c !== null && accepted !== false
      ? null
      : ctx.env.ROLLIE_WALLET_KEY?.trim()
        ? `${COMMAND} login --wallet`
        : `${COMMAND} login`;
  return {
    node: ctx.nodeVersion,
    address: base,
    answers: open !== null,
    ...(why === null ? {} : { problem: why }),
    without_a_sign_in:
      open === null
        ? null
        : tools.filter((t) => open.includes(t.name)).map((t) => t.cli),
    sign_ins_found: found.length === 0 ? "none" : found,
    in_use: c === null ? "none" : signInName(c),
    accepted,
    pay_without_asking: payingOn(ctx.home),
    ...(shortest === null ? {} : { shortest_sign_in: shortest }),
  };
}

export function open(r: Run): Answer {
  noPreview(r.g, "open");
  const [what, ...rest] = r.args;
  noWords(rest);
  let link = r.base;
  if (what !== undefined && /^bk_[A-Za-z0-9]+$/.test(what))
    link = `${r.base}/app/books/${what}`;
  else if (what !== undefined) {
    let u: URL | null = null;
    try {
      u = new URL(what);
    } catch {
      // Not a link: refused below.
    }
    if (u === null || (u.origin !== r.base && u.origin !== SITE))
      throw usage("open takes a portfolio's id or one of Rollie's links");
    link = u.href;
  }
  r.ctx.openUrl(link);
  return { link };
}

export async function pay(r: Run): Promise<Answer> {
  const { ctx, g, base } = r;
  const [what, ...args] = r.args;
  if (what === undefined) {
    const c = await catalog(ctx, base);
    return {
      say: c.open
        ? "Paid from an agent's own wallet, in USDC."
        : "Paying by wallet is not open here.",
      items: c.items.map((i) => ({
        what: i.title,
        price: `$${i.price_usdc}`,
        per: i.per,
        about: i.line,
        path: i.path,
      })),
    };
  }
  if (what === "on" || what === "off") {
    noPreview(g, `pay ${what}`);
    noWords(args);
    if (what === "on") {
      if (!ctx.terminal)
        throw new Failure(
          EXIT.auth,
          "Paying is turned on by a person at a terminal. Nothing changed.",
        );
      if (
        !(await ctx.ask(
          "Let commands on this machine pay from the wallet with --pay, without asking?",
        ))
      )
        throw new Failure(EXIT.auth, "Nothing changed.");
    }
    setPaying(ctx.home, what === "on");
    return { say: `Paying with --pay is ${what} on this machine.` };
  }
  const words = [...args];
  const bearer = credentialOf(ctx, base)?.token;
  const send = async (
    path: string,
    body?: unknown,
    method = "POST",
    query: Record<string, string> = {},
  ) => {
    const out = await paidCall(ctx, g, base, {
      method,
      query,
      path,
      idempotencyKey: newKey(),
      ...(body === undefined ? {} : { body }),
      ...(bearer === undefined ? {} : { bearer }),
    });
    return out === null
      ? { say: "A preview: nothing was paid.", paid: false }
      : answer(out, "The answer");
  };
  if (what === "portfolio") {
    const name = takeFlag(words, "--name");
    const blend = takeFlag(words, "--blend");
    const visibility = takeFlag(words, "--visibility");
    const [forecasts, ...rest] = words;
    noWords(rest);
    if (name === undefined || (forecasts === undefined) === (blend === undefined))
      throw usage("pay portfolio needs --name, and its forecasts or --blend, one of them"); // prettier-ignore
    return send(`${API}/pay/portfolios`, {
      name,
      ...(forecasts === undefined ? {} : { forecasts: forecastsOf(forecasts) }),
      ...(blend === undefined
        ? {}
        : { blend: value("--blend", "blend", { type: "object" }, blend) }),
      ...(visibility === undefined
        ? {}
        : {
            visibility: value(
              "--visibility",
              "visibility",
              { enum: ["public", "private"] },
              visibility,
            ),
          }),
    });
  }
  if (what === "renew") {
    const [portfolio, ...rest] = words;
    noWords(rest);
    if (portfolio === undefined)
      throw usage("pay renew needs a portfolio's id");
    return send(`${API}/pay/portfolios/${encodeURIComponent(portfolio)}/renew`);
  }
  if (what === "call") {
    const [text, json, ...rest] = words;
    noWords(rest);
    if (text === undefined)
      throw usage("pay call needs a path from `rollie pay`");
    let body: unknown;
    try {
      if (json !== undefined) body = JSON.parse(json);
    } catch {
      throw usage("pay call takes the route's input as JSON");
    }
    const url = new URL(text, base);
    const { items } = await catalog(ctx, base);
    const item = items.find((i) => isRoute(i.path, url.pathname));
    if (url.origin !== base || item === undefined)
      throw usage("That path is not on the price list. `rollie pay` prints it");
    return send(
      url.pathname,
      body,
      item.method,
      Object.fromEntries(url.searchParams),
    );
  }
  throw usage(`there is no ${COMMAND} pay ${what}`);
}

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];

/**
 * One request to Rollie's API as it is written, for what no
 * command covers. It stays under /api/v1 at the address called, so a path
 * never takes the sign-in anywhere else.
 */
export async function api(r: Run): Promise<Answer> {
  const { ctx, g, base } = r;
  const words = [...r.args];
  const data = takeFlag(words, "--data");
  const query: Record<string, string> = {};
  for (let q; (q = takeFlag(words, "--query")) !== undefined; ) {
    const at = q.indexOf("=");
    if (at < 1) throw usage("--query takes name=value");
    query[q.slice(0, at)] = q.slice(at + 1);
  }
  const [sent, path, ...rest] = words;
  noWords(rest);
  const method = sent?.toUpperCase();
  if (method === undefined || !METHODS.includes(method))
    throw usage(`api takes a method first: ${METHODS.join(", ")}`);
  if (path === undefined || !path.startsWith("/"))
    throw usage("api needs a path that starts with /, as in /portfolios");
  const url = new URL(`${API}${path}`, base);
  if (url.origin !== base || !url.pathname.startsWith(`${API}/`))
    throw usage(`The path has to stay under ${API}`);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  let body: unknown;
  try {
    if (data !== undefined) body = JSON.parse(data);
  } catch {
    throw usage("--data takes JSON, and this does not read as JSON");
  }
  if (method === "GET" && body !== undefined)
    throw usage("GET takes no --data. --query adds to the address");
  if (g.dryRun)
    return {
      say: "A preview: nothing was sent.",
      method,
      address: url.href,
      ...(body === undefined ? {} : { body }),
    };
  if (method !== "GET" && !g.yes) {
    const says = `${method} ${url.href}: this can change what is there now. On a live portfolio it can trade real money.`;
    if (!ctx.terminal)
      throw new Failure(EXIT.usage, `${says} Nothing was sent.`, {
        more: ["Without a terminal, --yes sends it."],
      });
    if (!(await ctx.ask(`${says} Go on?`)))
      throw new Failure(EXIT.error, "Nothing was sent.");
  }
  const bearer = credentialOf(ctx, base)?.token;
  const out = await call(ctx, base, {
    method,
    path: `${url.pathname}${url.search}`,
    ...(body === undefined ? {} : { body }),
    ...(bearer === undefined ? {} : { bearer }),
    ...(method === "GET" ? {} : { idempotencyKey: newKey() }),
  });
  return isAnswer(out) ? out : { say: "Done.", answer: out };
}
