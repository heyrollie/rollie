/** One command line, start to end: find the command, run it, print it. */
import { parseInput, takeGlobals, toolUsage, type Globals } from "./args.ts";
import { baseOf, credentialOf, newKey } from "./api.ts";
import {
  api,
  doctor,
  login,
  logout,
  open,
  pay,
  whoami,
  type Run,
} from "./commands.ts";
import type { Context } from "./context.ts";
import { EXIT, Failure, usage } from "./failure.ts";
import { fullHelp, groupHelp, OWN, ownUsage } from "./help.ts";
import type { Manifest, Tool } from "./manifest.ts";
import { callTool, type Answer } from "./mcp.ts";
import { forPerson, plain } from "./output.ts";
import { COMMAND, VERSION } from "./pkg.ts";
import { looksSecret } from "./secrets.ts";

const RUN: Record<string, (r: Run) => Answer | Promise<Answer>> = {
  login,
  logout,
  whoami,
  doctor,
  open,
  pay,
  api,
};

/** The tools that can change a live portfolio, so can trade real money. */
export const TRADES: ReadonlySet<string> = new Set([
  "rollie_confirm_waiting",
  "rollie_connect_account",
  "rollie_copy_change",
  "rollie_manage_portfolio",
  "rollie_set_forecasts",
]);

/** The tool a command line starts with: its longest match. */
function toolOf(tools: readonly Tool[], words: readonly string[]) {
  let best: { tool: Tool; rest: string[] } | null = null;
  let size = 0;
  for (const tool of tools) {
    const path = tool.cli.split(" ");
    if (path.length > size && path.every((w, i) => words[i] === w)) {
      best = { tool, rest: words.slice(path.length) };
      size = path.length;
    }
  }
  return best;
}

async function runTool(
  r: Omit<Run, "args">,
  tool: Tool,
  args: readonly string[],
) {
  const { ctx, g, base } = r;
  const props = tool.input.properties ?? {};
  const input = parseInput(tool, args);
  if (g.dryRun) {
    if (!("dry_run" in props))
      throw usage(
        `${COMMAND} ${tool.cli} has no preview, so --dry-run did nothing`,
      );
    input.dry_run = true;
  }
  const { destructiveHint, title } = tool.annotations;
  if (destructiveHint && input.dry_run !== true && !g.yes) {
    const says = `${title}: ${
      TRADES.has(tool.name)
        ? "this changes what is there now. On a live portfolio it trades real money."
        : "this changes what is there now, or can't be taken back."
    }`;
    if (!ctx.terminal)
      throw new Failure(EXIT.usage, `${says} Nothing was sent.`, {
        more: ["Without a terminal, --yes makes the change."],
      });
    if (!(await ctx.ask(`${says} Go on?`)))
      throw new Failure(EXIT.error, "Nothing was sent.");
  }
  // The one field the CLI fills: with it, a write whose answer was lost is
  // sent again and lands once.
  if ("idempotency_key" in props) input.idempotency_key ??= newKey();
  return callTool(
    ctx,
    base,
    r.tools,
    tool,
    input,
    credentialOf(ctx, base)?.token,
  );
}

export async function run(
  argv: readonly string[],
  ctx: Context,
  manifest: Manifest,
): Promise<number> {
  const { tools } = manifest;
  let json = argv.includes("--json");
  let whole: string | null = null;
  const print = (s: string) => ctx.out(ctx.secrets.mask(s));
  try {
    if (argv.some(looksSecret))
      throw usage(
        "The command line holds what looks like a key, and other programs can read it there. A Rollie key is read from ROLLIE_KEY, a wallet key from ROLLIE_WALLET_KEY or --key-file.",
      );
    let g: Globals;
    let words: string[];
    ({ globals: g, rest: words } = takeGlobals(argv));
    json = g.json;
    const [first] = words;
    if (first === "--version") {
      print(VERSION);
      return EXIT.ok;
    }
    const hit = toolOf(tools, words);
    if (first === undefined || (first === "help" && hit === null)) {
      print(fullHelp(tools));
      return EXIT.ok;
    }
    const own = OWN.find((o) => o.path === first);
    const isGroup = tools.some((t) => t.cli.startsWith(`${first} `));
    whole = own
      ? ownUsage(own)
      : hit
        ? toolUsage(hit.tool)
        : isGroup
          ? groupHelp(first, tools)
          : null;
    if (
      whole !== null &&
      (g.help || (own === undefined && hit === null && words.length === 1))
    ) {
      print(whole);
      return EXIT.ok;
    }
    if (whole === null)
      throw usage(
        `There is no ${COMMAND} ${first}. ${COMMAND} alone lists every command.`,
      );
    if (own === undefined && hit === null)
      throw usage(`There is no ${COMMAND} ${words.slice(0, 2).join(" ")}`);
    const base = baseOf(g);
    const out = own
      ? await RUN[own.path]!({ ctx, g, base, tools, args: words.slice(1) })
      : await runTool({ ctx, g, base, tools }, hit!.tool, hit!.rest);
    print(json ? JSON.stringify(out) : forPerson(out, tools));
    return EXIT.ok;
  } catch (e) {
    const f =
      e instanceof Failure
        ? e
        : new Failure(EXIT.error, (e as Error).message || "It failed.");
    if (json)
      print(
        JSON.stringify(
          f.body ?? { error: { message: f.message, more: f.more } },
        ),
      );
    else {
      const lines = [f.message, ...f.more];
      if (f.exit === EXIT.usage && whole !== null) lines.push("", whole);
      ctx.err(ctx.secrets.mask(plain(lines.join("\n"))));
    }
    return f.exit;
  }
}
