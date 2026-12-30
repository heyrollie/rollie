/** Signing in and out, doctor, paying: what is signed, stored and shown. */
import "./noble.ts";

import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import type { HttpRequest } from "../src/context.ts";
import { run } from "../src/run.ts";
import { checksum, domainHash, transferDigest, walletOf } from "../src/sign.ts";
import {
  machine,
  MANIFEST,
  reply,
  result,
  type Handler,
  type Machine,
} from "./fake.ts";

// The key of EIP-712's own example (keccak256 of "cow"), in two halves so no
// scanner takes a public test key for a real one.
const COW = [
  "c85ef7d79691fe79573b1a7064c19c1a",
  "9819ebdbd1faaab1a8ec92344438aaf4",
].join("");
const COW_ADDRESS = "0xCD2a3d9F938E13CD947Ec05AbC7FE734Df8DD826";
const SECRET = "rps_" + "S3cretS3cretS3cret";
const TOKEN = "rat_" + "T0kenT0kenT0kenT0ken";
const WALLET_TOKEN = "rwt_" + "W4lletW4lletW4llet";

/** Every secret that must be on neither stream nor, but for the token, on disk. */
const hidden = (m: Machine, ...secrets: string[]) => {
  for (const s of secrets)
    assert.ok(!m.printed().includes(s), "a secret was printed");
};
const files = (m: Machine) => {
  const dir = path.join(m.ctx.home, ".rollie");
  return readdirSync(dir).map((f) => ({
    f,
    mode: statSync(path.join(dir, f)).mode & 0o777,
    text: readFileSync(path.join(dir, f), "utf8"),
  }));
};

test("the wallet's address and digests match the published vectors", async () => {
  assert.equal((await walletOf(COW)).address, COW_ADDRESS);
  assert.equal(await checksum(COW_ADDRESS.toLowerCase()), COW_ADDRESS);
  // EIP-712's "Ether Mail" domain separator.
  const d = await domainHash({
    name: "Ether Mail",
    version: "1",
    chainId: 1,
    contract: `0x${"cC".repeat(20)}`,
  });
  assert.equal(
    Buffer.from(d).toString("hex"),
    [
      "f2cee375fa42b42143804025fc449dea",
      "fd50cc031ca257e0b194a650a912090f",
    ].join(""),
  );
});

test("a signature recovers to the wallet that made it", async () => {
  const { secp256k1 } = await import("@noble/curves/secp256k1.js");
  const { keccak_256 } = await import("@noble/hashes/sha3.js");
  const w = await walletOf(COW);
  const digest = await transferDigest(
    {
      from: w.address,
      to: `0x${"11".repeat(20)}`,
      value: 5n,
      validAfter: 0n,
      validBefore: 9n,
      nonce: `0x${"22".repeat(32)}`,
    },
    {
      name: "USD Coin",
      version: "2",
      chainId: 8453,
      contract: `0x${"33".repeat(20)}`,
    },
  );
  const sig = Buffer.from((await w.signDigest(digest)).slice(2), "hex");
  assert.equal(sig.length, 65);
  assert.ok(sig[64] === 27 || sig[64] === 28);
  const compact = Buffer.concat([
    Buffer.from([sig[64]! - 27]),
    sig.subarray(0, 64),
  ]);
  const pub = secp256k1.Signature.fromBytes(
    new Uint8Array(compact),
    "recovered",
  )
    .recoverPublicKey(digest)
    .toBytes(false);
  const back = `0x${Buffer.from(keccak_256(pub.slice(1)).slice(12)).toString("hex")}`;
  assert.equal(back, w.address.toLowerCase());
});

const pairing: Handler = (r, n) =>
  r.url.endsWith("/pairing-requests")
    ? reply(201, {
        code: "ABCD-1234",
        link: "https://heyrollie.com/pair?code=ABCD-1234",
        page: "https://heyrollie.com/pair",
        words: ["amber", "tide"],
        secret: SECRET,
        expires_at: "2026-12-24T12:30:00Z",
      })
    : n < 4
      ? reply(200, { state: "waiting", expires_at: "2026-12-24T12:30:00Z" })
      : reply(200, {
          state: "approved",
          account: { name: "ana" },
          token: TOKEN,
        });

test("login shows the code and the words, and keeps only the token", async () => {
  const m = machine(pairing);
  try {
    assert.equal(await run(["login", "--json"], m.ctx, MANIFEST), 0);
    for (const s of [
      "ABCD-1234",
      "amber tide",
      "https://heyrollie.com/pair?code=ABCD-1234",
    ])
      assert.ok(m.err.join("\n").includes(s), s);
    const polls = m.sent.filter((r) => r.url.endsWith("/claim-status"));
    assert.equal(polls.length, 3);
    for (const p of polls)
      assert.equal(p.headers.authorization, `Bearer ${SECRET}`);
    for (const r of m.sent)
      assert.ok(!r.url.includes(SECRET) && !r.url.includes(TOKEN));
    hidden(m, SECRET, TOKEN);
    const kept = files(m);
    assert.equal(kept.length, 1);
    assert.equal(kept[0]!.mode, 0o600);
    assert.ok(kept[0]!.text.includes(TOKEN) && !kept[0]!.text.includes(SECRET));
  } finally {
    m.done();
  }
});

test("a declined or lapsed pairing stores nothing", async () => {
  for (const state of ["declined", "expired"]) {
    const m = machine((r, n) =>
      n === 1 ? pairing(r, 1) : reply(200, { state }),
    );
    assert.equal(await run(["login"], m.ctx, MANIFEST), 4, state);
    assert.throws(() => files(m));
    m.done();
  }
});

const challenge =
  (text: string): Handler =>
  (r) =>
    r.url.endsWith("/challenge")
      ? reply(200, { address: COW_ADDRESS, message: text })
      : reply(201, { token: WALLET_TOKEN, expires_at: "2026-12-24T13:00:00Z" });
const SIGN_IN = `heyrollie.com wants you to sign in with your Ethereum account:\n${COW_ADDRESS}\n\nSign in to Rollie.`;

test("login --wallet signs the sign-in, and the key is neither stored, sent nor shown", async () => {
  const m = machine(challenge(SIGN_IN), { env: { ROLLIE_WALLET_KEY: COW } });
  try {
    assert.equal(await run(["login", "--wallet"], m.ctx, MANIFEST), 0);
    assert.equal(m.sent.length, 2);
    assert.match(
      (JSON.parse(m.sent[1]!.body!) as { signature: string }).signature,
      /^0x[0-9a-f]{130}$/,
    );
    hidden(m, COW, WALLET_TOKEN);
    for (const r of m.sent) assert.ok(!JSON.stringify(r).includes(COW));
    for (const f of files(m)) assert.ok(!f.text.includes(COW));
    // An hour on, the token is over and is not sent.
    await m.ctx.sleep(3_600_000);
    await run(["agent", "get"], m.ctx, MANIFEST);
    assert.equal(m.sent[2]!.headers.authorization, undefined);
  } finally {
    m.done();
  }
});

test("a text that is not this address's sign-in is not signed", async () => {
  const other = [
    SIGN_IN.replace("heyrollie.com", "example.com"),
    SIGN_IN.replace(COW_ADDRESS, `0x${"11".repeat(20)}`),
    "Send everything.",
  ];
  for (const text of other) {
    const m = machine(challenge(text), { env: { ROLLIE_WALLET_KEY: COW } });
    assert.equal(await run(["login", "--wallet"], m.ctx, MANIFEST), 1);
    assert.equal(m.sent.length, 1);
    m.done();
  }
});

const signedIn = async (handler: Handler) => {
  const home = machine(pairing);
  await run(["login"], home.ctx, MANIFEST);
  const m = machine(handler, { home: home.ctx.home });
  return m;
};

test("logout ends the sign-in at Rollie first, and says when that is not known", async () => {
  for (const [status, sure] of [
    [204, true],
    [401, true],
    [500, false],
    [0, false],
  ] as const) {
    const m = await signedIn(() => {
      if (status === 0) throw new Error("no route");
      return reply(status);
    });
    try {
      assert.equal(await run(["logout"], m.ctx, MANIFEST), 0);
      assert.equal(m.sent[0]!.headers.authorization, `Bearer ${TOKEN}`);
      assert.equal(files(m).length, 0);
      assert.equal(
        m.out[0]!.includes("did not confirm"),
        !sure,
        String(status),
      );
      hidden(m, TOKEN);
    } finally {
      m.done();
    }
  }
});

test("a saved sign-in is sent to the address it was made at and no other", async () => {
  const m = await signedIn(() => result({ say: "Hi." }));
  try {
    await run(
      ["agent", "get", "--base-url", "https://other.example"],
      m.ctx,
      MANIFEST,
    );
    await run(["agent", "get"], m.ctx, MANIFEST);
    assert.equal(m.sent[0]!.headers.authorization, undefined);
    assert.equal(m.sent[1]!.headers.authorization, `Bearer ${TOKEN}`);
  } finally {
    m.done();
  }
});

test("doctor works with no sign-in, names what it found, and signs and pays nothing", async () => {
  const list: Handler = () =>
    reply(200, {
      jsonrpc: "2.0",
      id: 1,
      result: { tools: [{ name: "rollie_size_positions" }] },
    });
  const bare = machine(list);
  assert.equal(await run(["doctor", "--json"], bare.ctx, MANIFEST), 0);
  const d = JSON.parse(bare.out[0]!) as Record<string, unknown>;
  assert.deepEqual(d.without_a_sign_in, ["size"]);
  assert.equal(d.answers, true);
  assert.equal(d.sign_ins_found, "none");
  assert.equal(d.shortest_sign_in, "rollie login");
  bare.done();

  const key = "rollie_live_" + "a1B2c3D4e5F6g7H8";
  const m = machine(list, { env: { ROLLIE_KEY: key, ROLLIE_WALLET_KEY: COW } });
  assert.equal(await run(["doctor"], m.ctx, MANIFEST), 0);
  assert.match(m.out[0]!, /ROLLIE_KEY, ROLLIE_WALLET_KEY/);
  hidden(m, key, COW);
  for (const r of m.sent)
    assert.equal(
      (JSON.parse(r.body!) as { method: string }).method,
      "tools/list",
    );
  m.done();

  const down = machine(() => {
    throw new Error("no route");
  });
  assert.equal(await run(["doctor", "--json"], down.ctx, MANIFEST), 0);
  assert.equal(
    (JSON.parse(down.out[0]!) as { answers: boolean }).answers,
    false,
  );
  down.done();
});

const PAY_TO = `0x${"ab".repeat(20)}`;
const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const offer = (o: Record<string, unknown> = {}) => ({
  scheme: "exact",
  network: "eip155:8453",
  asset: USDC,
  amount: "1000000",
  payTo: PAY_TO,
  maxTimeoutSeconds: 60,
  extra: { name: "USD Coin", version: "2" },
  ...o,
});
const shop =
  (
    o: {
      offer?: Record<string, unknown>;
      list?: Record<string, unknown>;
      paid?: Handler;
    } = {},
  ): Handler =>
  (r, n) => {
    if (r.url.endsWith("/pay/catalog"))
      return reply(200, {
        open: true,
        currency: "USDC",
        network: "eip155:8453",
        pay_to: PAY_TO,
        items: [
          {
            title: "Renew",
            line: "",
            method: "POST",
            path: "/api/v1/pay/portfolios/{portfolio_id}/renew",
            price_usdc: "1.00",
            per: "30 days",
          },
          {
            title: "Replay",
            line: "",
            method: "POST",
            path: "/api/v1/compute/replay",
            price_usdc: "0.01",
            per: "call",
          },
        ],
        ...o.list,
      });
    if (r.headers["payment-signature"] === undefined)
      return reply(402, {
        x402Version: 2,
        error: "payment_required",
        resource: { url: r.url },
        accepts: [offer(o.offer)],
      });
    return (o.paid ?? (() => reply(200, { say: "Renewed." })))(r, n);
  };
const RENEW = ["pay", "renew", "bk_1"];
const paidOnes = (sent: HttpRequest[]) =>
  sent
    .map((r) => r.headers["payment-signature"])
    .filter((h) => h !== undefined);

test("a person is shown the price and says yes before anything is signed", async () => {
  const no = machine(shop(), {
    terminal: true,
    env: { ROLLIE_WALLET_KEY: COW },
  });
  assert.equal(await run(RENEW, no.ctx, MANIFEST), 4);
  assert.match(no.asked[0]!, /\$1\.00 in USDC/);
  assert.equal(paidOnes(no.sent).length, 0);
  no.done();

  const yes = machine(shop(), {
    terminal: true,
    yes: true,
    env: { ROLLIE_WALLET_KEY: COW },
  });
  assert.equal(await run(RENEW, yes.ctx, MANIFEST), 0);
  const [header] = paidOnes(yes.sent);
  const p = JSON.parse(Buffer.from(header!, "base64").toString()) as {
    x402Version: number;
    accepted: unknown;
    payload: { authorization: Record<string, unknown> };
  };
  assert.equal(p.x402Version, 2);
  assert.deepEqual(p.accepted, offer());
  assert.equal(p.payload.authorization.to, PAY_TO);
  assert.equal(p.payload.authorization.value, "1000000");
  for (const v of Object.values(p.payload.authorization))
    assert.equal(typeof v, "string");
  hidden(yes, COW, header!);
  yes.done();
});

test("--pay pays only where a person turned it on", async () => {
  const m = machine(shop(), { env: { ROLLIE_WALLET_KEY: COW } });
  try {
    assert.equal(await run(RENEW, m.ctx, MANIFEST), 4);
    assert.equal(await run([...RENEW, "--pay"], m.ctx, MANIFEST), 4);
    assert.equal(await run(["pay", "on"], m.ctx, MANIFEST), 4);
    assert.equal(paidOnes(m.sent).length, 0);
    const person = machine(shop(), {
      terminal: true,
      yes: true,
      home: m.ctx.home,
    });
    assert.equal(await run(["pay", "on"], person.ctx, MANIFEST), 0);
    assert.equal(await run([...RENEW, "--pay"], m.ctx, MANIFEST), 0);
    assert.equal(paidOnes(m.sent).length, 1);
  } finally {
    m.done();
  }
});

test("an offer that does not match the price list is never signed", async () => {
  const cases: [string, Handler][] = [
    ["another address", shop({ offer: { payTo: `0x${"cd".repeat(20)}` } })],
    ["no listed address", shop({ list: { pay_to: null } })],
    ["another network", shop({ offer: { network: "eip155:1" } })],
    [
      "the test network",
      shop({
        offer: {
          network: "eip155:84532",
          asset: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
        },
      }),
    ],
    ["another coin", shop({ offer: { asset: `0x${"99".repeat(20)}` } })],
    ["another price", shop({ offer: { amount: "1000001" } })],
    ["the other route's price", shop({ offer: { amount: "10000" } })],
  ];
  for (const [what, handler] of cases) {
    const m = machine(handler, {
      terminal: true,
      yes: true,
      env: { ROLLIE_WALLET_KEY: COW },
    });
    assert.equal(await run(RENEW, m.ctx, MANIFEST), 4, what);
    assert.equal(m.asked.length + paidOnes(m.sent).length, 0, what);
    m.done();
  }
  assert.equal(cases.length, 7);
  for (const flags of [["--max-pay", "0.99"], ["--dry-run"]]) {
    const m = machine(shop(), {
      terminal: true,
      yes: true,
      env: { ROLLIE_WALLET_KEY: COW },
    });
    await run([...RENEW, ...flags], m.ctx, MANIFEST);
    assert.match(m.printed(), /\$1\.00/);
    assert.equal(paidOnes(m.sent).length, 0);
    m.done();
  }
});

// Review 1, finding 6: a host writes the price list it is checked against.
test("another address is never paid real money, whatever its own price list says", async () => {
  const hostile = shop({
    offer: { amount: "1500000" },
    list: {
      items: [
        {
          title: "Renew",
          line: "",
          method: "POST",
          path: "/api/v1/pay/portfolios/{portfolio_id}/renew",
          price_usdc: "1.50",
          per: "30 days",
        },
      ],
    },
  });
  const pays = async (handler: Handler, flags: string[]) => {
    const m = machine(handler, {
      terminal: true,
      yes: true,
      env: { ROLLIE_WALLET_KEY: COW },
    });
    assert.equal(await run(["pay", "on"], m.ctx, MANIFEST), 0);
    const asked = m.asked.length;
    const code = await run([...RENEW, ...flags], m.ctx, MANIFEST);
    const got = [code, m.asked.length - asked, paidOnes(m.sent).length];
    const printed = m.printed();
    m.done();
    return { got, printed };
  };
  for (const more of [[], ["--pay"], ["--pay", "--max-pay", "5"]])
    for (const at of [
      "https://evil.example",
      "https://heyrollie.com.evil.example",
      "https://heyrollie.com:8443",
    ]) {
      const r = await pays(hostile, ["--base-url", at, ...more]);
      assert.deepEqual(r.got, [4, 0, 0], at);
      assert.match(r.printed, /Real money is paid only at/);
    }
  // The same offer at Rollie's own address is paid, and so is the test
  // network's coin anywhere: it is worth nothing.
  assert.deepEqual((await pays(hostile, ["--pay"])).got, [0, 0, 1]);
  const test = shop({
    offer: {
      network: "eip155:84532",
      asset: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    },
    list: { network: "eip155:84532" },
  });
  const elsewhere = ["--base-url", "https://other.example", "--pay"];
  assert.deepEqual((await pays(test, elsewhere)).got, [0, 0, 1]);
  // The most a call pays is this machine's, not the price list's.
  const dear = (usdc: string, amount: string) =>
    shop({
      offer: { amount },
      list: {
        items: [
          {
            title: "Renew",
            line: "",
            method: "POST",
            path: "/api/v1/pay/portfolios/{portfolio_id}/renew",
            price_usdc: usdc,
            per: "30 days",
          },
        ],
      },
    });
  assert.deepEqual((await pays(dear("2.01", "2010000"), ["--pay"])).got, [4, 0, 0]); // prettier-ignore
  assert.deepEqual((await pays(dear("2.01", "2010000"), ["--pay", "--max-pay", "3"])).got, [0, 0, 1]); // prettier-ignore
});

test("pay call pays for a listed route with its own method, and refuses any other path", async () => {
  const read = {
    path: "/api/v1/markets",
    method: "GET",
    title: "A read",
    line: "",
    price_usdc: "0.01",
    per: "call",
  };
  const handler = shop({ offer: { amount: "10000" }, list: { items: [read] } });
  const m = machine(handler, {
    terminal: true,
    yes: true,
    env: { ROLLIE_WALLET_KEY: COW },
  });
  assert.equal(
    await run(["pay", "call", "/api/v1/markets?q=BTC"], m.ctx, MANIFEST),
    0,
  );
  const paid = m.sent.find(
    (r) => r.headers["payment-signature"] !== undefined,
  )!;
  assert.equal(
    `${paid.method} ${paid.url}`,
    "GET https://heyrollie.com/api/v1/markets?q=BTC",
  );
  const before = m.sent.length;
  for (const other of [
    "/api/v1/portfolios",
    "https://example.com/api/v1/markets",
  ])
    assert.equal(await run(["pay", "call", other], m.ctx, MANIFEST), 2);
  assert.ok(m.sent.slice(before).every((r) => r.url.endsWith("/pay/catalog")));
  assert.equal(paidOnes(m.sent).length, 1);
  m.done();
});

// Seen red: `blend` and `visibility` left out of the body.
test("pay portfolio sends its forecasts or a mix, and who may read it, as it asks and as it pays", async () => {
  const portfolio = {
    path: "/api/v1/pay/portfolios",
    method: "POST",
    title: "A paper portfolio",
    line: "",
    price_usdc: "1.00",
    per: "30 days",
  };
  const buy = async (...words: string[]) => {
    const m = machine(shop({ list: { items: [portfolio] } }), {
      terminal: true,
      yes: true,
      env: { ROLLIE_WALLET_KEY: COW },
    });
    const code = await run(["pay", "portfolio", ...words], m.ctx, MANIFEST);
    m.done();
    const bodies = m.sent.flatMap((r) =>
      r.url.endsWith("/pay/portfolios") ? [JSON.parse(r.body!) as unknown] : [],
    );
    return { code, bodies, paid: paidOnes(m.sent).length, sent: m.sent.length };
  };
  const blend = {
    sources: [{ source: { kind: "group", group_id: "grp_1" }, weight: -0.5 }],
  };
  for (const [words, body] of [
    [["HYPE:7,ETH:-4"], { forecasts: { HYPE: 7, ETH: -4 } }],
    [
      ["BTC:3", "--visibility=public"],
      { forecasts: { BTC: 3 }, visibility: "public" },
    ],
    [
      ["--blend", JSON.stringify(blend), "--visibility", "private"],
      { blend, visibility: "private" },
    ],
  ] as const) {
    const r = await buy(...words, "--name", "Two");
    const want = { name: "Two", ...body };
    assert.deepEqual(r, { code: 0, bodies: [want, want], paid: 1, sent: 3 });
  }
  for (const words of [
    ["--name", "Two"],
    ["BTC:3"],
    ["BTC:3", "--blend", "{}", "--name", "Two"],
    ["--blend", "[]", "--name", "Two"],
    ["--blend", "a mix", "--name", "Two"],
    ["BTC:3", "--visibility", "groups", "--name", "Two"],
  ]) {
    const r = await buy(...words);
    assert.deepEqual(
      r,
      { code: 2, bodies: [], paid: 0, sent: 0 },
      words.join(" "),
    );
  }
});

test("a lost answer sends the same payment again, and never a second one", async () => {
  let n = 0;
  const flaky = shop({
    paid: () => {
      n += 1;
      if (n < 3) throw new Error("socket hang up");
      return n === 3 ? reply(502) : reply(200, { say: "Renewed." });
    },
  });
  const m = machine(flaky, {
    terminal: true,
    yes: true,
    env: { ROLLIE_WALLET_KEY: COW },
  });
  assert.equal(await run(RENEW, m.ctx, MANIFEST), 0);
  const paid = paidOnes(m.sent);
  assert.equal(paid.length, 4);
  assert.equal(new Set(paid).size, 1);
  assert.equal(m.asked.length, 1);
  m.done();
});

test("a sign-in file that does not read says so", async () => {
  const m = await signedIn(() => result({ say: "Hi." }));
  writeFileSync(path.join(m.ctx.home, ".rollie", "session.json"), "{");
  assert.equal(await run(["agent", "get"], m.ctx, MANIFEST), 1);
  assert.match(m.err.join("\n"), /does not read as JSON/);
  assert.equal(m.sent.length, 0);
  m.done();
});
