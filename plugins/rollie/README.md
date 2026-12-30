# Rollie: AI Trading Portfolio

Needs a Rollie account. Sign in on the page that opens when you connect.

Rollie turns what you think about the markets into one sized portfolio. Tell Claude your trade ideas, and Rollie works out how much to hold of each, keeps the risk steady and rebalances when you change your mind.

You give each market a forecast: a rating from −10 (very bearish) to +10 (very bullish). Rollie does the position sizing.

Ask Claude things like:
- How much should I put on each of my trade ideas?
- Am I overexposed? Is this too much leverage?
- How would my calls from the last 90 days have done?
- Build my macro view as one portfolio, long and short
- Give me your own forecasts and run them beside mine, and see who does better
- Three people I follow disagree. Blend their calls into one portfolio
- Rebalance now that I have changed my mind on BTC
- Start a paper portfolio so I can practise without real money

With Rollie in Claude you can:
- Size positions for any set of forecasts at a dollar amount and a risk level
- Start a paper portfolio, simulated at live prices, and change it by changing a number
- Replay forecasts to see what they would have returned, and keep a record of your calls
- Compare two portfolios, such as yours and your AI agent's, or yours and a public one
- Read your portfolios: sizes, returns, what changed and what waits for you to confirm
- Follow people and groups, and see where their forecasts differ from yours
- Make a share card for a portfolio or a change

Markets: stocks, indices, gold and other commodities, forex and crypto, as perpetual futures on Hyperliquid, long and short, including outside regular market hours.

If you run an AI trading agent, Rollie is its sizing and risk layer: the agent rates markets, Rollie turns the ratings into positions, and you decide what it may change.

Claude can't place an order, move money or take a portfolio live. On a portfolio that holds real money it leaves a suggestion, and you confirm it in the Rollie app. Paper portfolios are simulated.

Nothing here is financial advice; trading perpetual futures carries a substantial risk of loss.

## Use it

Add Rollie from the Claude directory, then connect it and sign in with your Rollie account on the page that opens. Then ask Claude, for example:

- I'm bullish gold and Nvidia and bearish ETH. Start a Rollie paper portfolio with those forecasts.
- How much should I put on each of my trade ideas?
- How would my Rollie forecasts have done over the last 90 days?

## What you need

A Rollie account. People without one create it on the sign-in page that opens when they connect. No exchange account is needed for a paper portfolio.

## What is in the plugin

Five skills that teach Claude how to work with Rollie. They are instructions only:

- rollie-start: First steps: look around, start on paper or replay a few forecasts
- rollie-portfolios: Read portfolios, set or suggest forecasts and risk, make a paper portfolio
- rollie-blend: Mix people, agents, groups and recipes; fade a source
- rollie-groups: Read a group, see who drives it, join it or run it
- rollie-replay: How forecasts would have done, compared and sized

And Rollie's hosted connector. You sign in to it with your Rollie account. The plugin holds no key and runs nothing on your computer.

## Data

The plugin sends Rollie what you ask for, through Rollie's own server, the only one it uses. The plugin stores nothing
itself, holds no key and runs nothing on your computer.

- **Reads.** Your portfolios, forecasts, settings and activity in Rollie, what other people made public there, and
  market data and your live positions from Hyperliquid.
- **Keeps.** Each change to a portfolio with any reason sent with it, and for a limited time a line for each call: the
  tool, a short summary and when. Rollie does not receive your conversation.
- **Cannot do.** It cannot place an order, move money or take a portfolio live. A paper portfolio is simulated, with no
  money and no orders.

## Links

The plugin's manifest names Rollie's website, documentation, privacy policy, terms of service and support page.
