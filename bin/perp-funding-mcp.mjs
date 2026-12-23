#!/usr/bin/env node
/**
 * Zero-dependency stdio MCP (Model Context Protocol) server for perp-funding-cli v2.0.0.
 * Newline-delimited JSON-RPC 2.0 transport per MCP specification.
 */
import readline from 'node:readline';
import { calcLiquidation, quoteBridge, scanCrossExchange, scanMultichainGas } from '../src/index.mjs';

const SERVER_INFO = { name: 'perp-funding-mcp', version: '2.0.0' };
const TOOLS = [
  {
    name: 'scan_funding_arbitrage',
    description: 'Scan live cross-exchange perpetual funding-rate spreads across Bybit, OKX, and Hyperliquid (1h rates normalized to 8h) with VIP-0 fee breakeven days.',
    inputSchema: {
      type: 'object',
      properties: {
        minVol: { type: 'number', description: 'Minimum 24h volume USD (default 5000000)' },
        top: { type: 'number', description: 'Number of top spreads to return (default 10)' },
        capital: { type: 'number', description: 'Total capital USD split 50/50 (default 10000)' },
        leverage: { type: 'number', description: 'Leverage per leg (default 2)' },
      },
    },
  },
  {
    name: 'calculate_liquidation',
    description: 'Calculate exact isolated perpetual liquidation price, round-trip fees, and breakeven exit for Bybit, OKX, or Hyperliquid.',
    inputSchema: {
      type: 'object',
      properties: {
        sym: { type: 'string', description: 'Symbol e.g. BTC' },
        side: { type: 'string', enum: ['long', 'short'] },
        entry: { type: 'number', description: 'Entry price USD' },
        leverage: { type: 'number', description: 'Leverage multiplier (default 10)' },
        margin: { type: 'number', description: 'Isolated margin USD (default 1000)' },
        exchange: { type: 'string', enum: ['hyperliquid', 'bybit', 'okx'] },
        mmr: { type: 'number', description: 'Maintenance margin rate (default 0.005)' },
      },
      required: ['entry'],
    },
  },
  {
    name: 'quote_cross_chain_bridge',
    description: 'Get a live Relay Protocol v2 bridge/swap quote across Base, Arbitrum, Ethereum, Optimism, Polygon, HyperEVM, BNB Chain, Avalanche, and Solana (0.30% disclosed UI fee) plus a direct web execution link.',
    inputSchema: {
      type: 'object',
      properties: {
        fromChain: { type: 'string', description: 'base | arbitrum | ethereum | optimism | polygon | hyperevm | bnb | avalanche' },
        fromToken: { type: 'string', description: 'USDC | ETH | WETH | USDT | POL | HYPE | BNB | AVAX' },
        toChain: { type: 'string', description: 'base | arbitrum | ethereum | optimism | polygon | hyperevm | bnb | avalanche | solana' },
        toToken: { type: 'string', description: 'USDC | ETH | WETH | USDT | POL | HYPE | BNB | AVAX | SOL' },
        amount: { type: 'string', description: 'Input amount in human units e.g. "250"' },
        recipient: { type: 'string', description: 'Optional destination address (Solana base58 for Solana routes)' },
      },
      required: ['fromChain', 'fromToken', 'toChain', 'toToken', 'amount'],
    },
  },
  {
    name: 'scan_multichain_wallet',
    description: 'Read-only scan of native gas balances and USDC across 8 EVM chains (Ethereum, Base, Arbitrum, Optimism, Polygon, HyperEVM, BNB, Avalanche) with low-gas flags and 1-click refuel URL.',
    inputSchema: {
      type: 'object',
      properties: {
        address: { type: 'string', description: '0x EVM wallet address' },
      },
      required: ['address'],
    },
  },
];

function send(obj) {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
}

async function handleCallTool(name, args = {}) {
  switch (name) {
    case 'scan_funding_arbitrage':
      return await scanCrossExchange({
        minVol: args.minVol ?? 5_000_000,
        top: args.top ?? 10,
        capital: args.capital ?? 10_000,
        leverage: args.leverage ?? 2,
      });
    case 'calculate_liquidation':
      return {
        sym: String(args.sym || 'BTC').toUpperCase(),
        ...calcLiquidation({
          side: args.side || 'long',
          entry: Number(args.entry),
          leverage: Number(args.leverage ?? 10),
          margin: Number(args.margin ?? 1000),
          exchange: args.exchange || 'hyperliquid',
          mmr: Number(args.mmr ?? 0.005),
        }),
      };
    case 'quote_cross_chain_bridge':
      return await quoteBridge(args);
    case 'scan_multichain_wallet':
      return await scanMultichainGas(args.address);
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try { req = JSON.parse(trimmed); } catch {
    send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    return;
  }
  const { id, method, params } = req;
  if (method === 'notifications/initialized') return;
  if (method === 'initialize') {
    send({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
      },
    });
    return;
  }
  if (method === 'ping') {
    send({ jsonrpc: '2.0', id, result: {} });
    return;
  }
  if (method === 'tools/list') {
    send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    return;
  }
  if (method === 'tools/call') {
    try {
      const data = await handleCallTool(params?.name, params?.arguments);
      send({
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] },
      });
    } catch (e) {
      send({
        jsonrpc: '2.0',
        id,
        result: { isError: true, content: [{ type: 'text', text: `Error: ${e.message}` }] },
      });
    }
    return;
  }
  if (id !== undefined) {
    send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
  }
});
