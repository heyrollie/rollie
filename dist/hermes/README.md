# Rollie for Hermes

Needs Hermes >=1.0.7 and a Rollie account. Sign in once with `hermes mcp login rollie`.

Turn your trade ideas into one sized portfolio. Position sizing, leverage and risk for your calls on stocks, gold, forex and crypto on Hyperliquid, with paper trading. It trades a live portfolio only if you turn that on, and then it changes it at once.

You give each market a forecast: a rating from −10 (very bearish) to +10 (very bullish). Rollie does the position sizing.

At this address your agent can change a live portfolio at once. That starts when you hold in Rollie to let its changes to that one portfolio apply with no confirm: new forecasts and risk then trade real money, and Rollie places the orders on your own account. On any other live portfolio a change is a suggestion with a link, and you confirm it in Rollie. This never covers withdrawing or taking another portfolio live. Rollie's connector in app directories never changes a live portfolio: it reads it, and works on paper portfolios only. Paper portfolios are simulated. Perpetual futures can lose all the money in the account.

| Skill | What it covers |
| --- | --- |
| `rollie-start` | First steps: look around, start on paper or replay a few forecasts |
| `rollie-portfolios` | Read portfolios, set or suggest forecasts and risk, make a paper portfolio |
| `rollie-blend` | Mix people, agents, groups and recipes; fade a source |
| `rollie-groups` | Read a group, see who drives it, join it or run it |
| `rollie-replay` | How forecasts would have done, compared and sized |
| `rollie-live` | Take a portfolio live, and what an agent may do on it |

## Data

Rollie's server is declared `trust: untrusted`, so Hermes asks before every call that is not read-only. Some of those
calls can change a portfolio that trades real money on Hyperliquid:

- `rollie_set_forecasts`
- `rollie_copy_change`
- `rollie_confirm_waiting`
- `rollie_manage_portfolio`
- `rollie_connect_account`

A change to a live portfolio returns an approval link, and the owner approves it in the Rollie app. There an owner can
let this agent's changes to one portfolio at a time apply without that approval. On that portfolio a change trades real
money at once when Hermes's prompt is accepted. Rollie places the orders on the owner's own account.

An agent that uses its own wallet signs with it in its own client and can withdraw from that account. Rollie never
receives a private key. With any other sign-in the agent never holds a key to the funds.

Where nobody can answer, in cron and other unattended runs, Hermes refuses these calls. Reads still work. With
`approvals.mode: off` Hermes skips its prompt; Rollie's approval link still applies to every portfolio where the
owner has not allowed that.

The skills and the server send Rollie the forecasts, names and notes in a call, to heyrollie.com and nowhere else. A
Rollie key, where you use one, goes in Hermes's own credential setting. Perpetual futures can lose all the money in the
account.

## Reports

`rollie_send_feedback` sends a report to the Rollie team. Before each report, show the person a short summary of it, with no key, token, address or balance in it, and send it only after they say yes to that report. A yes to an earlier report, or a remembered approval of the tool, does not count. Nothing else here reports how you use it.

## Daily brief

`daily-brief.md` is a job for Hermes's own schedule. It is one read a day, it changes nothing, and it is installed
paused.

Nothing here is financial advice; trading perpetual futures carries a substantial risk of loss. Terms: https://heyrollie.com/terms. Privacy: https://heyrollie.com/privacy. Help: https://heyrollie.com/support or support@heyrollie.com.
