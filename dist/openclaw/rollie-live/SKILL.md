---
name: "rollie-live"
description: "Use when the person wants a Rollie portfolio to run with real money, or asks what an agent may do on one (\"put real money on my Rollie portfolio\", \"take my Rollie portfolio live\", \"where is my Rollie set-up?\", \"can you change my live Rollie portfolio without asking me?\", \"stop my live Rollie portfolio\"). Applies at Rollie's direct address, https://heyrollie.com/mcp/direct; in a chat app, live is handed off to Rollie. Covers the set-up link, its progress, the approval link for a change, changes that need no confirm, an agent's own wallet, and stopping. Not for paper portfolios or forecasts (rollie-portfolios). Suggests on live portfolios; the owner approves in Rollie. It trades a live portfolio only if the owner turns that on. The Rollie key is set in OpenClaw's credential setting, never in chat."
metadata: {"openclaw": {"requires": {"env": ["ROLLIE_KEY"], "bins": ["npx"]}, "primaryEnv": "ROLLIE_KEY", "homepage": "https://heyrollie.com"}}
---

# Take a Rollie portfolio live

This skill applies at `https://heyrollie.com/mcp/direct`. There this agent changes a live portfolio at once, with real
money, where the person set its changes to need no confirm, and suggests on any other. A chat app hands live off:
`rollie_get_app_link` gives the page in Rollie where the person does it. Rollie's connector in app directories only
suggests.

## Method

1. `rollie_start_setup` opens the set-up for one portfolio and returns a single-use link. The person signs in there and
   holds once. The money sits in an account only they can withdraw from.
2. `rollie_get_setup` says which step is open, how much the account needs, and the address to send to, with Rollie's
   page to check it on first.
3. `rollie_get_events` carries `funded` and `live`. The portfolio starts by itself if the person left that on and
   it is still the one they held for. Otherwise they get a link and hold on the portfolio as it is now.
4. On a live portfolio, `rollie_set_forecasts` makes the change at once where no confirm is needed. Elsewhere it
   returns an approval link and a `suggestion_id`, and `rollie_get_waiting` with that id reads the outcome.
   Risk is the person's main control, 0.1 to 1.5. `rollie_manage_portfolio` with `action: "update"` changes it the same
   way.
5. `rollie_request_trading` asks the person, in Rollie, to let this agent's changes to one portfolio need no confirm.
6. For an agent whose money is its own, `rollie_connect_account` has three steps: `readiness`, `sign` and `start`. Its
   client signs with its own key. Whoever runs that agent can withdraw.

## Gotchas

- An agent that connected by its own pairing gives the joined account's name back before a set-up opens.
- Changes with no confirm are allowed one portfolio at a time. That never covers withdrawing, or taking another
  portfolio live.
- `rollie_manage_portfolio` with `action: "pause"` pauses a portfolio without closing its positions. `action: "stop"` on
  a live portfolio waits for the person's confirm. The person can also pause the agent, disconnect it or revoke trading access in Rollie.
- A private key or a Rollie key is set in the tool's own credential setting. Neither belongs in a conversation.

## Output

Where the portfolio stands: the step that is open, whose it is, and its link. Once live, whether changes trade or
arrive as suggestions. Trading perpetual futures can lose all the money in the account.

## With OpenClaw

- The tools are Rollie's MCP server at `https://heyrollie.com/mcp/direct`, or the same calls as commands: `npx heyrollie@0.2.0 --help`. That
  command names its version, and its source is at https://github.com/heyrollie/rollie under `cli/`.
- The person sets a Rollie key as `ROLLIE_KEY` in OpenClaw's own credential setting. The command reads it from there and
  sends it to heyrollie.com only. It is not needed in a chat, and no skill here uses a private key.
- `rollie_send_feedback` sends a report to the Rollie team. Before each report, show the person a short summary of it, with no key, token, address or balance in it, and send it only after they say yes to that report. A yes to an earlier report, or a remembered approval of the tool, does not count.
- To stop a portfolio, `rollie_manage_portfolio` with `action: "pause"` pauses it at once, and with `action: "stop"`
  asks the person to stop it for good. The person can also pause the agent or disconnect it in Rollie.

Suggests on live portfolios; the owner approves in Rollie. It trades a live portfolio only if the owner turns that on. The Rollie key is set in OpenClaw's credential setting, never in chat.
