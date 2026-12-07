// BTC Harbor: original causal policy; Node 22, standard library only.
import { createInterface } from 'node:readline';
import { once } from 'node:events';

const UNIT = 1_000_000_000_000n;
const STEP = 900_000;
const ASSETS = ['ETH', 'SOL', 'RAY'];
const HOLD = { action: 'hold' };
const value = (quantity, price) => quantity * price / UNIT;
const net = (amount) => amount * 9970n / 10000n;

const signals = ASSETS.map(() => ({
  t: -1, close: 0n, prices: [], fast: 0, slow: 0, volatility: 0,
  bullish: 0, bearish: 0,
}));
let cash = UNIT;
let quantity = 0n;
let held = -1;
let cost = 0n;
let highClose = 0n;
let pending = null;
let peakEquity = UNIT;
let halted = false;
let explored = false;
let firstFill = -1;
let lastFill = -1;
let entryAfter = -1;
let stepTime = -1;
let lastIndex = -1;

function readCandle(line) {
  let c;
  try { c = JSON.parse(line); } catch { return null; }
  if (c === null || typeof c !== 'object' || Array.isArray(c)) return null;
  if (Object.keys(c).sort().join(',') !== 'asset,close,high,low,open,t,volume') return null;
  const index = ASSETS.indexOf(c.asset);
  if (index < 0 || !Number.isSafeInteger(c.t) || c.t < 0 || c.t % STEP !== 0 || c.volume !== '0') return null;
  for (const key of ['open', 'high', 'low', 'close']) {
    if (typeof c[key] !== 'string' || !/^[1-9][0-9]{0,19}$/.test(c[key])) return null;
  }
  const open = BigInt(c.open), close = BigInt(c.close);
  const high = BigInt(c.high), low = BigInt(c.low);
  if (low > open || low > close || high < open || high < close) return null;
  return { index, t: c.t, open, close };
}

function updateSignal(s, c) {
  // A gap restarts confirmation; sixteen observed bars must also be consecutive.
  if (s.t < 0 || c.t !== s.t + STEP) {
    s.prices = [];
    s.fast = Number(c.close);
    s.slow = Number(c.close);
    s.volatility = 0;
    s.bullish = 0;
    s.bearish = 0;
  } else {
    const p = Number(c.close);
    const change = Math.abs(p / Number(s.close) - 1);
    s.fast += (p - s.fast) * 2 / 9; // Eight-bar EMA.
    s.slow += (p - s.slow) * 2 / 33; // Thirty-two-bar EMA.
    s.volatility += (change - s.volatility) * 2 / 17;
  }
  s.t = c.t;
  s.close = c.close;
  s.prices.push(Number(c.close));
  if (s.prices.length > 17) s.prices.shift();
  const momentum = s.prices.length === 17 ? Number(c.close) / s.prices[0] - 1 : 0;
  const up = s.prices.length === 17 && s.fast / s.slow > 1.003
    && momentum > Math.max(0.012, 4 * s.volatility);
  const down = s.prices.length === 17 && s.fast / s.slow < 0.997 && momentum < -0.006;
  s.bullish = up ? s.bullish + 1 : 0;
  s.bearish = down ? s.bearish + 1 : 0;
  return up;
}

function settle(c) {
  if (pending === null || c.t === pending.t) return;
  const due = pending.t + STEP;
  // A later asset's line proves an earlier missing bar will not arrive at this step.
  if (c.t > due || (c.t === due && c.index > pending.index)) {
    pending = null;
    return;
  }
  if (c.t !== due || c.index !== pending.index) return;
  const order = pending;
  pending = null;
  if (order.side === 'buy') {
    const bought = net(order.amount) * UNIT / c.open;
    if (bought === 0n) return; // Official zero-quantity rejection takes no cash.
    if (quantity === 0n) {
      held = c.index;
      firstFill = c.t;
      highClose = c.open;
    }
    quantity += bought;
    cash -= order.amount;
    cost += order.amount;
    explored = true;
    lastFill = c.t;
  } else {
    cash += net(value(order.amount, c.open));
    quantity -= order.amount;
    if (quantity === 0n) {
      held = -1;
      cost = 0n;
      highClose = 0n;
      firstFill = -1;
    }
    entryAfter = c.t + 12 * STEP;
    lastFill = c.t;
  }
}

function decide(line) {
  const c = readCandle(line);
  if (c === null || c.t < stepTime || (c.t === stepTime && c.index <= lastIndex)) return HOLD;
  if (c.t !== stepTime) {
    stepTime = c.t;
    lastIndex = -1;
  }
  lastIndex = c.index;
  settle(c);
  const s = signals[c.index];
  const up = updateSignal(s, c);

  // The official engine already filled all next-step orders before ETH. A later
  // asset's open is still hidden here: do not estimate it or spend its proceeds.
  if (pending !== null && pending.t < c.t) return HOLD;
  const positionValue = quantity === 0n ? 0n : value(quantity, signals[held].close);
  const equity = cash + positionValue;
  if (quantity === 0n || c.index === held) {
    // With one held asset its updated close is also the whole step's equity mark.
    if (equity > peakEquity) peakEquity = equity;
    if (equity * 10000n <= peakEquity * 9600n) halted = true;
  }
  if (pending !== null) return HOLD; // One order globally; cash is reserved once.

  if (quantity > 0n) {
    if (c.index !== held) return HOLD;
    if (c.close > highClose) highClose = c.close;
    const stop = c.close * 10000n <= highClose * 9700n
      || positionValue * 10000n <= cost * 9700n;
    const oversized = positionValue * 100n > equity * 50n;
    // Time alone is a soft exit: do not crystallise fees in a neutral small
    // position unless today's net liquidation covers its full entry cost.
    // Hard risk exits below still sell at a loss; the next open can also gap.
    const timedExit = c.t >= firstFill + 16 * STEP && !up
      && positionValue * 100n < equity * 30n && net(positionValue) >= cost;
    if (halted || stop || oversized || s.bearish >= 2 || timedExit) {
      // Selling 100% of total equity requests at least the entire single position.
      pending = { side: 'sell', index: held, t: c.t, amount: quantity };
      return { action: 'sell', pct: 100 };
    }
  }

  if (halted || c.t < entryAfter) return HOLD;
  const probe = !explored && quantity === 0n;
  if (!probe && (s.bullish < 2 || (quantity > 0n && c.t < lastFill + 8 * STEP))) return HOLD;
  const spend = equity * 20n / 100n;
  if (spend <= 0n || spend > cash) return HOLD;
  // Entry cap at current close, including fees/floors. A future opening gap can
  // change the realised exposure; the 50% exit trigger is checked on later closes.
  const estimatedQuantity = net(spend) * UNIT / c.close;
  if (estimatedQuantity === 0n) return HOLD;
  const addedValue = value(estimatedQuantity, c.close);
  const projectedEquity = equity - spend + addedValue;
  if ((positionValue + addedValue) * 100n > projectedEquity * 45n) return HOLD;
  pending = { side: 'buy', index: c.index, t: c.t, amount: spend };
  return { action: 'buy', pct: 20 };
}

const input = createInterface({ input: process.stdin, crlfDelay: Infinity, terminal: false });
for await (const line of input) {
  const answer = `${JSON.stringify(decide(line))}\n`;
  if (!process.stdout.write(answer)) await once(process.stdout, 'drain');
}
