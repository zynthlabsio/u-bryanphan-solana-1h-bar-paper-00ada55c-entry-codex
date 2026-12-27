import { runBars } from './vendor/makefun-bars.ts';

const BPS = 10_000n;
const ENTRY_24H = -450n; // -4.5%
const ENTRY_6H = -120n;  // -1.2%
const TAKE_PROFIT = 220n; // +2.2%
const STOP_LOSS = -450n;  // -4.5%
const QUICK_BAIL_GAIN = 30n; // +0.3%
const POSITION_BPS = 900n; // 9% of equity
const MAX_HOLD = 18;
const COOLDOWN = 4;
const MAX_SLIPPAGE_BPS = 1_000;

const history = new Map();
const entries = new Map();
const pendingBuys = new Set();
const pendingSells = new Set();
const lastExit = new Map();

function pctBps(now, then) {
  if (then <= 0n) return 0n;
  return ((now - then) * BPS) / then;
}

function pointAt(points, targetSeq) {
  for (let i = points.length - 1; i >= 0; i--) {
    if (points[i].seq <= targetSeq) return points[i];
  }
  return undefined;
}

function closeQuantity(state, symbol) {
  return state.positions.get(symbol)?.qty ?? 0n;
}

await runBars({
  onBatch(state, batch) {
    for (const fill of batch.fills) {
      if (fill.side === 'buy') pendingBuys.delete(fill.symbol);
      else pendingSells.delete(fill.symbol);
      if (fill.status !== 'filled') continue;
      if (fill.side === 'buy') {
        entries.set(fill.symbol, { entry: BigInt(fill.price), filledAt: fill.fill_bar });
      } else {
        entries.delete(fill.symbol);
        lastExit.set(fill.symbol, batch.seq);
      }
    }

    const changed = new Set();
    for (const bar of batch.bars) {
      const points = history.get(bar.symbol) ?? [];
      points.push({ close: BigInt(bar.c), seq: batch.seq });
      if (points.length > 96) points.shift();
      history.set(bar.symbol, points);
      changed.add(bar.symbol);
    }
    if (state.warmingUp) return [];

    const orders = [];
    const candidates = [];

    for (const symbol of changed) {
      const points = history.get(symbol);
      const current = points[points.length - 1];
      const heldQty = closeQuantity(state, symbol);
      const trade = entries.get(symbol);

      if (heldQty > 0n) {
        if (!trade || pendingSells.has(symbol)) continue;
        const gain = pctBps(current.close, trade.entry);
        const age = batch.seq - trade.filledAt;
        const p3 = pointAt(points, batch.seq - 3);
        const threeHourMove = p3 ? pctBps(current.close, p3.close) : 0n;
        const take = gain >= TAKE_PROFIT;
        const stop = gain <= STOP_LOSS;
        const timed = age >= MAX_HOLD;
        const momentumFail = gain >= QUICK_BAIL_GAIN && threeHourMove <= -250n;
        if (take || stop || timed || momentumFail) {
          orders.push({ side: 'sell', symbol, qty: heldQty, max_slippage_bps: MAX_SLIPPAGE_BPS });
          pendingSells.add(symbol);
        }
        continue;
      }

      if (pendingBuys.has(symbol) || pendingSells.has(symbol)) continue;
      const previousExit = lastExit.get(symbol);
      if (previousExit !== undefined && batch.seq - previousExit < COOLDOWN) continue;
      const p24 = pointAt(points, batch.seq - 24);
      const p6 = pointAt(points, batch.seq - 6);
      if (!p24 || !p6) continue;
      const r24 = pctBps(current.close, p24.close);
      const r6 = pctBps(current.close, p6.close);
      if (r24 <= ENTRY_24H && r6 <= ENTRY_6H) {
        candidates.push({ symbol, score: r24 + r6 });
      }
    }

    candidates.sort((a, b) => a.score < b.score ? -1 : a.score > b.score ? 1 : a.symbol.localeCompare(b.symbol));
    const heldCount = state.positions.size;
    let slots = Math.max(0, state.hello.caps.max_open_positions - heldCount);
    const alreadySelling = orders.filter((o) => o.side === 'sell').length;
    slots = Math.min(slots + alreadySelling, state.hello.caps.max_open_positions);
    const spendLimit = state.cash;
    let plannedSpend = 0n;
    for (const candidate of candidates) {
      if (slots <= 0 || orders.length >= state.hello.caps.max_orders_per_bar) break;
      const room = state.weightRoom(candidate.symbol);
      const desired = (state.equity * POSITION_BPS) / BPS;
      const spend = [desired, room, spendLimit - plannedSpend].reduce((a, b) => a < b ? a : b);
      if (spend < BigInt(state.hello.fees.min_notional_quote_units)) continue;
      orders.push({ side: 'buy', symbol: candidate.symbol, notional_quote_units: spend, max_slippage_bps: MAX_SLIPPAGE_BPS });
      plannedSpend += spend;
      pendingBuys.add(candidate.symbol);
      slots--;
    }
    return orders;
  },
});
