import assert from 'node:assert/strict';
import { calcFundingArb, calcLiquidation, findBestArb } from './src/index.mjs';

// 1. Hyperliquid 1h -> 8h normalization check (0.00005/hr == 0.0004/8h)
const hl8h = 0.00005 * 8;
const arb = calcFundingArb({
  rateA8h: hl8h,
  rateB8h: 0.0001,
  venueA: 'hyperliquid',
  venueB: 'bybit',
  capital: 10000,
  leverage: 2,
});
assert.equal(arb.shortVenue, 'Hyperliquid');
assert.equal(arb.longVenue, 'Bybit');
assert.ok(Math.abs(arb.spreadBps8h - 3.0) < 1e-6);
assert.ok(Math.abs(arb.annualizedAprPct - 32.85) < 0.05, `Unexpected APR: ${arb.annualizedAprPct}`);
assert.ok(Math.abs(arb.roundTripFee - 20.0) < 1e-6, `Expected $20 fee (4.5+5.5 bps * 2 * 10k), got ${arb.roundTripFee}`);

// 2. Best 3-venue spread picker
const best = findBestArb({
  bybit: { funding8h: 0.0001 },
  okx: { funding8h: -0.0001 },
  hyperliquid: { funding8h: 0.0003 },
});
assert.equal(best.shortVenue, 'Hyperliquid');
assert.equal(best.longVenue, 'OKX');
assert.ok(Math.abs(best.spreadBps8h - 4.0) < 1e-6);

// 3. Liquidation check
const liqLong = calcLiquidation({ side: 'long', entry: 100000, leverage: 10, margin: 1000, exchange: 'hyperliquid', mmr: 0.005 });
assert.ok(liqLong.liqPrice > 90000 && liqLong.liqPrice < 91000);
assert.ok(Math.abs(liqLong.roundTripFee - 9.0) < 1e-6);

const liqShort = calcLiquidation({ side: 'short', entry: 100000, leverage: 10, margin: 1000, exchange: 'bybit', mmr: 0.005 });
assert.ok(liqShort.liqPrice > 108500 && liqShort.liqPrice < 110000);

console.log('ALL perp-funding-cli TESTS PASSED');
