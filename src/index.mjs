/**
 * Zero-dependency perpetual funding arbitrage & liquidation math library.
 * Live public feeds: Bybit v5, OKX v5, Hyperliquid info API.
 */

export const VENUES = {
  bybit: { name: 'Bybit', makerBps: 2.0, takerBps: 5.5, fundingHours: 8 },
  okx: { name: 'OKX', makerBps: 2.0, takerBps: 5.0, fundingHours: 8 },
  hyperliquid: { name: 'Hyperliquid', makerBps: 1.5, takerBps: 4.5, fundingHours: 1 },
};

async function fetchJson(url, options = {}, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchBybit() {
  const json = await fetchJson('https://api.bybit.com/v5/market/tickers?category=linear');
  const map = new Map();
  for (const row of (json?.result?.list || [])) {
    if (!row.symbol?.endsWith('USDT')) continue;
    const base = row.symbol.slice(0, -4);
    map.set(base, {
      venue: 'bybit',
      base,
      price: Number(row.lastPrice) || 0,
      funding8h: Number(row.fundingRate) || 0,
      volume24h: Number(row.turnover24h) || 0,
      openInterestUsd: Number(row.openInterestValue) || 0,
    });
  }
  return map;
}

export async function fetchHyperliquid() {
  const json = await fetchJson('https://api.hyperliquid.xyz/info', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'metaAndAssetCtxs' }),
  });
  const map = new Map();
  const universe = json?.[0]?.universe || [];
  const ctxs = json?.[1] || [];
  for (let i = 0; i < universe.length; i++) {
    const u = universe[i];
    const c = ctxs[i];
    if (!u || !c) continue;
    const price = Number(c.markPx || c.midPx || c.oraclePx) || 0;
    const funding1h = Number(c.funding) || 0;
    map.set(u.name, {
      venue: 'hyperliquid',
      base: u.name,
      price,
      funding1h,
      funding8h: funding1h * 8,
      volume24h: Number(c.dayNtlVlm) || 0,
      openInterestUsd: (Number(c.openInterest) || 0) * price,
      maxLeverage: Number(u.maxLeverage) || 20,
    });
  }
  return map;
}

export async function fetchOkxTickers() {
  const json = await fetchJson('https://www.okx.com/api/v5/market/tickers?instType=SWAP');
  const map = new Map();
  for (const row of (json?.data || [])) {
    if (!row.instId?.endsWith('-USDT-SWAP')) continue;
    const base = row.instId.replace('-USDT-SWAP', '');
    const price = Number(row.last) || 0;
    map.set(base, {
      venue: 'okx',
      base,
      instId: row.instId,
      price,
      volume24h: (Number(row.volCcy24h) || 0) * price,
    });
  }
  return map;
}

export async function fetchOkxFunding(base) {
  try {
    const json = await fetchJson(
      `https://www.okx.com/api/v5/public/funding-rate?instId=${encodeURIComponent(base)}-USDT-SWAP`,
      {},
      5000
    );
    const row = json?.data?.[0];
    return row ? Number(row.fundingRate) : null;
  } catch {
    return null;
  }
}

export function calcFundingArb({
  rateA8h,
  rateB8h,
  venueA = 'bybit',
  venueB = 'hyperliquid',
  capital = 10000,
  leverage = 2,
  takerBpsA,
  takerBpsB,
}) {
  const feeA = takerBpsA ?? VENUES[venueA]?.takerBps ?? 5.5;
  const feeB = takerBpsB ?? VENUES[venueB]?.takerBps ?? 4.5;
  const nameA = VENUES[venueA]?.name ?? venueA;
  const nameB = VENUES[venueB]?.name ?? venueB;

  const cap = Math.max(0, Number(capital) || 0);
  const lev = Math.max(1, Number(leverage) || 1);
  const legNotional = (cap / 2) * lev;
  const spread8h = Number(rateA8h) - Number(rateB8h);
  const absSpread8h = Math.abs(spread8h);
  const shortVenue = spread8h >= 0 ? nameA : nameB;
  const longVenue = spread8h >= 0 ? nameB : nameA;

  const incomePer8h = legNotional * absSpread8h;
  const incomePerDay = incomePer8h * 3;
  const annualizedAprPct = cap > 0 ? ((incomePerDay * 365) / cap) * 100 : 0;
  const roundTripFee = 2 * legNotional * ((feeA + feeB) / 10000);
  const breakevenDays = incomePerDay > 0 ? roundTripFee / incomePerDay : Infinity;
  const net30d = incomePerDay * 30 - roundTripFee;

  return {
    legNotional,
    spread8h,
    absSpread8h,
    spreadBps8h: absSpread8h * 10000,
    shortVenue,
    longVenue,
    incomePer8h,
    incomePerDay,
    annualizedAprPct,
    roundTripFee,
    breakevenDays,
    net30d,
  };
}

export function findBestArb(quotesByVenue, { capital = 10000, leverage = 2 } = {}) {
  const entries = Object.entries(quotesByVenue).filter(
    ([, q]) => q && Number.isFinite(q.funding8h)
  );
  if (entries.length < 2) return null;
  let best = null;
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const [vA, qA] = entries[i];
      const [vB, qB] = entries[j];
      const arb = calcFundingArb({
        rateA8h: qA.funding8h,
        rateB8h: qB.funding8h,
        venueA: vA,
        venueB: vB,
        capital,
        leverage,
      });
      if (!best || arb.annualizedAprPct > best.annualizedAprPct) {
        best = { ...arb, venueA: vA, venueB: vB };
      }
    }
  }
  return best;
}

export function calcLiquidation({
  side = 'long',
  entry,
  leverage = 10,
  margin = 1000,
  exchange = 'hyperliquid',
  mmr = 0.005,
  orderType = 'taker',
}) {
  const v = VENUES[exchange] || VENUES.bybit;
  const isLong = String(side).toLowerCase() === 'long';
  const lev = Math.max(1, Number(leverage) || 1);
  const entryPx = Math.max(1e-12, Number(entry) || 1);
  const initMargin = Math.max(0, Number(margin) || 0);
  const notional = initMargin * lev;
  const qty = notional / entryPx;
  const feeRate = (orderType === 'maker' ? v.makerBps : v.takerBps) / 10000;
  const entryFee = notional * feeRate;
  const roundTripFee = 2 * notional * feeRate;

  const liqPrice = isLong
    ? Math.max(0, (notional - initMargin + entryFee) / (qty * (1 - mmr)))
    : Math.max(0, (notional + initMargin - entryFee) / (qty * (1 + mmr)));
  const distPct = Math.abs(((liqPrice - entryPx) / entryPx) * 100);
  const dir = isLong ? 1 : -1;
  const breakevenPrice = Math.max(0, (dir * notional + entryFee) / (qty * (dir - feeRate)));

  return {
    exchange: v.name,
    side: isLong ? 'long' : 'short',
    notional,
    entryFee,
    roundTripFee,
    liqPrice,
    distPct,
    breakevenPrice,
  };
}

export async function scanCrossExchange({
  minVol = 5_000_000,
  top = 15,
  capital = 10000,
  leverage = 2,
  includeOkx = true,
} = {}) {
  const [bybit, hl, okxTickers] = await Promise.all([
    fetchBybit(),
    fetchHyperliquid(),
    includeOkx ? fetchOkxTickers().catch(() => new Map()) : Promise.resolve(new Map()),
  ]);

  const candidates = [];
  for (const [base, h] of hl.entries()) {
    const b = bybit.get(base);
    if (!b) continue;
    if (h.volume24h < minVol && b.volume24h < minVol) continue;
    const rawSpread = Math.abs(b.funding8h - h.funding8h);
    candidates.push({ base, b, h, oTicker: okxTickers.get(base) || null, rawSpread });
  }
  candidates.sort((x, y) => y.rawSpread - x.rawSpread);

  const shortlist = candidates.slice(0, Math.max(top * 2, 20));
  if (includeOkx) {
    await Promise.all(
      shortlist.slice(0, 15).filter((c) => c.oTicker).map(async (c) => {
        const rate = await fetchOkxFunding(c.base);
        if (rate !== null && Number.isFinite(rate)) {
          c.o = { venue: 'okx', base: c.base, price: c.oTicker.price, funding8h: rate, volume24h: c.oTicker.volume24h };
        }
      })
    );
  }

  const results = [];
  for (const c of shortlist) {
    const quotes = { bybit: c.b, hyperliquid: c.h };
    if (c.o) quotes.okx = c.o;
    const best = findBestArb(quotes, { capital, leverage });
    if (!best) continue;
    results.push({
      base: c.base,
      price: c.h.price || c.b.price,
      bybit8h: c.b.funding8h,
      hl8h: c.h.funding8h,
      okx8h: c.o?.funding8h ?? null,
      volumeMin24h: Math.min(c.b.volume24h, c.h.volume24h),
      ...best,
    });
  }

  results.sort((a, b) => b.annualizedAprPct - a.annualizedAprPct);
  return results.slice(0, top);
}
