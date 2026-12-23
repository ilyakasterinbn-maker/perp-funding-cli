import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { calcFundingArb, calcLiquidation, findBestArb } from './src/index.mjs';

// 1. Hyperliquid 1h -> 8h normalization check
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
assert.ok(Math.abs(arb.annualizedAprPct - 32.85) < 0.05);
assert.ok(Math.abs(arb.roundTripFee - 20.0) < 1e-6);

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

// 4. Stdio MCP Server JSON-RPC 2.0 integration test
const mcp = spawn(process.execPath, ['bin/perp-funding-mcp.mjs'], { stdio: ['pipe', 'pipe', 'inherit'] });
const responses = [];
let buf = '';
mcp.stdout.on('data', (chunk) => {
  buf += chunk.toString();
  const lines = buf.split('\n');
  buf = lines.pop();
  for (const l of lines) if (l.trim()) responses.push(JSON.parse(l));
});

const send = (obj) => mcp.stdin.write(`${JSON.stringify(obj)}\n`);
send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
send({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
send({
  jsonrpc: '2.0',
  id: 3,
  method: 'tools/call',
  params: { name: 'calculate_liquidation', arguments: { sym: 'BTC', side: 'long', entry: 100000, leverage: 10, margin: 1000, exchange: 'hyperliquid' } },
});

await new Promise((resolve) => setTimeout(resolve, 600));
mcp.kill();

assert.equal(responses.length, 3, `Expected 3 MCP responses, got ${responses.length}`);
assert.equal(responses[0].result.serverInfo.version, '2.0.0');
assert.equal(responses[1].result.tools.length, 4);
const liqJson = JSON.parse(responses[2].result.content[0].text);
assert.equal(liqJson.exchange, 'Hyperliquid');
assert.ok(liqJson.liqPrice > 90000 && liqJson.liqPrice < 91000);

console.log('ALL perp-funding-cli v2.0.0 + MCP TESTS PASSED');
