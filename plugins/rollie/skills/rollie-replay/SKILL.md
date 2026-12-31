---
name: "rollie-replay"
description: "Use when the person wants to research how forecasts, a mix or a portfolio would have done on Rollie, or how two portfolios compare (\"how would these forecasts have done on Rollie?\", \"would fading him have worked on Rollie?\", \"my Rollie portfolio from December, since then\", \"who thinks like me on Rollie?\", \"what made or lost it in my Rollie portfolio?\"). Covers replaying forecasts and mixes, replaying from a past date, comparing up to four lines, comparing two portfolios, position sizes and each market's part of a return. Not for a portfolio's own record (rollie-portfolios) or making the mix (rollie-blend)."
license: "MIT"
compatibility: "Needs Rollie's MCP server, signed in to the person's Rollie account."
---

# Quick answers from Rollie's replay

Rollie here is a research and paper trading tool: it sizes a portfolio from your own forecasts, replays it over past markets and runs it on paper. It cannot place an order, move money or connect an account, and it changes nothing that holds real money.

A replay runs a set of forecasts over past market data and answers in seconds. A forecast rates one market, from −10
very bearish to +10 very bullish, 0 none.

## Method

1. `rollie_replay` takes one of three. `forecasts` is a set of them. `blend` is a mix, a group, a team, a fade (a
   negative weight), or one portfolio as it stands, given as the only source. `portfolio_id` with `since` runs what a
   portfolio held on a date forward from that date.
2. `rollie_get_portfolio` with `view: "past"` and `at` gives the forecasts a portfolio held on a date, and
   `view: "contribution"` which markets made or lost its return.
3. `rollie_compare` with `what: "returns"` puts up to four portfolios or mixes on one plot. `what: "forecasts"` says how
   alike two portfolios are and where they differ.
4. `rollie_find` turns a name into the id a source or a line takes.
5. `rollie_size_positions` shows how big each position would be, in `size_usd`, and how much the markets move together.

## Gotchas

- Four labels, never mixed: `record` is what a portfolio did outside paper, `paper` a simulated portfolio from the day it started,
  `replay` forecasts run over past market data, `read` forecasts observed from what an account said publicly.
- A replay uses forecasts chosen today, so the person already knows how those markets moved. A replay with `since` is
  the one that starts from forecasts fixed on a past date.
- A replay leaves out funding between longs and shorts. The answer says so.
- A replay cannot split a mix's return among its sources. It gives each source's own line beside the mix's line.
- The windows are 7, 30, 60, 90 and 180 days, or the longest there is. A market with a shorter history is named in
  `left_out`.
- A call past the limit on markets or window is refused with the limit named, never cut short.

## Output

The return and the deepest drop over a named window, with the word replay beside them, then the one or two markets that
decided it. For a comparison, the difference in plain words before the numbers. A replay says what happened, not what
comes next.
