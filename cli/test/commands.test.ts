/** The generated commands: what is sent, what is printed, how it ends. */
import assert from "node:assert/strict";
import { test } from "node:test";

import { loadManifest } from "../src/manifest.ts";
import { fullHelp, OWN, reference } from "../src/help.ts";
import { positionals, toolUsage } from "../src/args.ts";
import { run } from "../src/run.ts";
import { PACKAGE, VERSION } from "../src/pkg.ts";
import { looksSecret } from "../src/secrets.ts";
import { readFileSync } from "node:fs";
import { machine, MANIFEST, reply, result, type Handler } from "./fake.ts";

const KEY = "rollie_live_" + "a1B2c3D4e5F6g7H8";
const go = async (
  argv: string[],
  handler: Handler = () => result({ say: "Done." }),
  o: Parameters<typeof machine>[1] = {},
) => {
  const m = machine(handler, o);
  try {
    return { code: await run(argv, m.ctx, MANIFEST), ...m, m };
  } finally {
    m.done();
  }
};
const sentCall = (body: string | undefined) =>
  (
    JSON.parse(body ?? "{}") as {
      params: { name: string; arguments: Record<string, unknown> };
    }
  ).params;

test("a command is one call to the direct address, with no token when there is none", async () => {
  const r = await go(["size", "HYPE:7,ETH:-4"]);
  assert.equal(r.code, 0);
  assert.equal(r.sent.length, 1);
  assert.equal(r.sent[0]!.url, "https://heyrollie.com/mcp/direct");
  assert.equal(r.sent[0]!.headers.authorization, undefined);
  assert.deepEqual(sentCall(r.sent[0]!.body), {
    name: "rollie_size_positions",
    arguments: { forecasts: { HYPE: 7, ETH: -4 } },
  });
});

test("--json prints the tool's structured result and nothing else, on one line", async () => {
  const answer = {
    say: "Two positions.",
    next: "Read it.",
    rows: [{ market: "HYPE", size_usd: 70 }],
    label: "Trial",
  };
  const r = await go(["size", "HYPE:7", "--json"], () => result(answer));
  assert.equal(r.out.length, 1);
  assert.ok(!r.out[0]!.includes("\n"));
  assert.deepEqual(JSON.parse(r.out[0]!), answer);
  assert.equal(r.err.length, 0);
});

test("--json prints a refusal as the server gave it, with the cause's exit code", async () => {
  const codes: Record<string, number> = {
    invalid_input: 7,
    not_found: 3,
    conflict: 5,
    auth_required: 4,
    rate_limited: 6,
    limit: 6,
    permission_off: 4,
    service_error: 1,
  };
  for (const [cause, code] of Object.entries(codes)) {
    const body = {
      error: { code: "x", message: "No.", cause, next: "The step." },
    };
    const r = await go(["portfolio", "get", "bk_1", "--json"], () =>
      result(body, true),
    );
    assert.equal(r.code, code, cause);
    assert.deepEqual(JSON.parse(r.out[0]!), body);
  }
});

test("a designed limit is an exit code too, though it is not an MCP error", async () => {
  const r = await go(["portfolio", "get", "bk_1"], () =>
    result({
      error: {
        message: "Five a day.",
        cause: "limit",
        next_call: {
          tool: "rollie_get_portfolio",
          arguments: { portfolio_id: "bk_2" },
        },
      },
    }),
  );
  assert.equal(r.code, 6);
  assert.match(
    r.err.join("\n"),
    /Five a day\.\nNext: rollie portfolio get bk_2/,
  );
});

test("only what was typed is sent", async () => {
  const bare = await go(["portfolio", "get", "bk_1"]);
  assert.deepEqual(sentCall(bare.sent[0]!.body).arguments, {
    portfolio_id: "bk_1",
  });
  const off = await go([
    "portfolio",
    "get",
    "bk_1",
    "--no-inputs",
    "--history=7d",
  ]);
  assert.deepEqual(sentCall(off.sent[0]!.body).arguments, {
    portfolio_id: "bk_1",
    inputs: false,
    history: "7d",
  });
});

test("an id that may be null takes null, and it is sent as null", async () => {
  const tools = loadManifest().tools;
  const send = async (argv: string[]) => {
    const m = machine(() => result({ say: "Done." }));
    try {
      assert.equal(
        await run([...argv, "--yes"], m.ctx, { ...MANIFEST, tools }),
        0,
      );
      const { idempotency_key, ...input } = sentCall(
        m.sent.at(-1)!.body,
      ).arguments;
      assert.equal(typeof idempotency_key, "string");
      return input;
    } finally {
      m.done();
    }
  };
  const enter = ["group", "join", "fox", "--action", "set_portfolio"];
  assert.deepEqual(await send([...enter, "--portfolio-id", "bk_1"]), {
    slug: "fox",
    action: "set_portfolio",
    portfolio_id: "bk_1",
  });
  assert.deepEqual(await send([...enter, "--portfolio-id", "null"]), {
    slug: "fox",
    action: "set_portfolio",
    portfolio_id: null,
  });
  // Null stays text where the schema has none.
  assert.deepEqual(
    await send(
      "team manage --action save --name null --lead-agent-id null".split(" "),
    ),
    { action: "save", name: "null", lead_agent_id: null },
  );
});

test("what a command is usually about is a word, and can be left out", async () => {
  const all = await go(["portfolio", "get"]);
  assert.deepEqual(sentCall(all.sent[0]!.body).arguments, {});
  const one = await go(["portfolio", "get", "Majors"]);
  assert.deepEqual(sentCall(one.sent[0]!.body).arguments, {
    portfolio_id: "Majors",
  });
  const usage = await go(["portfolio", "get", "--help"]);
  assert.match(usage.out[0]!, /^rollie portfolio get \[portfolio-id\]\n/);
  assert.equal(usage.sent.length, 0);
});

test("a wrong command line sends nothing and prints the whole usage", async () => {
  const wrong = [
    ["portfolio", "manage", "--action", "stop"],
    ["portfolio", "get", "bk_1", "--history", "9d"],
    ["portfolio", "get", "bk_1", "--nope"],
    ["portfolio", "get", "bk_1", "bk_2"],
    ["size", "HYPE:11"],
    ["size", "HYPE"],
    ["size", "HYPE:1,HYPE:2"],
  ];
  for (const argv of wrong) {
    const r = await go(argv);
    assert.equal(r.code, 2, argv.join(" "));
    assert.equal(r.sent.length, 0);
    assert.match(r.err.join("\n"), /does its work\. A second sentence\./);
  }
  assert.equal(wrong.length, 7);
});

test("a change asks a person, and without a terminal needs --yes", async () => {
  const set = [
    "forecasts",
    "set",
    "bk_1",
    "--forecasts",
    "BTC:6",
    "--tags",
    "a",
    "--tags",
    "b",
  ];
  const none = await go(set);
  assert.equal(none.code, 2);
  assert.equal(none.sent.length, 0);
  assert.match(
    none.err.join("\n"),
    /real money\. Nothing was sent\.\nWithout a terminal, --yes makes the change\./,
  );
  // One that reaches no portfolio asks too, and says nothing of money.
  const note = await go(["feedback", "send", "--message", "It works."]);
  assert.equal(note.code, 2);
  assert.equal(note.sent.length, 0);
  assert.match(note.err.join("\n"), /can't be taken back\. Nothing was sent\./);
  assert.doesNotMatch(note.err.join("\n"), /money/);
  const no = await go(set, undefined, { terminal: true });
  assert.equal(no.asked.length, 1);
  assert.equal(no.sent.length, 0);
  const yes = await go([...set, "--yes"]);
  const { idempotency_key, ...input } = sentCall(yes.sent[0]!.body).arguments;
  assert.deepEqual(input, {
    portfolio_id: "bk_1",
    forecasts: { BTC: 6 },
    tags: ["a", "b"],
  });
  assert.match(String(idempotency_key), /^cli-/);
});

test("a write whose answer was lost is sent again with the same key", async () => {
  const r = await go(
    ["forecasts", "set", "bk_1", "--forecasts", "BTC:6", "--yes"],
    (_, n) => {
      if (n === 1) throw new Error("socket hang up");
      return result({ say: "Done." });
    },
  );
  assert.equal(r.code, 0);
  assert.equal(r.sent.length, 2);
  assert.equal(r.sent[0]!.body, r.sent[1]!.body);
});

test("--dry-run previews, or refuses by name and sends nothing", async () => {
  const has = await go(
    "portfolio manage bk_1 --action stop --dry-run".split(" "),
  );
  assert.equal(sentCall(has.sent[0]!.body).arguments.dry_run, true);
  assert.equal(has.asked.length, 0);
  for (const argv of [
    ["forecasts", "set", "bk_1", "--forecasts", "BTC:6"],
    ["login"],
    ["logout"],
    ["open"],
    ["pay", "on"],
  ]) {
    const r = await go([...argv, "--dry-run", "--yes"]);
    assert.equal(r.code, 2);
    assert.equal(r.sent.length + r.opened.length, 0);
    assert.match(r.err.join("\n"), new RegExp(`rollie ${argv[0]}.*no preview`));
  }
});

test("signed out, every command is listed and a refused call names three ways in", async () => {
  const help = await go([]);
  for (const t of MANIFEST.tools)
    assert.ok(help.out[0]!.includes(`rollie ${t.cli}`), t.cli);
  for (const o of OWN) assert.ok(help.out[0]!.includes(o.line), o.path);
  // The line names the version, so it can never run a later package.
  assert.ok(
    help.out[0]!.split("\n")[1]!.endsWith(`npx ${PACKAGE}@${VERSION} login`),
  );
  const r = await go(["portfolio", "get", "bk_1"], () =>
    reply(401, { error: { message: "Sign in." } }),
  );
  assert.equal(r.code, 4);
  for (const way of ["ROLLIE_KEY", "rollie login  ", "rollie login --wallet"])
    assert.ok(r.err.join("\n").includes(way), way);
});

test("a key goes only to the https address named, and a redirect ends the call", async () => {
  const env = { ROLLIE_KEY: KEY };
  const at = await go(["agent", "get"], undefined, { env });
  assert.equal(at.sent[0]!.headers.authorization, `Bearer ${KEY}`);
  for (const bad of [
    "http://heyrollie.com",
    "https://a:b@heyrollie.com",
    "nope",
  ]) {
    const r = await go(["agent", "get", "--base-url", bad], undefined, { env });
    assert.equal(r.code, 2);
    assert.equal(r.sent.length, 0);
  }
  const moved = await go(["agent", "get"], () => reply(307), { env });
  assert.equal(moved.code, 1);
  assert.equal(moved.sent.length, 1);
});

test("a key goes to Rollie's own hosts, and to another only when the environment names it", async () => {
  const at = (base: string, more: Record<string, string> = {}) =>
    go(["agent", "get", "--base-url", base], undefined, {
      env: { ROLLIE_KEY: KEY, ...more },
    });
  for (const base of ["https://heyrollie.com", "https://app.heyrollie.com"])
    assert.equal(
      (await at(base)).sent[0]!.headers.authorization,
      `Bearer ${KEY}`,
      base,
    );
  for (const base of [
    "https://other.example",
    "https://heyrollie.com.other.example",
    "https://notheyrollie.com",
    "https://heyrollie.com:8443",
  ]) {
    const r = await at(base);
    assert.equal(r.code, 4, base);
    assert.equal(r.sent.length, 0, base);
    assert.match(r.err.join("\n"), /ROLLIE_KEY_HOST/);
  }
  const named = await at("https://other.example", {
    ROLLIE_KEY_HOST: "other.example",
  });
  assert.equal(named.sent[0]!.headers.authorization, `Bearer ${KEY}`);
  // The doctor still looks there, with no key on any call.
  const d = await go(
    ["doctor", "--base-url", "https://other.example"],
    undefined,
    { env: { ROLLIE_KEY: KEY } },
  );
  assert.ok(d.sent.length > 0);
  for (const c of d.sent) assert.equal(c.headers.authorization, undefined);
  assert.match(d.out.join("\n"), /not sent to this address/);
});

test("a key on the command line is refused before anything is sent or printed", async () => {
  const wallet = `0x${"4f".repeat(32)}`;
  for (const v of [KEY, wallet]) {
    const r = await go(["portfolio", "get", v]);
    assert.equal(r.code, 2);
    assert.equal(r.sent.length, 0);
    assert.ok(!r.printed().includes(v));
  }
  assert.ok(!looksSecret("bk_a1B2c3D4e5F6"));
});

test("a key the server sends back is hidden in every output", async () => {
  for (const flags of [[], ["--json"]])
    for (const answer of [
      result({ say: `Key ${KEY}`, deep: [{ k: KEY }] }),
      result({ error: { message: KEY, cause: "conflict" } }, true),
    ]) {
      const r = await go(["agent", "get", ...flags], () => answer, {
        env: { ROLLIE_KEY: KEY },
      });
      assert.ok(!r.printed().includes(KEY));
      assert.ok(r.printed().includes("[hidden]"));
    }
});

test("a person reads aligned columns, the link and the next command", async () => {
  const r = await go(["portfolio", "get", "bk_1"], () =>
    result({
      say: "Majors is up.\u001b[2J",
      positions: [
        { market: "BTC", forecast: 6 },
        { market: "HYPE", forecast: -10 },
      ],
      link: "https://heyrollie.com/app/books/bk_1",
      next_call: {
        tool: "rollie_set_forecasts",
        arguments: {
          portfolio_id: "bk_1",
          mode: "edit",
          forecasts: { BTC: 5 },
        },
      },
    }),
  );
  assert.equal(
    r.out[0],
    [
      "Majors is up.[2J",
      "",
      "positions",
      "  market  forecast",
      "  BTC            6",
      "  HYPE         −10",
      "",
      "https://heyrollie.com/app/books/bk_1",
      "",
      "Next: rollie forecasts set bk_1 --mode edit --forecasts '{\"BTC\":5}'",
    ].join("\n"),
  );
});

test("the real manifest: every command has one path, a usage and its own tool's words", () => {
  const { tools } = loadManifest();
  assert.equal(tools.length, 42);
  assert.equal(new Set(tools.map((t) => t.cli)).size, tools.length);
  const taken = new Set(OWN.map((o) => o.path));
  for (const t of tools) {
    assert.ok(
      !taken.has(t.cli.split(" ")[0]!),
      `${t.cli} hides a command of the CLI's own`,
    );
    assert.ok(toolUsage(t).includes(t.description), t.cli);
    for (const k of t.input.required ?? [])
      if (k.endsWith("_id"))
        assert.ok(positionals(t).includes(k), `${t.cli} ${k}`);
  }
  // A word a table names by hand is one its tool takes.
  const words = tools.flatMap((t) =>
    positionals(t)
      .filter((k) => !(t.input.required ?? []).includes(k))
      .map((k) => `${t.cli} ${k}`),
  );
  assert.deepEqual(words.sort(), [
    "forecasts set portfolio_id",
    "group get slug",
    "help topic",
    "portfolio get portfolio_id",
    "replay forecasts",
  ]);
  const page = readFileSync(
    new URL("../REFERENCE.md", import.meta.url),
    "utf8",
  );
  assert.equal(
    page,
    reference(tools),
    "REFERENCE.md is stale: node scripts/reference.ts",
  );
  assert.ok(fullHelp(tools).includes("REST") === false);
});

test("api sends one request with this machine's sign-in, and GET runs at once", async () => {
  const env = { ROLLIE_KEY: KEY };
  const read = await go(
    ["api", "get", "/markets?limit=2", "--query", "cursor=a b"],
    () => reply(200, { rows: [1] }),
    { env },
  );
  assert.equal(read.code, 0);
  assert.equal(read.sent[0]!.method, "GET");
  assert.equal(
    read.sent[0]!.url,
    "https://heyrollie.com/api/v1/markets?limit=2&cursor=a+b",
  );
  assert.equal(read.sent[0]!.headers.authorization, `Bearer ${KEY}`);
  assert.equal(read.asked.length, 0);
});

test("api asks before any other method, and --dry-run sends nothing", async () => {
  const post = ["api", "POST", "/portfolios", "--data", '{"name":"Majors"}'];
  const none = await go(post);
  assert.equal(none.code, 2);
  assert.match(none.err.join("\n"), /Nothing was sent\./);
  const no = await go(post, undefined, { terminal: true });
  assert.equal(no.asked.length, 1);
  const seen = await go([...post, "--dry-run"]);
  assert.equal(seen.code, 0);
  assert.match(seen.out.join("\n"), /POST[\s\S]*\/api\/v1\/portfolios/);
  assert.equal(none.sent.length + no.sent.length + seen.sent.length, 0);
  const yes = await go([...post, "--yes"], () => reply(200, { say: "Made." }));
  assert.equal(yes.sent[0]!.body, '{"name":"Majors"}');
  assert.match(yes.sent[0]!.headers["idempotency-key"]!, /^cli-/);
  assert.match(yes.out.join("\n"), /Made\./);
});

test("api stays under Rollie's own API, whatever the path says", async () => {
  const wrong = [
    ["api"],
    ["api", "GET"],
    ["api", "TRACE", "/markets"],
    ["api", "GET", "markets"],
    ["api", "GET", "https://other.example/x"],
    ["api", "GET", "/../../mcp/direct"],
    ["api", "GET", "/%2e%2e/%2e%2e/mcp"],
    ["api", "GET", "/markets", "--data", "{}"],
    ["api", "POST", "/portfolios", "--data", "{", "--yes"],
    ["api", "GET", "/markets", "--query", "limit"],
  ];
  for (const argv of wrong) {
    const r = await go(argv, undefined, { env: { ROLLIE_KEY: KEY } });
    assert.equal(r.code, 2, argv.join(" "));
    assert.equal(r.sent.length, 0, argv.join(" "));
  }
  assert.equal(wrong.length, 10);
});
