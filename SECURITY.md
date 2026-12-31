# Security

## Report a problem

Write to support@heyrollie.com with "Security" in the subject. Say what you found, how to see it, and what it could let
someone do. Please leave it out of public issues until it is fixed.

## What this repo holds

Text, manifests and the source of the `rollie` command. No key, no token and no account data. Every file here is checked
for secrets before it is published.

## Where credentials go

- Most apps sign in to Rollie in the browser. The app keeps its own token, and you can disconnect it in Rollie under
  Agents.
- A Rollie key, where you use one, goes in your runtime's own credential setting as `ROLLIE_KEY`. It is not needed in a
  chat, a file in a project, or a link.
- No skill or plugin here asks for a private key or a seed phrase. The `rollie` command can sign with a wallet key that
  you give it for one run, and it never saves one.

## What an agent can and can't do

- A paper portfolio is simulated, with no money and no orders.
- At `https://heyrollie.com/mcp`, the address in app directories, an agent reads a portfolio with real money and cannot
  change it, a Rollie key included: no order, no suggestion, no draft. It works on paper portfolios only there, and you
  change a live one yourself in Rollie.
- At `https://heyrollie.com/mcp/direct`, an agent changes a portfolio with real money at once where you have held in
  Rollie to let its changes to that portfolio apply with no confirm. On any other it suggests.
- An agent can't withdraw from a portfolio's account that is yours. To cut an agent off, disconnect it in Rollie under
  Agents.
