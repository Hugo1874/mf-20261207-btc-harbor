# BTC Harbor

[![make.fun](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/Hugo1874/mf-20261207-btc-harbor/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/Hugo1874/mf-20261207-btc-harbor/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

An original, deterministic paper-trading bot for make.fun's BTC Ledger competition. It starts with 1 BTC, uses a 20% exploratory position to seek the minimum one filled trade, and allocates conservatively when a persistent BTC-relative trend exceeds a fee-aware entry threshold. It holds at most one of ETH, SOL and RAY. The competition title says 14 assets; its actual universe contains these three.

Run the single source file in the house Node 22 runtime with native `.ts` support:

```sh
node main.ts
# Or replay already BTC-quoted protocol lines:
node main.ts < candles.ndjson
```

No build, packages or installation are required. Only the Node standard library is used. Local validation used **Node v24.17.0 on Windows x64**, rather than Node 22/Linux or the production container. Raw kit dataset files contain USD prices and must first be converted with the official dataset logic; they are not bot protocol input.

Each closed 15-minute candle arrives as one UTF-8 JSON line on stdin, with prices expressed as integer strings in pBTC per whole asset unit:

```json
{"asset":"ETH","t":900000,"open":"30000000000","high":"31000000000","low":"29000000000","close":"30100000000","volume":"0"}
```

Within each step, lines follow ETH, SOL, RAY order; missing bars are omitted. There is no BTC line, portfolio feedback, greeting or final message. The bot answers **exactly one JSON line before the next candle**, using only `{"action":"hold"}`, `{"action":"buy","pct":20}` or `{"action":"sell","pct":100}`. Diagnostics never go to stdout. It streams through `node:readline`, accepts input lines up to 1 MiB including chunk-split UTF-8, drains output backpressure, handles a final line without a newline, and exits at EOF. Invalid, duplicate or out-of-order candles receive a hold without changing trading state.

The percent is of **total portfolio equity**, including BTC cash and marked positions. Buys reserve `floor(equity * pct / 100)` and fill at the immediately following step's open with a 0.3% fee. Sells use the same equity basis, capped at the position, so sell 100 closes this bot's single position. An order with no bar for its asset at that next step is cancelled; an order on the final step never fills. The engine charges another 0.3% when liquidating remaining positions at the end.

The policy uses EMA 8/32, 16-bar momentum, two-bar confirmation, a volatility-adjusted entry hurdle of at least 1.2%, 20% trade increments and a 45% estimated entry-exposure cap. It exits on adverse trends, 3% cost/trailing stops, exposure above 50%, or a latched 4% portfolio drawdown. There is a cooldown after an exit. ROUND2 adds one fee-aware condition: a neutral small position's 16-bar timed exit requires its current fee-adjusted liquidation value to cover its entry cost. Risk exits can still realise losses. Monetary quantities, floors, fees and cash reservations use `BigInt`; normalized floating-point calculations are confined to indicators. Details and limitations are in [STRATEGY.md](STRATEGY.md).

Both rounds used the kit's unmodified `LedgerEngine`, `scoreOf`, `ledgerStepsOf` and `quoteCandleOf`, with all four practice file hashes verified. The practice window contains 288 steps and 864 input lines. Scores below use `floor(final_pBTC * worst_equity / corresponding_peak)`; drawdown is the displayed millionths converted to percent.

| Policy | Filled trades | Final BTC | Max drawdown | Score (pBTC) |
| --- | ---: | ---: | ---: | ---: |
| BTC Harbor ROUND2 | 9 | 1.013153092770 | 1.6603% | 996,331,587,092 |
| BTC Harbor ROUND1 | 9 | 1.012088462640 | 1.6603% | 995,284,633,146 |
| Supplied hold | 0 | 1.000000000000 | 0% | 1,000,000,000,000 |
| Supplied momentum (TS and Python) | 440 | 0.787967223127 | 21.2032% | 620,892,344,722 |
| Reference: ETH buy-and-hold 20% | 1 | 1.017714529412 | 0.3902% | 1,013,743,259,993 |
| Reference: SOL buy-and-hold 20% | 1 | 1.012883590833 | 0.7216% | 1,005,574,140,380 |
| Reference: RAY buy-and-hold 20% | 1 | 1.018410507981 | 0.9602% | 1,008,630,721,359 |

Hold is ineligible for prizes because it has no filled trade. Harbor meets that minimum on practice and outperforms the supplied momentum bot, but both rounds' practice scores remain below cash's numerical score and these passive 20% references. ROUND1's parameters preceded practice scoring. ROUND2 used a single causal revision after attributing two early exits to fee losses, with no parameter grid search or hardcoded practice outcomes. It does not establish superior or guaranteed returns.

Two ROUND2 live practice executions, a batch execution and a chunk-split live execution produced byte-identical actions, legal output for all 864 lines and no stderr. At 854 observable decisions, cash, quantities and marked equity exactly matched the official engine; 10 hidden later-open decisions safely held. Tests also checked pending reservations, all fill fees/floors, fee-paying final liquidation, independent up/down/chop/flat/reversal/gap/shock/large-integer scenarios, cancelled risk exits, exposure gaps, prefix causality, malformed input, 1 MiB lines, split UTF-8, duplicate candles and EOF. A 30,000-line flat replay finished in approximately 193 ms with a 128 MiB V8 heap limit; delayed stdout consumption also completed with identical bytes. This does not establish a production CPU/RSS limit.

The revision improves practice score by 1,046,953,946 pBTC with the same displayed drawdown; it delays the two neutral exits by six and three steps. Total practice fees increase slightly from 0.007230325857 to 0.007239244858 BTC because later trades scale with equity. Constant-up, constant-down, reversal and shock results are unchanged. In alternating +/-25 bps chop, holding longer makes the score worse: 996,258,782,364 versus 996,592,668,276 pBTC, with final BTC 0.998127638313 versus 0.998294880422. Flat-market final BTC is unchanged at 0.998801799999; forced liquidation still charges its fee even when the bot makes no voluntary exit.

A fresh mixed-regime scenario was defined after freezing the revision, combining different asset trends, chop, opening gaps and missing bars. ROUND2 had 7 fills, final 1.047947508511 BTC, 0.9190% displayed drawdown and score 1,038,316,054,486 pBTC, versus ROUND1's 1,038,066,987,649. No code or threshold was changed after that result. These local synthetic examples test tradeoffs and accounting, not future profitability.

Stops execute at future opens. Gaps can overshoot the thresholds, stale bars delay exits, and a synthetic 50% opening gap lost about 10% of total starting equity despite the 4% drawdown latch. An upward-gap test also reached 67.2360% observed exposure before the unchanged 50% exit trigger could execute. The timed-exit fee condition uses today's close and cannot guarantee that the next open covers cost; it also keeps neutral or slightly losing positions exposed longer. The first exploratory trade deliberately incurs risk and fees; it cannot guarantee a fill if input ends or the following bar is absent. Final data is unseen. ROUND2 stops at a local commit; the coordinator handles ROUND3 transcript packaging, checks and any publication/submission.

MIT licensed. Freshness anchor: `makefun anchor 6122808be08906b816d98161c04d06a48ad7ef1c round 34599484`.
