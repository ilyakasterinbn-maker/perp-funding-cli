#!/usr/bin/env node
import { calcLiquidation, fetchBybit, fetchHyperliquid, scanCrossExchange } from '../src/index.mjs';

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) args[k] = true;
      else { args[k] = next; i++; }
    } else {
      args._.push(a);
    }
  }
  return args;
}

const fmtPct = (x, d = 4) => (x === null || !Number.isFinite(x) ? '   —    ' : `${x >= 0 ? '+' : ''}${(x * 100).toFixed(d)}%`);
const fmtPx = (x) => (x >= 1000 ? `$${x.toFixed(2)}` : x >= 1 ? `$${x.toFixed(4)}` : `$${x.toFixed(6)}`);

function printHelp() {
  console.log(`perp-funding — Cross-exchange perpetual funding arbitrage & liquidation CLI

Usage:
  perp-funding scan [--min-vol 5000000] [--top 15] [--capital 10000] [--lev 2] [--json]
  perp-funding liq  --sym BTC [--side long|short] [--entry <px>] [--lev 10] [--margin 1000] [--exchange hyperliquid|bybit|okx] [--mmr 0.005] [--json]

Interactive web dashboard:
  https://ilyakasterinbn-maker.github.io/hyperliquid-funding-scanner/`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0] || 'scan';

  if (cmd === 'help' || args.help || args.h) {
    printHelp();
    return;
  }

  if (cmd === 'scan') {
    const minVol = Number(args['min-vol'] ?? 5_000_000);
    const top = Number(args.top ?? 15);
    const capital = Number(args.capital ?? 10_000);
    const leverage = Number(args.lev ?? 2);
    const includeOkx = !args['no-okx'];
    const rows = await scanCrossExchange({ minVol, top, capital, leverage, includeOkx });

    if (args.json) {
      console.log(JSON.stringify(rows, null, 2));
      return;
    }

    console.log(`\nPerpLab Live 3-Venue Funding Spreads (Bybit / OKX / Hyperliquid) | Cap: $${capital} | Lev: ${leverage}x\n`);
    console.log('SYMBOL     PRICE         BYBIT 8h    HL 8h       OKX 8h      SPREAD      APR%     BE(d)   LONG -> SHORT');
    console.log('-'.repeat(106));
    for (const r of rows) {
      const be = Number.isFinite(r.breakevenDays) ? r.breakevenDays.toFixed(1).padStart(5) : '  inf';
      console.log(
        `${r.base.padEnd(10)} ${fmtPx(r.price).padEnd(13)} ${fmtPct(r.bybit8h).padEnd(11)} ${fmtPct(r.hl8h).padEnd(11)} ${fmtPct(r.okx8h).padEnd(11)} ${r.spreadBps8h.toFixed(2).padStart(5)} bps  ${r.annualizedAprPct.toFixed(1).padStart(6)}%  ${be}   ${r.longVenue} -> ${r.shortVenue}`
      );
    }
    console.log('\nInteractive UI: https://ilyakasterinbn-maker.github.io/hyperliquid-funding-scanner/\n');
    return;
  }

  if (cmd === 'liq') {
    const sym = String(args.sym || 'BTC').toUpperCase();
    const exchange = String(args.exchange || 'hyperliquid').toLowerCase();
    let entry = args.entry ? Number(args.entry) : 0;
    if (!entry) {
      const map = exchange === 'hyperliquid' ? await fetchHyperliquid() : await fetchBybit();
      entry = map.get(sym)?.price || 0;
      if (!entry) throw new Error(`Could not fetch live price for ${sym}; pass --entry <price>`);
    }
    const res = calcLiquidation({
      side: args.side || 'long',
      entry,
      leverage: Number(args.lev ?? 10),
      margin: Number(args.margin ?? 1000),
      exchange,
      mmr: Number(args.mmr ?? 0.005),
      orderType: args.order || 'taker',
    });
    if (args.json) {
      console.log(JSON.stringify({ sym, entry, ...res }, null, 2));
      return;
    }
    console.log(`\n${sym} ${res.side.toUpperCase()} on ${res.exchange} | Entry: ${fmtPx(entry)} | Notional: $${res.notional.toFixed(2)}`);
    console.log(`Est. Liquidation : ${fmtPx(res.liqPrice)} (${res.distPct.toFixed(2)}% move)`);
    console.log(`Breakeven Exit   : ${fmtPx(res.breakevenPrice)}`);
    console.log(`Round-Trip Fees  : $${res.roundTripFee.toFixed(2)}`);
    console.log('\nFull calculator  : https://ilyakasterinbn-maker.github.io/liquidation-calculator/\n');
    return;
  }

  printHelp();
  process.exitCode = 1;
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
