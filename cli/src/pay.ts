/**
 * Paying one 402 with an agent's own wallet.
 *
 *   where      real money only to heyrollie.com: any other address writes its
 *              own price list, so checking against that one proves nothing
 *   price      printed before anything is signed
 *   checks     the address, network, coin and price against the catalogue
 *   a yes      from a person at a terminal; without one, `--pay` on a machine
 *              whose owner turned paying on
 *   one payment  signed once; a lost answer sends the same one again
 */
import type { Globals } from "./args.ts";
import { bodyOf, call, exchange, refusal, type Call } from "./api.ts";
import type { Context, HttpAnswer } from "./context.ts";
import { EXIT, Failure, NoAnswer } from "./failure.ts";
import { API, COMMAND, SITE } from "./pkg.ts";
import {
  newNonce,
  transferDigest,
  walletFrom,
  type TokenDomain,
} from "./sign.ts";
import { payingOn } from "./store.ts";

/** USDC on the two networks Rollie is paid on, as the token's own contract signs. */
const USDC: Record<string, TokenDomain> = {
  "eip155:8453": {
    name: "USD Coin",
    version: "2",
    chainId: 8453,
    contract: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913",
  },
  "eip155:84532": {
    name: "USDC",
    version: "2",
    chainId: 84532,
    contract: "0x036cbd53842c5426634e7929541ec2318f3dcf7e",
  },
};
/** The test network: a signature for its coin moves no real money. */
const TEST_NETWORK = "eip155:84532";
/** The most one call pays when --max-pay is absent. No server can raise it. */
const MOST = 2_000_000n;
const SENDS = 3;

export interface CatalogItem {
  title: string;
  line: string;
  method: string;
  path: string;
  price_usdc: string;
  per: string;
}
export interface Catalog {
  open: boolean;
  network: string | null;
  pay_to: string | null;
  items: CatalogItem[];
}

export const catalog = async (ctx: Context, base: string) =>
  (await call(ctx, base, {
    method: "GET",
    path: `${API}/pay/catalog`,
  })) as Catalog;

interface Offer {
  scheme: string;
  network: string;
  asset: string;
  amount: string;
  payTo: string;
  maxTimeoutSeconds: number;
}

/** Dollars to USDC's smallest unit; null for anything that is not an amount. */
export function atomic(usd: string): bigint | null {
  const m = /^(\d+)(?:\.(\d{1,6}))?$/.exec(usd);
  return m === null
    ? null
    : BigInt(m[1]!) * 1_000_000n + BigInt((m[2] ?? "").padEnd(6, "0"));
}
export const dollars = (n: bigint) => {
  const s = n.toString().padStart(7, "0");
  const cents = s.slice(-6).replace(/0{1,4}$/, "");
  return `$${s.slice(0, -6)}.${cents}`;
};

const refuse = (message: string, more: string[] = []) =>
  new Failure(EXIT.auth, message, { more });

function offerOf(a: HttpAnswer): {
  offer: Offer;
  raw: unknown;
  challenge: Record<string, unknown>;
} {
  const challenge = bodyOf(a) as Record<string, unknown> | null;
  const accepts = challenge?.accepts;
  if (
    challenge?.x402Version !== 2 ||
    !Array.isArray(accepts) ||
    accepts.length !== 1
  )
    throw refuse(
      "The payment asked for is not one this command knows. Nothing was paid.",
    );
  const raw = accepts[0] as Offer;
  if (
    raw.scheme !== "exact" ||
    !/^\d+$/.test(raw.amount) ||
    !/^0x[0-9a-fA-F]{40}$/.test(raw.payTo)
  )
    throw refuse(
      "The payment asked for is not one this command knows. Nothing was paid.",
    );
  return { offer: raw, raw, challenge };
}

/** Whether a path the catalogue lists (`/pay/portfolios/{portfolio_id}/renew`) is this one. */
export const isRoute = (listed: string, path: string) =>
  new RegExp(
    `^${listed
      .split(/\{[^}]+\}/)
      .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("[^/]+")}$`,
  ).test(path);

/** Everything that has to agree before a signature. Returns the coin's domain. */
export function checkOffer(
  base: string,
  offer: Offer,
  c: Pick<Call, "method" | "path">,
  cat: Catalog,
  maxPay: string | undefined,
): TokenDomain {
  const amount = BigInt(offer.amount);
  const coin = USDC[offer.network];
  if (coin === undefined || offer.asset.toLowerCase() !== coin.contract)
    throw refuse(
      "The payment asked for is not in USDC on Base. Nothing was paid.",
    );
  if (base !== SITE && offer.network !== TEST_NETWORK)
    throw refuse(
      `Real money is paid only at ${SITE}, and this call goes to ${base}. Nothing was paid.`,
    );
  if (cat.network !== offer.network)
    throw refuse(
      "The network asked for is not the one Rollie's price list names. Nothing was paid.",
    );
  if (!cat.pay_to)
    throw refuse(
      "Rollie's price list names no address to pay, so this one cannot be checked. Nothing was paid.",
    );
  if (cat.pay_to.toLowerCase() !== offer.payTo.toLowerCase())
    throw refuse(
      "The address to pay is not the one Rollie's price list names. Nothing was paid.",
    );
  const listed = cat.items
    .filter((i) => i.method === c.method && isRoute(i.path, c.path))
    .map((i) => atomic(i.price_usdc));
  if (!listed.some((p) => p === amount))
    throw refuse(
      `${dollars(amount)} is not the price Rollie lists for this. Nothing was paid.`,
    );
  const most = maxPay === undefined ? MOST : atomic(maxPay);
  if (most === null)
    throw new Failure(EXIT.usage, "--max-pay takes dollars, such as 0.05");
  if (amount > most)
    throw refuse(
      `It costs ${dollars(amount)}, over the most this call may pay (${dollars(most)}). Nothing was paid.`,
    );
  return coin;
}

/** Pay a 402 and send the call again with the payment. Null after a dry run. */
async function payAndSend(
  ctx: Context,
  g: Globals,
  base: string,
  c: Call,
  first: HttpAnswer,
): Promise<HttpAnswer | null> {
  const { offer, raw, challenge } = offerOf(first);
  const coin = checkOffer(base, offer, c, await catalog(ctx, base), g.maxPay);
  const price = dollars(BigInt(offer.amount));
  const says = `This costs ${price} in USDC, paid once from your wallet.`;
  if (g.dryRun) {
    ctx.err(`${says} Nothing was paid.`);
    return null;
  }
  const wallet = await walletFrom(ctx, g.keyFile);
  if (wallet === null)
    throw refuse(says, [
      "To pay, set the wallet's key in ROLLIE_WALLET_KEY or pass --key-file.",
    ]);
  if (g.pay) {
    if (!payingOn(ctx.home))
      throw refuse(`${says} Paying with --pay is off on this machine.`, [
        `The person who set this machine up turns it on at a terminal: ${COMMAND} pay on`,
      ]);
  } else if (!ctx.terminal)
    throw refuse(says, ["Without a terminal, --pay pays it."]);
  else if (!(await ctx.ask(`${says} Pay from ${wallet.address}?`)))
    throw refuse("Nothing was paid.");
  ctx.err(`Paying ${price} from ${wallet.address}.`);

  const now = Math.floor(ctx.now() / 1000);
  const t = {
    from: wallet.address,
    to: offer.payTo,
    value: BigInt(offer.amount),
    validAfter: 0n,
    validBefore: BigInt(now + Math.min(offer.maxTimeoutSeconds || 60, 600)),
    nonce: newNonce(),
  };
  const signature = await wallet.signDigest(await transferDigest(t, coin));
  const header = Buffer.from(
    JSON.stringify({
      x402Version: 2,
      ...(challenge.resource === undefined
        ? {}
        : { resource: challenge.resource }),
      accepted: raw,
      payload: {
        signature,
        authorization: {
          from: t.from,
          to: t.to,
          value: String(t.value),
          validAfter: String(t.validAfter),
          validBefore: String(t.validBefore),
          nonce: t.nonce,
        },
      },
    }),
    "utf8",
  ).toString("base64");
  ctx.secrets.add(header);
  ctx.secrets.add(signature);

  const paid: Call = {
    ...c,
    headers: { ...c.headers, "payment-signature": header },
  };
  for (let i = 0; i < SENDS; i++) {
    if (i > 0) await ctx.sleep(2_000 * i);
    try {
      const a = await exchange(ctx, base, paid);
      if (a.status < 500) return a;
    } catch (e) {
      if (!(e instanceof NoAnswer)) throw e;
    }
  }
  throw new Failure(
    EXIT.error,
    "Rollie did not answer after the payment was sent.",
    {
      more: [
        "The same payment was sent each time, so it can go through once at most. It may have gone through.",
        `${COMMAND} portfolio list shows whether the portfolio is there.`,
      ],
    },
  );
}

/** One paid route, quoted, paid and answered. Null after a dry run. */
export async function paidCall(
  ctx: Context,
  g: Globals,
  base: string,
  c: Call,
): Promise<unknown> {
  let a = await exchange(ctx, base, c);
  if (a.status === 402) {
    const paid = await payAndSend(ctx, g, base, c, a);
    if (paid === null) return null;
    a = paid;
  }
  if (a.status >= 400) throw refusal(a, c.bearer !== undefined);
  return bodyOf(a);
}
