#!/usr/bin/env node
import { calcLiquidation, fetchBybit, fetchHyperliquid, quoteBridge, scanCrossExchange, scanMultichainGas } from '../src/index.mjs';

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
  console.log(`perp-funding v2.0.0 — Funding arbitrage, liquidation, bridge quote & gas CLI

Usage:
  perp-funding scan         [--min-vol 5000000] [--top 15] [--capital 10000] [--lev 2] [--json]
  perp-funding liq          --sym BTC [--side long|short] [--entry <px>] [--lev 10] [--margin 1000] [--exchange hyperliquid|bybit|okx] [--mmr 0.005] [--json]
  perp-funding bridge-quote --from base:USDC --to arbitrum:USDC --amount 250 [--recipient <addr>] [--json]
  perp-funding gas-check    --address <0x...> [--json]

MCP Server (stdio):
  perp-funding-mcp

Interactive web suite:
  https://ilyakasterinbn-maker.github.io/`);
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
    const rows = await scanCrossExchange({ minVol, top, capital, leverage, includeOkx: !args['no-okx'] });
    if (args.json) { console.log(JSON.stringify(rows, null, 2)); return; }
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
    if (args.json) { console.log(JSON.stringify({ sym, entry, ...res }, null, 2)); return; }
    console.log(`\n${sym} ${res.side.toUpperCase()} on ${res.exchange} | Entry: ${fmtPx(entry)} | Notional: $${res.notional.toFixed(2)}`);
    console.log(`Est. Liquidation : ${fmtPx(res.liqPrice)} (${res.distPct.toFixed(2)}% move)`);
    console.log(`Breakeven Exit   : ${fmtPx(res.breakevenPrice)}`);
    console.log(`Round-Trip Fees  : $${res.roundTripFee.toFixed(2)}`);
    console.log('\nFull calculator  : https://ilyakasterinbn-maker.github.io/liquidation-calculator/\n');
    return;
  }

  if (cmd === 'bridge-quote') {
    const [fromChain = 'base', fromToken = 'USDC'] = String(args.from || 'base:USDC').split(':');
    const [toChain = 'arbitrum', toToken = 'USDC'] = String(args.to || 'arbitrum:USDC').split(':');
    const q = await quoteBridge({
      fromChain,
      fromToken,
      toChain,
      toToken,
      amount: String(args.amount || '100'),
      recipient: args.recipient,
    });
    if (args.json) { console.log(JSON.stringify(q, null, 2)); return; }
    console.log(`\nRelay v2 Quote: ${q.route}`);
    console.log(`Input           : ${q.amountIn} ${fromToken.toUpperCase()} (~$${q.inUsd.toFixed(2)})`);
    console.log(`Est. Output     : ${q.amountOut} ${toToken.toUpperCase()} (~$${q.outUsd.toFixed(2)})`);
    console.log(`Gas + Relayer   : $${q.gasRelayerUsd.toFixed(4)}`);
    console.log(`Routing Fee     : $${q.routingFeeUsd.toFixed(4)} (${(q.routingFeeBps / 100).toFixed(2)}%)`);
    console.log(`Settlement ETA  : ~${Math.max(1, Math.round(q.etaSec))}s`);
    console.log(`Execute in Web  : ${q.executeUrl}\n`);
    return;
  }

  if (cmd === 'gas-check') {
    const address = args.address || args._[1];
    if (!address) throw new Error('Pass --address <0x...>');
    const res = await scanMultichainGas(address);
    if (args.json) { console.log(JSON.stringify(res, null, 2)); return; }
    console.log(`\n8-Chain EVM Gas & USDC Scan: ${res.address}\n`);
    console.log('CHAIN          NATIVE GAS            GAS USD    USDC         STATUS');
    console.log('-'.repeat(72));
    for (const c of res.chains) {
      if (!c.ok) {
        console.log(`${c.name.padEnd(14)} ERROR: ${c.error}`);
        continue;
      }
      console.log(
        `${c.name.padEnd(14)} ${(c.native.toFixed(5) + ' ' + c.nativeSym).padEnd(21)} $${c.gasUsd.toFixed(2).padEnd(9)} $${c.usdc.toFixed(2).padEnd(11)} ${c.lowGas ? 'LOW GAS' : 'OK'}`
      );
    }
    console.log(`\nRefuel in 1 click: ${res.refuelUrl}\n`);
    return;
  }

  printHelp();
  process.exitCode = 1;
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
