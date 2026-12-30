/**
 * `~/.rollie/`, mode 0600: one sign-in's token, and whether the
 * person turned paying on. Never a private key.
 */
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import { EXIT, Failure } from "./failure.ts";

export interface Session {
  kind: "pairing" | "wallet";
  token: string;
  /** The address it was made at. It is sent nowhere else. */
  base: string;
  /** The account it joined, or the wallet's address. */
  account: string;
  expires_at: string | null;
}

const dir = (home: string) => path.join(home, ".rollie");
const at = (home: string, name: string) => path.join(dir(home), name);

function read<T>(file: string): T | null {
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch {
    throw new Failure(
      EXIT.error,
      `${file} does not read as JSON. Delete it and sign in again.`,
    );
  }
}

function write(home: string, name: string, value: unknown): void {
  mkdirSync(dir(home), { recursive: true, mode: 0o700 });
  chmodSync(dir(home), 0o700);
  // Written beside and renamed, so the token is never in a wider-open file.
  const tmp = at(home, `${name}.${process.pid}.tmp`);
  writeFileSync(tmp, `${JSON.stringify(value)}\n`, { mode: 0o600 });
  chmodSync(tmp, 0o600);
  renameSync(tmp, at(home, name));
}

export const readSession = (home: string) =>
  read<Session>(at(home, "session.json"));
export const writeSession = (home: string, s: Session) =>
  write(home, "session.json", s);
export const clearSession = (home: string) =>
  rmSync(at(home, "session.json"), { force: true });

export const payingOn = (home: string): boolean =>
  read<{ on: boolean }>(at(home, "pay.json"))?.on === true;
export const setPaying = (home: string, on: boolean) =>
  write(home, "pay.json", { on });
