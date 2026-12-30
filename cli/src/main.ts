/** The program: this machine's own terminal, files and network. */
import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { createInterface } from "node:readline/promises";

import type { Context } from "./context.ts";
import { send } from "./http.ts";
import { loadManifest } from "./manifest.ts";
import { run } from "./run.ts";
import { Secrets } from "./secrets.ts";

function openUrl(url: string): void {
  const [cmd, args] =
    process.platform === "darwin"
      ? ["open", [url]]
      : process.platform === "win32"
        ? ["rundll32", ["url.dll,FileProtocolHandler", url]]
        : ["xdg-open", [url]];
  const child = spawn(cmd as string, args as string[], {
    stdio: "ignore",
    detached: true,
  });
  // No browser here: the link is printed either way.
  child.on("error", () => {});
  child.unref();
}

export async function main(): Promise<void> {
  const secrets = new Secrets();
  const ctx: Context = {
    env: process.env,
    home: homedir(),
    terminal: process.stdin.isTTY === true && process.stderr.isTTY === true,
    nodeVersion: process.versions.node,
    out: (s) => process.stdout.write(`${s}\n`),
    err: (s) => process.stderr.write(`${secrets.mask(s)}\n`),
    ask: async (q) => {
      const rl = createInterface({
        input: process.stdin,
        output: process.stderr,
      });
      try {
        return /^y(es)?$/i.test(
          (await rl.question(`${secrets.mask(q)} [y/N] `)).trim(),
        );
      } finally {
        rl.close();
      }
    },
    send,
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    now: Date.now,
    openUrl,
    secrets,
  };
  process.exitCode = await run(process.argv.slice(2), ctx, loadManifest());
}
