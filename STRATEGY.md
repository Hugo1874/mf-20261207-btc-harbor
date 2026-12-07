# BTC Harbor — ROUND1 policy

BTC Harbor tries to preserve BTC while participating in persistent relative-price trends. Its objective is the actual competition score, final BTC multiplied by one minus maximum drawdown. Cash is the default allocation. The program is original source; supplied bots were read for their protocol contract and run as independent comparison policies.

**Information and causality.** Decisions use only candles already received. ETH, SOL and RAY have separate indicator states; volume is always zero, and the widened ratio highs/lows are not treated as executable prices. There are no practice timestamps, future-data tables, clocks, random generators, network requests, file reads or environment reads in the bot. Simultaneously qualifying assets have the deterministic priority of the supplied line order. The bot does not wait for later closes before answering an earlier line.

**Exploration.** Before any successful estimated fill, the first valid available asset receives a buy of 20% of total equity. A missing immediately-next bar cancels this order; the bot can try again on a subsequent line. Only an actual next-open positive-quantity fill marks exploration complete. This bounded initial allocation addresses the competition's minimum one own filled trade. It is not a signal of expected profit. A remaining small position is closed after 16 steps from its first fill if its current trend no longer qualifies. A missing bar or immediate EOF can still prevent eligibility.

**Trend entries.** On each consecutive asset candle, update an eight-bar EMA with alpha `2/9`, a thirty-two-bar EMA with alpha `2/33`, and a sixteen-bar EWMA of absolute close-to-close returns with alpha `2/17`. Keep at most 17 closes per asset. Once 16 consecutive returns are available, the positive condition is both:

- fast EMA / slow EMA > 1.003;
- sixteen-bar price return > `max(0.012, 4 * return_volatility)`.

Two consecutive qualifying observations allow a 20% total-equity buy. The minimum 1.2% price-move gate exceeds the approximately 0.6% round-trip fee; it is a churn filter, not a prediction that fees will be recovered. The EMAs start at the first close and are recursively updated; the slow EMA does not require 32 completed observations. A gap resets the indicator window and confirmations, requiring 16 fresh consecutive returns again.

**Allocation.** Keep at most one asset and one pending order globally, with no borrowing or simultaneous rotation. A confirmed trend can add another 20% of total equity after at least eight steps from the last buy fill. Before any buy, simulate its floored fee-adjusted quantity at the current close and require projected asset value / projected equity <= 45%, as well as enough unreserved BTC. This usually permits two 20% increments. A price gap at the future fill or subsequent appreciation can move realised exposure above the entry threshold; this is not a guaranteed hard exposure bound. Exposure above 50% at an observed held-asset close requests full liquidation. The one-asset choice avoids correlations and cross-asset pending-fill estimation but can miss better opportunities elsewhere.

**Exits and hysteresis.** Request sell 100 when any of these holds:

- The held asset closes at least 3% below its highest observed close since entry, with the actual entry open included in that initial high.
- The marked position is worth at least 3% less than total BTC spent on its buys, including entry fees.
- Portfolio drawdown from the highest observed step-close equity reaches 4%. This circuit stays latched for the rest of the run and prevents new buys.
- Exposure exceeds 50% of current equity.
- Two consecutive observations have fast / slow EMA < 0.997 and sixteen-bar return < -0.006.
- At least 16 steps have elapsed from the first fill, position exposure remains below 30%, and the current positive trend condition is absent (the exploratory-position timeout).

Sell 100 requests at least the whole single position rather than assuming a sale of 100% of that position is what `pct` means. Once the sale fills, wait twelve steps before entering again. Risk exits override confirmation and cooldown. Missing exit bars cancel the pending sale; the still-held position is reconsidered when a valid line arrives. Risk limits trigger orders rather than imposing loss guarantees, and every such order has execution delay and a fee.

**Exact local accounting.** Start with `10^12` pBTC. Every monetary amount, quantity, price, mark, cost, reservation and risk ratio comparison uses `BigInt` integer arithmetic. Indicator calculations convert bounded prices to floating point; those floats never size or settle an order. For quantity scale `U = 10^12`:

```text
value(q, p) = floor(q * p / U)
net(x) = floor(x * 9970 / 10000)
buy spend = floor(equity_at_decision * 20 / 100)
next-open buy quantity = floor(net(spend) * U / next_open)
next-open sale proceeds = net(value(sold_quantity, next_open))
```

Cash is deducted at the fill, and a pending buy still appears as BTC in equity until then. Its reservation prohibits another order. A zero-quantity buy fill changes no cash or position. Sell orders reserve the single entire position; pending sale proceeds are never spent early. Latest closes remain valid marks through missing bars.

The engine fills all previous-step orders before sending that step's ETH line, even if an order's SOL or RAY open has not yet appeared in the stream. The bot answers hold until the sole pending fill becomes observable. A line after that asset's place in ETH/SOL/RAY order proves a missing next-step bar, and a timestamp jump beyond the due step also cancels the order. It never substitutes the previous close for an unknown fill. This makes subsequent decisions exact without looking ahead or pretending the harness supplies portfolio feedback. With only one held asset, updating that asset's close gives the engine's whole step equity; absent bars leave it unchanged. The engine, rather than the bot, performs final liquidation and scoring.

**ROUND1 evidence and limits.** The unmodified official ledger and scorer produced 9 filled trades, 1.012088462640 final BTC, 16,603 displayed drawdown ppm and 995,284,633,146 score pBTC on the 288-step practice slice. Two separate live lockstep processes had identical output bytes. At 854 observable practice decision points, local cash and every position matched the official engine exactly; 10 decisions safely held while a later asset's fill was still hidden. Independent synthetic cases checked trends, losses, churn, abrupt reversal, missing fills and twenty-digit prices. The gap case cancelled both entry and exit orders and preserved stale marks correctly. No insufficient-BTC or no-position rejection occurred in these Harbor replays.

These first parameters were fixed before practice scoring; no search or optimisation was performed on that slice. Passive 20% asset holdings achieved higher practice scores, which is a useful revision target for a separate ROUND2. In the artificial 50% opening-gap case, Harbor finished at 0.899400899999 BTC with roughly 10.06% drawdown and then stayed out: neither the stop nor the 4% circuit could undo a loss already incurred before an observable close. The exploratory trade also loses fees in a flat market. Node 22/Linux, production supervisor enforcement, real CPU affinity and peak RSS remain untested; tests ran on Node 24.17.0/Windows. There is no guaranteed future return or bounded gap loss.
