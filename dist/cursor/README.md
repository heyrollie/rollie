# Rollie for Cursor

Needs Cursor and a Rollie account. You sign in to Rollie in the browser.

Turn your trade ideas into one sized portfolio. Position sizing, leverage and risk for your calls on stocks, gold, forex and crypto on Hyperliquid, with paper trading. It trades a live portfolio only if you turn that on, and then it changes it at once.

Open this link to add the server, then choose Connect next to `rollie`:

```
cursor://anysphere.cursor-deeplink/mcp/install?name=rollie&config=eyJ1cmwiOiJodHRwczovL2hleXJvbGxpZS5jb20vbWNwL2RpcmVjdCJ9
```

Or copy `mcp.json` into `~/.cursor/mcp.json`. The files in `rules/` go in a project's `.cursor/rules/`.

At this address your agent can change a live portfolio at once. That starts when you hold in Rollie to let its changes to that one portfolio apply with no confirm: new forecasts and risk then trade real money, and Rollie places the orders on your own account. On any other live portfolio a change is a suggestion with a link, and you confirm it in Rollie. This never covers withdrawing or taking another portfolio live. Rollie's connector in app directories never changes a live portfolio: it reads it, and works on paper portfolios only. Paper portfolios are simulated. Perpetual futures can lose all the money in the account.

| Skill | What it covers |
| --- | --- |
| `rollie-start` | First steps: look around, start on paper or replay a few forecasts |
| `rollie-portfolios` | Read portfolios, set or suggest forecasts and risk, make a paper portfolio |
| `rollie-blend` | Mix people, agents, groups and recipes; fade a source |
| `rollie-groups` | Read a group, see who drives it, join it or run it |
| `rollie-replay` | How forecasts would have done, compared and sized |
| `rollie-live` | Take a portfolio live, and what an agent may do on it |

Nothing here is financial advice; trading perpetual futures carries a substantial risk of loss. Terms: https://heyrollie.com/terms. Privacy: https://heyrollie.com/privacy. Help: https://heyrollie.com/support or support@heyrollie.com.
