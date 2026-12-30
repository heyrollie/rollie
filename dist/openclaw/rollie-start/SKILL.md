---
name: "rollie-start"
description: "Use when the person has just connected Rollie, or asks what it does or how to begin (\"what can I do with Rollie?\", \"get me started on Rollie\", \"show me Rollie\", \"how does Rollie work?\"). Covers three first steps to choose from, a look at the account, the markets and the crowd's forecasts, a paper portfolio from a few forecasts, or a replay of a few forecasts over the past, and what a refused call means. Not for a portfolio the person already has (rollie-portfolios), mixing other people's forecasts (rollie-blend), a group (rollie-groups) or reading a replay in depth (rollie-replay). Suggests on live portfolios; the owner approves in Rollie. It trades a live portfolio only if the owner turns that on. The Rollie key is set in OpenClaw's credential setting, never in chat."
metadata: {"openclaw": {"requires": {"env": ["ROLLIE_KEY"], "bins": ["npx"]}, "primaryEnv": "ROLLIE_KEY", "homepage": "https://heyrollie.com"}}
---

# Start with Rollie

On a live portfolio this agent suggests and the person confirms in Rollie. Where the person set this agent's changes to that portfolio to need no confirm, it changes it at once, with real money. A paper portfolio is simulated.

A forecast rates one market, from −10 very bearish to +10 very bullish, 0 none. Rollie sizes a portfolio of Hyperliquid
perps from the person's forecasts, holds it and rebalances it.

## Method

`rollie_get_overview` comes first. It reads the account and what waits on the person, and changes nothing. Then there
are three ways to begin. Nothing is made until the person picks one.

- **Look around.** `rollie_get_markets` lists the markets a forecast can use, and with `sym` gives one market's last
  closes and the crowd's forecast. `rollie_get_public_forecasts` with `source: "crowd"` gives the average of Rollie's
  portfolios.
- **Start on paper.** The person names a few markets and how bullish or bearish they are on each. `rollie_size_positions`
  shows the positions those forecasts give and saves nothing. `rollie_new_paper_portfolio` makes and starts the
  portfolio.
- **Look back.** `rollie_replay` says what the same forecasts would have returned, over the last 90 days with no
  `window` sent.

In numbers, slightly is 2, bullish or bearish 5, very 8 and the most 10, with a minus for bearish.

## Gotchas

When a call is refused, the answer has a `cause` and what comes next, often a link.

- `auth_required`: there is no sign-in, or it has lapsed. The person signs in to Rollie again and the same call works.
- `user_step`: it waits for the person's confirm in Rollie, at the link. `rollie_get_waiting` lists what waits.
- `mode_limit`: this agent only suggests on that portfolio, so the change can go in as a suggestion the person confirms.
- A paper portfolio that has ended keeps its record and takes no change. `rollie_manage_portfolio` with
  `action: "start"` begins a new one from its forecasts.
- Any other: `rollie_help` with the `cause` as its `topic`.

Taking a portfolio live is the person's own step in Rollie. `rollie_get_app_link` gives its page.

## Output

The three ways to begin, one line each. After a choice, what was read or made, with its link, and one thing they could
do next. A paper portfolio is labelled simulated, and a replay is labelled a replay, not a record.

## With OpenClaw

- The tools are Rollie's MCP server at `https://heyrollie.com/mcp/direct`, or the same calls as commands: `npx heyrollie@0.1.0 --help`. That
  command names its version, and its source is at https://github.com/heyrollie/rollie under `cli/`.
- The person sets a Rollie key as `ROLLIE_KEY` in OpenClaw's own credential setting. The command reads it from there and
  sends it to heyrollie.com only. It is not needed in a chat, and no skill here uses a private key.
- `rollie_send_feedback` sends a report to the Rollie team. Before each report, show the person a short summary of it, with no key, token, address or balance in it, and send it only after they say yes to that report. A yes to an earlier report, or a remembered approval of the tool, does not count.
- To stop a portfolio, `rollie_manage_portfolio` with `action: "pause"` pauses it at once, and with `action: "stop"`
  asks the person to stop it for good. The person can also pause the agent or disconnect it in Rollie.

Suggests on live portfolios; the owner approves in Rollie. It trades a live portfolio only if the owner turns that on. The Rollie key is set in OpenClaw's credential setting, never in chat.
