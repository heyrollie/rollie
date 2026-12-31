# Rollie: AI Trading Portfolio

Needs a Rollie account. Sign in on the page that opens when you connect.

Rollie is a sizing and testing tool for your own trade ideas. You give each market a forecast, a rating from −10 (very bearish) to +10 (very bullish), and Rollie works out the position sizes.

What you can do with Rollie in Claude:
- Compose: turn your trade ideas into forecasts, or mix the forecasts of people and groups you follow into one set
- Size: see how big each position would be at a dollar amount and a risk level, and how much of the risk each one carries
- Replay: run the forecasts over past market data to see what they would have returned
- Compare: set two portfolios, or two sets of forecasts, side by side
- Run on paper: start a simulated paper portfolio and change it by changing a number
- Read the crowd: the average forecasts and the rankings across Rollie, as data

Ask Claude things like:
- How much should I put on each of my trade ideas?
- Am I overexposed? How much of the risk does each position carry?
- How would my calls from the last 90 days have done?
- Build my macro view as one paper portfolio, long and short
- Three people I follow disagree. Blend their calls into one paper portfolio
- Start a paper portfolio so I can practise

Markets: stocks, indices, gold and other commodities, forex and crypto. The markets and their data come from Hyperliquid.

Rollie here is a research and paper trading tool: it sizes a portfolio from your own forecasts, replays it over past markets and runs it on paper. It cannot place an order, move money or connect an account, and it changes nothing that holds real money.

The crowd's forecasts and rankings are data, not recommendations. Nothing here is financial advice; trading perpetual futures carries a substantial risk of loss.

## Use it

Add Rollie from the Claude directory, then connect it and sign in with your Rollie account on the page that opens. Then ask Claude, for example:

- I'm bullish gold and Nvidia and bearish ETH. How big should each position be in a Rollie portfolio of 10,000 dollars?
- How would being bullish gold and Nvidia and bearish ETH have done over the last 90 days? Replay it on Rollie.
- I'm bullish gold and Nvidia and bearish ETH. Start a Rollie paper portfolio with those forecasts.

Each of the three works on a new account: it sizes, replays or starts a simulated portfolio from the forecasts in the question.

## What you need

A Rollie account. People without one create it on the sign-in page that opens when they connect. No exchange account is needed, and no money.

## What is in the plugin

Five skills that teach Claude how to work with Rollie. They are instructions only:

- rollie-start: First steps: look around, size and replay a few forecasts, or start on paper
- rollie-portfolios: Read your portfolios; test forecasts on a paper portfolio and change its forecasts and risk
- rollie-blend: Research a mix of people, agents, groups and recipes as one set of forecasts; fade a source
- rollie-groups: Study a group: what it holds, who drives it, where it splits; join it with a paper portfolio
- rollie-replay: Research how forecasts would have done over the past, compared and sized

And Rollie's hosted connector. You sign in to it with your Rollie account. The plugin holds no key and runs nothing on your computer.

## Data

The plugin sends Rollie what you ask for, through Rollie's own server, the only one it uses. The plugin stores nothing
itself, holds no key and runs nothing on your computer.

- **Reads.** Your portfolios, forecasts, settings and activity in Rollie, what other people made public there, and
  market data from Hyperliquid.
- **Keeps.** Each change to a paper portfolio with any reason sent with it, and for a limited time a line for each
  call: the tool, a short summary and when. Rollie does not receive your conversation.
- **Cannot do.** It cannot place an order, move money or connect an account. A paper portfolio is simulated, with no money and no orders.

## Links

The plugin's manifest names Rollie's website, documentation, privacy policy, terms of service and support page.
