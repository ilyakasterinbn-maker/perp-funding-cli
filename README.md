# perp-funding-cli v2.0.0

Zero-dependency **CLI, ESM library, stdio MCP server & free GitHub Actions alert bot** for:
1. **3-Venue Perpetual Funding Arbitrage** (`Hyperliquid` 1h normalized to 8h, `Bybit v5`, `OKX v5`) with VIP-0 taker fees & breakeven days.
2. **Exact Liquidation & Fee Calculator** (`Hyperliquid`, `Bybit`, `OKX`).
3. **9-Chain Cross-Chain Bridge Quotes** (`Relay Protocol v2` across Base, Arbitrum, Ethereum, Optimism, Polygon, HyperEVM, BNB Chain, Avalanche, and Solana; disclosed `0.30%` routing fee on web execution links).
4. **8-Chain Read-Only EVM Gas & USDC Wallet Scanner** (`eth_getBalance` + ERC-20 `balanceOf`).

> **Interactive Web Suite:** [Hyperliquid Arb Scanner](https://ilyakasterinbn-maker.github.io/hyperliquid-funding-scanner/) · [9-Chain Bridge & Solana Swap](https://ilyakasterinbn-maker.github.io/swap/) · [8-Chain Wallet & Gas Scanner](https://ilyakasterinbn-maker.github.io/wallet-scanner/) · [MEV-Protected CoW Swap](https://ilyakasterinbn-maker.github.io/mev-swap/) · [Bridge Fee Comparator](https://ilyakasterinbn-maker.github.io/bridge-fee-calculator/)

## Quick Start (Zero Dependencies, Node >= 18)

```bash
git clone https://github.com/ilyakasterinbn-maker/perp-funding-cli.git
cd perp-funding-cli

# 1. Live 3-venue funding arbitrage scan
node bin/perp-funding.mjs scan --min-vol 5000000 --top 15

# 2. Exact liquidation price
node bin/perp-funding.mjs liq --sym BTC --side long --lev 10 --margin 1000 --exchange hyperliquid

# 3. Live cross-chain bridge quote (incl. HyperEVM & Solana)
node bin/perp-funding.mjs bridge-quote --from base:USDC --to hyperevm:HYPE --amount 100
node bin/perp-funding.mjs bridge-quote --from base:USDC --to solana:SOL --amount 100

# 4. Read-only 8-chain EVM gas & USDC wallet scanner
node bin/perp-funding.mjs gas-check --address 0x04C47BACa7ffb1678ac27a5D1D1f21277851eAf0
```

## MCP Server (Claude Desktop / Cursor / Windsurf / AI Agents)

Exposes 4 live tools: `scan_funding_arbitrage`, `calculate_liquidation`, `quote_cross_chain_bridge`, `scan_multichain_wallet`. Manifest: [`server.json`](./server.json). Zero API keys required.

```json
{
  "mcpServers": {
    "perp-funding": {
      "command": "node",
      "args": ["/path/to/perp-funding-cli/bin/perp-funding-mcp.mjs"]
    }
  }
}
```

Works identically in Claude Desktop (`claude_desktop_config.json`), Cursor (`.cursor/mcp.json`), and Windsurf (`~/.codeium/windsurf/mcp_config.json`).

## Free Hourly Funding Alerts (GitHub Actions)
1. Fork this repository.
2. Add `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID` (and/or `DISCORD_WEBHOOK_URL`) under **Settings → Secrets and variables → Actions**.
3. Uncomment the `schedule:` block in `.github/workflows/funding-alerts.yml` (disabled by default so the template repo doesn't run unconfigured) and enable **Hourly Funding Rate Alerts** in the **Actions** tab.

## License
MIT
