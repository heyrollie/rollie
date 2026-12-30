/** Help, built from the manifest and the hand-written commands. */
import { toolUsage, usualCall } from "./args.ts";
import { SIGN_IN_WAYS } from "./api.ts";
import { EXIT } from "./failure.ts";
import type { Tool } from "./manifest.ts";
import { COMMAND, PACKAGE, VERSION } from "./pkg.ts";

export interface Own {
  path: string;
  line: string;
  /** Every form of the command, one a line. */
  calls: readonly string[];
  notes?: readonly string[];
}

export const OWN: readonly Own[] = [
  {
    path: "login",
    line: "Sign this machine in. Your person approves it in Rollie, or an agent's wallet signs.",
    calls: [
      `${COMMAND} login [--name <text>]`,
      `${COMMAND} login --wallet [--key-file <file>]`,
    ],
    notes: [
      "The wallet's key is read from ROLLIE_WALLET_KEY or --key-file. It is used to sign and is not saved.",
      "The sign-in is kept in ~/.rollie, readable by you only. A wallet's lasts one hour.",
    ],
  },
  {
    path: "logout",
    line: "End this machine's sign-in at Rollie, then remove it from here.",
    calls: [`${COMMAND} logout`],
  },
  {
    path: "whoami",
    line: "Who this machine is signed in as, and what it can do.",
    calls: [`${COMMAND} whoami`],
    notes: ["It never signs and never pays."],
  },
  {
    path: "doctor",
    line: "What works here: this Node, Rollie's address, and the sign-ins found.",
    calls: [`${COMMAND} doctor`],
    notes: [
      "It needs no sign-in, never signs, never pays, and names a sign-in without its value.",
    ],
  },
  {
    path: "open",
    line: "Open Rollie, a portfolio or one of Rollie's links in your browser.",
    calls: [
      `${COMMAND} open`,
      `${COMMAND} open <portfolio-id>`,
      `${COMMAND} open <link>`,
    ],
  },
  {
    path: "pay",
    line: "What an agent's own wallet can pay for, and paying for it.",
    calls: [
      `${COMMAND} pay`,
      `${COMMAND} pay portfolio "HYPE:7,ETH:-4" --name <text> [--visibility <public|private>]`,
      `${COMMAND} pay portfolio --blend '<json>' --name <text> [--visibility <public|private>]`,
      `${COMMAND} pay renew <portfolio-id>`,
      `${COMMAND} pay call <path> ['<json>']`,
      `${COMMAND} pay on | off`,
    ],
    notes: [
      "The price is printed first, and a person at a terminal is asked. The address to pay is checked against Rollie's price list. Real money is paid only at heyrollie.com, whatever --base-url says.",
      "--pay pays without asking. It works after a person has run `rollie pay on` at a terminal here.",
      "--max-pay <dollars> is the most one call may pay. $2 when absent.",
      "--dry-run prints the price and pays nothing.",
      "`pay call` takes a path from the list and, where the route has a body, its JSON.",
      "`pay portfolio --blend` takes a mix as `rollie portfolio new` does. A public portfolio shows its forecasts and percent to anyone, and never its size. Private when --visibility is absent.",
    ],
  },
  {
    path: "api",
    line: "Send one request to Rollie's API, for what no command here covers.",
    calls: [
      `${COMMAND} api GET <path> [--query <name>=<value>]`,
      `${COMMAND} api <POST|PUT|PATCH|DELETE> <path> [--data '<json>']`,
    ],
    notes: [
      "The path starts after /api/v1, as in `rollie api GET /markets`. The request carries this machine's sign-in and goes nowhere else.",
      "GET runs at once. Any other method asks first, or takes --yes.",
      "--dry-run prints the request and sends nothing. --query repeats.",
      "The routes are in https://heyrollie.com/agent.md.",
    ],
  },
];

const firstSentence = (s: string) => /^.*?[.!?](?=\s|$)/s.exec(s)?.[0] ?? s;
const oneLine = (s: string) => firstSentence(s).replace(/\s+/g, " ").trim();

const GLOBAL = [
  "Every command takes:",
  "  --json              the result as one line of JSON",
  "  --dry-run           the preview, for a command that has one; any other refuses",
  "  --yes               makes the change without asking; on a live portfolio it trades real money",
  "  --base-url <https>  another Rollie address, for this call",
  "  --help              this command's whole usage",
];
export const EXITS = `Exit codes: ${EXIT.ok} done, ${EXIT.error} error, ${EXIT.usage} usage, ${EXIT.notFound} not found, ${EXIT.auth} sign-in or permission, ${EXIT.conflict} conflict, ${EXIT.limit} limit, ${EXIT.validation} not valid.`;

const card = (call: string, line: string) => [`  ${call}`, `      ${line}`];

export function fullHelp(tools: readonly Tool[]): string {
  const out = [
    "Rollie: rate markets from −10 very bearish to +10 very bullish, 0 none. Rollie sizes the positions, holds them and rebalances the portfolio.",
    `Start with a sign-in your person approves: npx ${PACKAGE}@${VERSION} login`,
    "",
  ];
  for (const o of OWN) out.push(...card(o.calls[0]!, o.line));
  out.push("");
  for (const t of tools)
    out.push(...card(usualCall(t), oneLine(t.description)));
  return [...out, "", ...GLOBAL, "", ...SIGN_IN_WAYS, "", EXITS].join("\n");
}

export const ownUsage = (o: Own) =>
  [...o.calls, "", o.line, ...(o.notes ? ["", ...o.notes] : [])].join("\n");

export function groupHelp(group: string, tools: readonly Tool[]): string {
  const mine = tools.filter((t) => t.cli.split(" ")[0] === group);
  return [
    `${COMMAND} ${group}`,
    "",
    ...mine.flatMap((t) => card(usualCall(t), oneLine(t.description))),
  ].join("\n");
}

/** REFERENCE.md: every command's whole usage, from the same functions. */
export function reference(tools: readonly Tool[]): string {
  const part = (path: string, body: string) =>
    [`## ${COMMAND} ${path}`, "", "```text", body, "```", ""].join("\n");
  return [
    "# Command reference",
    "",
    "Written by `node scripts/reference.ts` from the tool manifest. Do not edit it by hand.",
    "",
    "```text",
    [...GLOBAL, "", ...SIGN_IN_WAYS, "", EXITS].join("\n"),
    "```",
    "",
    ...OWN.map((o) => part(o.path, ownUsage(o))),
    ...tools.map((t) => part(t.cli, toolUsage(t))),
  ].join("\n");
}
