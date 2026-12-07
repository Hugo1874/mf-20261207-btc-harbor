# BTC Harbor — ROUND2 policy

BTC Harbor tries to preserve BTC while participating in persistent relative-price trends. Its objective is the actual competition score, final BTC multiplied by one minus maximum drawdown. Cash is the default allocation. The program is original source; supplied bots were read for their protocol contract and run as independent comparison policies.

**Information and causality.** Decisions use only candles already received. ETH, SOL and RAY have separate indicator states; volume is always zero, and the widened ratio highs/lows are not treated as executable prices. There are no practice timestamps, future-data tables, clocks, random generators, network requests, file reads or environment reads in the bot. Simultaneously qualifying assets have the deterministic priority of the supplied line order. The bot does not wait for later closes before answering an earlier line.

**Exploration.** Before any successful fill, the first valid available asset receives a buy of 20% of total equity. A missing immediately-next bar cancels this order; the bot can try again on a subsequent line. Only an actual next-open positive-quantity fill marks exploration complete. This bounded initial allocation addresses the competition's minimum one own filled trade. It is not a signal of expected profit. After 16 steps from its first fill, a small position can take a timed exit when its current trend no longer qualifies and its current fee-adjusted liquidation mark covers its full entry cost. This rule also applies to small confirmed-trend positions. A missing bar or immediate EOF can still prevent eligibility.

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
- At least 16 steps have elapsed from the first fill, position exposure remains below 30%, the current positive trend condition is absent, and `net(positionValue) >= cost` (the small-position timed exit).

Sell 100 requests at least the whole single position rather than assuming a sale of 100% of that position is what `pct` means. Once the sale fills, wait twelve steps before entering again. Risk exits override confirmation, the timed-exit fee condition and cooldown: adverse trends, stops, oversized exposure or the circuit can still sell at a loss. Missing exit bars cancel the pending sale; the still-held position is reconsidered when a valid line arrives. Risk limits trigger orders rather than imposing loss guarantees, and every such order has execution delay and a fee.

**Why ROUND2 changes only the timed exit.** The old timeout treated a temporarily absent bullish signal as sufficient reason to close even without a bearish confirmation. On practice its first ETH and first RAY round trips made gross price gains of 842,692,592 and 988,820,466 pBTC, but fees of 1,200,728,078 and 1,200,737,464 turned those gains into net losses. Both sales were caused only by that timeout; the RAY entry had actually been trend-confirmed. The larger later RAY drawdown instead came from a trailing-stop exit with about 40% exposure, which this compact revision does not pretend to fix.

The new condition compares exact current liquidation proceeds after the exit fee with the accumulated BTC spent on entry, including entry fees. It uses the existing 16-step/30% rules and changes no numerical threshold, indicator, entry, allocation, pending-order or hard-risk behavior. Only one candidate was evaluated; no grid search or practice timestamps/assets were encoded. The price used for that condition is an observed close, not a promised fill: a next-open gap can still realise a loss. Waiting for fee recovery can also worsen a slow or choppy decline, so this is a tradeoff rather than a general rule to avoid losing sales.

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

These first parameters were fixed before practice scoring; no search or optimisation was performed on that slice. Passive 20% asset holdings achieved higher practice scores in both rounds. In the artificial 50% opening-gap case, both policies finished at 0.899400899999 BTC with roughly 10.06% drawdown and then stayed out: neither the stop nor the 4% circuit could undo a loss already incurred before an observable close. The exploratory trade also loses fees in a flat market.

**ROUND2 verification and tradeoffs.** On the same official practice data, the retained source produced 9 fills, final 1.013153092770 BTC, 16,603 displayed drawdown ppm and score 996,331,587,092 pBTC. Its exact score fraction is `floor(1013153092770 * 989693554593 / 1006402987440)`. The two neutral sales filled at steps 24 and 71 instead of 18 and 68, with positive net PnL 204,469,115 and 276,892,964 pBTC. Their timing is an observed result, not an input to the policy. The later risk exit remained at step 173; total fees rose slightly to 7,239,244,858 pBTC as the subsequent trades scaled with equity. Maximum observed practice exposure was 41.4670%, and maximum projected entry exposure was 40.2353%. The practice score remains below cash and each 20% passive reference.

| Independent scenario | ROUND1 fills / ROUND2 fills | ROUND2 final BTC | ROUND2 DD ppm | ROUND1 score pBTC | ROUND2 score pBTC |
| --- | ---: | ---: | ---: | ---: | ---: |
| Constant +12 bps trend | 2 / 2 | 1.155561625292 | 1446 | 1153890235735 | 1153890235735 |
| Constant -15 bps trend | 2 / 2 | 0.993792733534 | 6207 | 987623997224 | 987623997224 |
| Alternating +/-25 bps chop | 2 / 1 | 0.998127638313 | 1872 | 996592668276 | 996258782364 |
| Flat | 2 / 1 | 0.998801799999 | 1198 | 997605035681 | 997605035681 |
| Up then reversal | 3 / 3 | 1.061845464739 | 15104 | 1045806918722 | 1045806918722 |
| 50% downward opening gap | 2 / 2 | 0.899400899999 | 100599 | 808921978919 | 808921978919 |
| Missing bars | 2 / 1 | 0.998801799999 | 1198 | 997605035681 | 997605035681 |
| Twenty-digit integer prices | 2 / 1 | 0.998801799999 | 1198 | 997605035681 | 997605035681 |
| Fresh mixed trends/chop/gaps, defined after freeze | 7 / 7 | 1.047947508511 | 9190 | 1038066987649 | 1038316054486 |

Longer exposure worsens chop by 333,885,912 score pBTC; fewer own fills there and in flat data do not avoid the engine's final liquidation fee. The fresh mixed case had different per-asset phases, two opening gaps and two missing bars and was not used to choose or revise thresholds. Additional official replays covered a cancelled risk exit with an entirely absent step, a later-asset fill that must remain hidden until its own line, and an upward gap reaching 67.2360% exposure before an exposure-triggered sale.

27 recorded check groups passed. Both complete live lockstep practice runs, batch input and chunk-split live input had identical output bytes (SHA256 `174e195301cdde9efd1290e95a53001f70c5138bc86ab0ade2c1152e00e5c4fc`). Exactly 854 practice points matched official cash, every quantity and marked equity, with 10 safe deferred holds. Official pending reservations, every fill fee/floor and the final fee-paying liquidation were checked, including no-candle cancellations, final-step rejection and an isolated 100-pBTC seeded zero-quantity boundary test (not a standard 1-BTC replay). Invalid/duplicate interleaving preserved valid decisions; 1 MiB lines, split UTF-8, EOF, prefix causality and stdout backpressure passed. The 30,000-line test took about 193 ms with a 128 MiB V8 heap limit and at most 17 indicator prices per asset. Official source and dataset hashes were rechecked; helper tests and action/ledger logs remain outside the repository.

Node 22/Linux, production supervisor enforcement, real CPU affinity and peak RSS remain untested; tests ran on Node 24.17.0/Windows. There is no guaranteed future return, fee recovery at the next open or bounded gap loss.
