/**
 * Zero-dependency perpetual funding arbitrage, liquidation, cross-chain bridge quote
 * & multi-chain EVM gas scanning library.
 * Live public APIs: Bybit v5, OKX v5, Hyperliquid info, Relay Protocol v2, public EVM RPCs.
 */

export const FEE_RECIPIENT_EVM = '0x04C47BACa7ffb1678ac27a5D1D1f21277851eAf0';
export const DEFAULT_SOL_PREVIEW = '8K6XfMGqYu4URjbsLBrhXjDn3c1mNW3itzXnjk3FcEHG';
export const PERPLAB_URL = 'https://ilyakasterinbn-maker.github.io';

export const VENUES = {
  bybit: { name: 'Bybit', makerBps: 2.0, takerBps: 5.5, fundingHours: 8 },
  okx: { name: 'OKX', makerBps: 2.0, takerBps: 5.0, fundingHours: 8 },
  hyperliquid: { name: 'Hyperliquid', makerBps: 1.5, takerBps: 4.5, fundingHours: 1 },
};

export const CHAINS = {
  base: {
    id: 8453, name: 'Base', nativeSym: 'ETH', rpc: 'https://base-rpc.publicnode.com',
    tokens: {
      USDC: { address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', decimals: 6 },
      ETH: { address: '0x0000000000000000000000000000000000000000', decimals: 18 },
      WETH: { address: '0x4200000000000000000000000000000000000006', decimals: 18 },
    },
  },
  arbitrum: {
    id: 42161, name: 'Arbitrum', nativeSym: 'ETH', rpc: 'https://arbitrum-one-rpc.publicnode.com',
    tokens: {
      USDC: { address: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831', decimals: 6 },
      ETH: { address: '0x0000000000000000000000000000000000000000', decimals: 18 },
      WETH: { address: '0x82aF49447D8a07e3bd95BD0d56f35241523fBab1', decimals: 18 },
    },
  },
  ethereum: {
    id: 1, name: 'Ethereum', nativeSym: 'ETH', rpc: 'https://ethereum-rpc.publicnode.com',
    tokens: {
      USDC: { address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', decimals: 6 },
      USDT: { address: '0xdAC17F958D2ee523a2206206994597C13D831ec7', decimals: 6 },
      ETH: { address: '0x0000000000000000000000000000000000000000', decimals: 18 },
    },
  },
  optimism: {
    id: 10, name: 'Optimism', nativeSym: 'ETH', rpc: 'https://optimism-rpc.publicnode.com',
    tokens: {
      USDC: { address: '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85', decimals: 6 },
      ETH: { address: '0x0000000000000000000000000000000000000000', decimals: 18 },
    },
  },
  polygon: {
    id: 137, name: 'Polygon', nativeSym: 'POL', rpc: 'https://polygon-bor-rpc.publicnode.com',
    tokens: {
      USDC: { address: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359', decimals: 6 },
      POL: { address: '0x0000000000000000000000000000000000000000', decimals: 18 },
    },
  },
  hyperevm: {
    id: 999, name: 'HyperEVM', nativeSym: 'HYPE', rpc: 'https://rpc.hyperliquid.xyz/evm',
    tokens: {
      HYPE: { address: '0x0000000000000000000000000000000000000000', decimals: 18 },
    },
  },
  bnb: {
    id: 56, name: 'BNB Chain', nativeSym: 'BNB', rpc: 'https://bsc-rpc.publicnode.com',
    tokens: {
      BNB: { address: '0x0000000000000000000000000000000000000000', decimals: 18 },
      USDC: { address: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d', decimals: 18 },
      USDT: { address: '0x55d398326f99059fF775485246999027B3197955', decimals: 18 },
    },
  },
  avalanche: {
    id: 43114, name: 'Avalanche', nativeSym: 'AVAX', rpc: 'https://avalanche-c-chain-rpc.publicnode.com',
    tokens: {
      AVAX: { address: '0x0000000000000000000000000000000000000000', decimals: 18 },
      USDC: { address: '0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E', decimals: 6 },
    },
  },
  solana: {
    id: 792703809, name: 'Solana', nativeSym: 'SOL', vmType: 'svm',
    tokens: {
      SOL: { address: '11111111111111111111111111111111', decimals: 9 },
      USDC: { address: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', decimals: 6 },
    },
  },
};

function toAtomic(amount, decimals) {
  const clean = String(amount ?? '').trim();
  if (!/^\d*(?:\.\d*)?$/.test(clean) || clean === '' || clean === '.') {
    throw new Error(`Invalid amount: ${amount}`);
  }
  const [whole = '0', frac = ''] = clean.split('.');
  const val = BigInt(whole || '0') * (10n ** BigInt(decimals)) + BigInt(frac.slice(0, decimals).padEnd(decimals, '0') || '0');
  if (val <= 0n) throw new Error('Amount must be > 0');
  return val.toString();
}

async function fetchJson(url, options = {}, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: ctrl.signal });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(data?.message || `HTTP ${res.status} for ${url}`);
    return data;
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
    fetchBybit().catch(() => new Map()),
    fetchHyperliquid(),
    includeOkx ? fetchOkxTickers().catch(() => new Map()) : Promise.resolve(new Map()),
  ]);

  const candidates = [];
  for (const [base, h] of hl.entries()) {
    const b = bybit.get(base) || null;
    const oTicker = okxTickers.get(base) || null;
    if (!b && !oTicker) continue;
    const maxVol = Math.max(h.volume24h, b?.volume24h || 0, oTicker?.volume24h || 0);
    if (maxVol < minVol) continue;
    const rawSpread = b ? Math.abs(b.funding8h - h.funding8h) : Math.abs(h.funding8h);
    candidates.push({ base, b, h, oTicker, rawSpread });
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
    const quotes = { hyperliquid: c.h };
    if (c.b) quotes.bybit = c.b;
    if (c.o) quotes.okx = c.o;
    const best = findBestArb(quotes, { capital, leverage });
    if (!best) continue;
    results.push({
      base: c.base,
      price: c.h.price || c.b?.price || c.o?.price || 0,
      bybit8h: c.b?.funding8h ?? null,
      hl8h: c.h.funding8h,
      okx8h: c.o?.funding8h ?? null,
      volumeMin24h: Math.min(c.h.volume24h, c.b?.volume24h ?? c.o?.volume24h ?? c.h.volume24h),
      ...best,
    });
  }

  results.sort((a, b) => b.annualizedAprPct - a.annualizedAprPct);
  return results.slice(0, top);
}

export async function quoteBridge({
  fromChain = 'base',
  fromToken = 'USDC',
  toChain = 'arbitrum',
  toToken = 'USDC',
  amount = '100',
  user = FEE_RECIPIENT_EVM,
  recipient,
  feeBps = 30,
} = {}) {
  const fcKey = String(fromChain).toLowerCase();
  const tcKey = String(toChain).toLowerCase();
  const ftKey = String(fromToken).toUpperCase();
  const ttKey = String(toToken).toUpperCase();
  const fc = CHAINS[fcKey];
  const tc = CHAINS[tcKey];
  if (!fc || !tc) throw new Error(`Unsupported chain. Use: ${Object.keys(CHAINS).join(', ')}`);
  const ft = fc.tokens[ftKey];
  const tt = tc.tokens[ttKey];
  if (!ft || !tt) throw new Error(`Unsupported token pair for ${fcKey}:${ftKey} -> ${tcKey}:${ttKey}`);

  const payload = {
    user,
    originChainId: fc.id,
    destinationChainId: tc.id,
    originCurrency: ft.address,
    destinationCurrency: tt.address,
    amount: toAtomic(amount, ft.decimals),
    tradeType: 'EXACT_INPUT',
    appFees: [{ recipient: FEE_RECIPIENT_EVM, fee: String(feeBps) }],
  };
  if (recipient) payload.recipient = recipient;
  else if (tc.vmType === 'svm') payload.recipient = DEFAULT_SOL_PREVIEW;

  const q = await fetchJson('https://api.relay.link/quote/v2', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }, 12_000);

  return {
    route: `${fc.name} ${ftKey} -> ${tc.name} ${ttKey}`,
    amountIn: String(amount),
    amountOut: q?.details?.currencyOut?.amountFormatted || null,
    outUsd: Number(q?.details?.currencyOut?.amountUsd || 0),
    inUsd: Number(q?.details?.currencyIn?.amountUsd || 0),
    gasRelayerUsd: Number(q?.fees?.gas?.amountUsd || 0) + Number(q?.fees?.relayer?.amountUsd || 0),
    routingFeeUsd: Number(q?.fees?.app?.amountUsd || 0),
    routingFeeBps: feeBps,
    etaSec: Number(q?.details?.timeEstimate || 0),
    executeUrl: `${PERPLAB_URL}/swap/?fromChain=${fc.id}&fromToken=${ftKey}&toChain=${tc.id}&toToken=${ttKey}&amount=${encodeURIComponent(amount)}`,
  };
}

export async function scanMultichainGas(address) {
  const clean = String(address || '').trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(clean)) throw new Error('Invalid 0x EVM address');
  const balData = `0x70a08231000000000000000000000000${clean.toLowerCase().slice(2)}`;
  const evmChains = Object.entries(CHAINS).filter(([, c]) => c.rpc && c.vmType !== 'svm');

  const [bybit, hl, ...results] = await Promise.all([
    fetchBybit().catch(() => new Map()),
    fetchHyperliquid().catch(() => new Map()),
    ...evmChains.map(async ([key, c]) => {
      const rpcCall = (method, params) => fetchJson(c.rpc, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', method, params, id: 1 }),
      }, 6500);
      try {
        const [natRes, usdcRes] = await Promise.all([
          rpcCall('eth_getBalance', [clean, 'latest']),
          c.tokens.USDC ? rpcCall('eth_call', [{ to: c.tokens.USDC.address, data: balData }, 'latest']).catch(() => ({ result: '0x0' })) : Promise.resolve({ result: '0x0' }),
        ]);
        const native = Number(BigInt(natRes?.result || '0x0')) / 1e18;
        const usdcRaw = usdcRes?.result && usdcRes.result !== '0x' ? BigInt(usdcRes.result) : 0n;
        const usdc = Number(usdcRaw) / (10 ** (c.tokens.USDC?.decimals ?? 6));
        return { key, name: c.name, nativeSym: c.nativeSym, ok: true, native, usdc };
      } catch (e) {
        return { key, name: c.name, nativeSym: c.nativeSym, ok: false, error: e.message, native: 0, usdc: 0 };
      }
    }),
  ]);

  const priceOf = (sym) => {
    if (sym === 'POL') return bybit.get('POL')?.price || bybit.get('MATIC')?.price || 0.25;
    return hl.get(sym)?.price || bybit.get(sym)?.price || 0;
  };

  return {
    address: clean,
    refuelUrl: `${PERPLAB_URL}/gas-refuel/`,
    chains: results.map((r) => {
      const gasUsd = r.ok ? r.native * priceOf(r.nativeSym) : 0;
      return { ...r, gasUsd, lowGas: r.ok && gasUsd < 2 };
    }),
  };
}
