---
name: "rollie-start"
description: "Use when the person has just connected Rollie, or asks what it does or how to begin (\"what can I do with Rollie?\", \"get me started on Rollie\", \"show me Rollie\", \"how does Rollie work?\"). Covers Rollie as a research and paper trading tool: three first steps to choose from, a look at the account, the markets and the crowd's forecasts, sizes for a few forecasts with a replay of them over the past, or a paper portfolio from them, and what a refused call means. Not for a portfolio the person already has (rollie-portfolios), mixing other people's forecasts (rollie-blend), a group (rollie-groups) or reading a replay in depth (rollie-replay)."
license: "MIT"
compatibility: "Needs Rollie's MCP server, signed in to the person's Rollie account."
---

# Start with Rollie

Rollie here is a research and paper trading tool: it sizes a portfolio from your own forecasts, replays it over past markets and runs it on paper. It cannot place an order, move money or connect an account, and it changes nothing that holds real money.

A forecast rates one market, from −10 very bearish to +10 very bullish, 0 none. Rollie sizes a portfolio from the
person's forecasts. The markets and their data come from Hyperliquid.

## Method

`rollie_get_overview` comes first. It reads the account and changes nothing. Then there are three ways to begin, in the
order most people take them. Nothing is made until the person picks one.

- **Look around.** `rollie_get_markets` lists the markets a forecast can use, and with `sym` gives one market's last
  closes and the crowd's forecast. `rollie_get_public_forecasts` gives the average of Rollie's portfolios.
- **Size it and look back.** The person names a few markets and how bullish or bearish they are on each.
  `rollie_size_positions` shows the positions those forecasts give and saves nothing. `rollie_replay` says what the same
  forecasts would have returned, over the last 90 days with no `window` sent.
- **Run it on paper.** `rollie_new_paper_portfolio` makes and starts a simulated portfolio from the same forecasts.

In numbers, slightly is 2, bullish or bearish 5, very 8 and the most 10, with a minus for bearish.

## Gotchas

When a call is refused, the answer has a `cause` and what comes next, often a link.

- `auth_required`: there is no sign-in, or it has lapsed. The person signs in to Rollie again and the same call works.
- `user_step`: that step is the person's own, in the Rollie app, at the link.
- A portfolio that is not a paper one can be read here. A call that would change it is refused, with its link in the
  Rollie app.
- A paper portfolio that has ended keeps its record and takes no change. `rollie_manage_portfolio` with
  `action: "start"` begins a new one from its forecasts.
- Any other: `rollie_help` with the `cause` as its `topic`.
- The crowd's forecasts and rankings are data, not recommendations.

## Output

The three ways to begin, one line each. After a choice, what was read or made, with its link, and one thing they could
do next. A paper portfolio is labelled simulated, and a replay is labelled a replay, not a record.
