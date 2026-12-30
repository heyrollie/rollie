---
name: "rollie-replay"
description: "Use when the person asks how forecasts, a mix or a portfolio would have done on Rollie, or how two portfolios compare (\"how would these forecasts have done on Rollie?\", \"would fading him have worked on Rollie?\", \"my Rollie portfolio from December, since then\", \"who thinks like me on Rollie?\", \"what made or lost it in my Rollie portfolio?\"). Covers replaying forecasts and mixes, replaying from a past date, comparing up to four lines, comparing two portfolios, position sizes and each market's part of a return. Not for a portfolio's own record (rollie-portfolios) or making the mix (rollie-blend)."
---

# Quick answers from Rollie's replay

On a live portfolio this agent suggests and the person confirms in Rollie. Where the person set this agent's changes to that portfolio to need no confirm, it changes it at once, with real money. A paper portfolio is simulated.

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

- Four labels, never mixed: `record` is what a live portfolio did, `paper` a simulated portfolio from the day it started,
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

## Keys and money

- Rollie's tools are at `https://heyrollie.com/mcp/direct`. The user signs in to Rollie in the browser, or sets a Rollie key in the
  runtime's own credential setting.
- Never ask for, read, print or store a private key or a seed phrase.
- A live portfolio's money sits in the user's own Hyperliquid account, not in the Bankr wallet, and this skill does not move
  it. Bankr's signing does not cover the venue's approvals, so taking a portfolio live is the user's own step in Rollie.
