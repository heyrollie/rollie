/**
 * What a wallet key signs here, and nothing else: Rollie's sign-in message
 * (EIP-191) and one USDC payment (EIP-3009 over EIP-712). The curve code loads
 * only when something is signed.
 */
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

import type { Context } from "./context.ts";
import { EXIT, Failure } from "./failure.ts";

const curve = async () => {
  const [{ secp256k1 }, { keccak_256 }] = await Promise.all([
    import("@noble/curves/secp256k1.js"),
    import("@noble/hashes/sha3.js"),
  ]);
  return { secp256k1, keccak: (b: Uint8Array) => keccak_256(b) };
};

const utf8 = (s: string) => new Uint8Array(Buffer.from(s, "utf8"));
const hex = (b: Uint8Array) => Buffer.from(b).toString("hex");
const join = (...parts: Uint8Array[]) => new Uint8Array(Buffer.concat(parts));
const word = (n: bigint) =>
  new Uint8Array(Buffer.from(n.toString(16).padStart(64, "0"), "hex"));
const addressWord = (a: string) =>
  new Uint8Array(
    Buffer.from(a.slice(2).toLowerCase().padStart(64, "0"), "hex"),
  );

export interface Wallet {
  /** With its checksum, as a wallet shows it. */
  address: string;
  signMessage(text: string): Promise<string>;
  signDigest(digest: Uint8Array): Promise<string>;
}

/** The address with its EIP-55 checksum. */
export async function checksum(address: string): Promise<string> {
  const { keccak } = await curve();
  const low = address.slice(2).toLowerCase();
  const h = hex(keccak(utf8(low)));
  return `0x${[...low].map((c, i) => (parseInt(h[i]!, 16) >= 8 ? c.toUpperCase() : c)).join("")}`;
}

export async function walletOf(privateKey: string): Promise<Wallet> {
  const m = /^(?:0x)?([0-9a-fA-F]{64})$/.exec(privateKey.trim());
  if (m === null)
    throw new Failure(
      EXIT.usage,
      "The wallet key is not 64 hexadecimal characters.",
    );
  const { secp256k1, keccak } = await curve();
  const secret = new Uint8Array(Buffer.from(m[1]!, "hex"));
  const publicKey = secp256k1.getPublicKey(secret, false);
  const address = await checksum(
    `0x${hex(keccak(publicKey.slice(1)).slice(12))}`,
  );
  const signDigest = async (digest: Uint8Array) => {
    // `recovered` is the recovery bit, then r and s; Ethereum wants v last.
    const s = secp256k1.sign(digest, secret, {
      prehash: false,
      format: "recovered",
    });
    return `0x${hex(s.slice(1))}${(27 + s[0]!).toString(16)}`;
  };
  return {
    address,
    signDigest,
    signMessage: (text) => {
      const body = utf8(text);
      return signDigest(
        keccak(
          join(utf8(`\x19Ethereum Signed Message:\n${body.length}`), body),
        ),
      );
    },
  };
}

/** The key this run was given, by its setting or a file. It is never saved. */
export async function walletFrom(
  ctx: Context,
  keyFile: string | undefined,
): Promise<Wallet | null> {
  let key = ctx.env.ROLLIE_WALLET_KEY;
  if (keyFile !== undefined) {
    try {
      key = readFileSync(keyFile, "utf8");
    } catch {
      throw new Failure(EXIT.usage, `--key-file does not open: ${keyFile}`);
    }
  }
  if (key === undefined || key.trim() === "") return null;
  ctx.secrets.add(key.trim());
  ctx.secrets.add(key.trim().replace(/^0x/, ""));
  return walletOf(key);
}

export interface Transfer {
  from: string;
  to: string;
  value: bigint;
  validAfter: bigint;
  validBefore: bigint;
  /** 32 bytes, 0x-prefixed. */
  nonce: string;
}
export interface TokenDomain {
  name: string;
  version: string;
  chainId: number;
  contract: string;
}

const DOMAIN_TYPE =
  "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)";
const TRANSFER_TYPE =
  "TransferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)";

export async function domainHash(d: TokenDomain): Promise<Uint8Array> {
  const { keccak } = await curve();
  return keccak(
    join(
      keccak(utf8(DOMAIN_TYPE)),
      keccak(utf8(d.name)),
      keccak(utf8(d.version)),
      word(BigInt(d.chainId)),
      addressWord(d.contract),
    ),
  );
}

/** The EIP-712 digest of one payment. */
export async function transferDigest(
  t: Transfer,
  d: TokenDomain,
): Promise<Uint8Array> {
  const { keccak } = await curve();
  const body = keccak(
    join(
      keccak(utf8(TRANSFER_TYPE)),
      addressWord(t.from),
      addressWord(t.to),
      word(t.value),
      word(t.validAfter),
      word(t.validBefore),
      new Uint8Array(Buffer.from(t.nonce.slice(2), "hex")),
    ),
  );
  return keccak(join(new Uint8Array([0x19, 0x01]), await domainHash(d), body));
}

export const newNonce = () => `0x${randomBytes(32).toString("hex")}`;
