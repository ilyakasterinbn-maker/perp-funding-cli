# perp-funding-cli

Zero-dependency Node.js (`>=18`) CLI and ESM library for scanning live **cross-exchange perpetual funding-rate arbitrage spreads** across **Bybit, OKX, and Hyperliquid** — plus exact fee-adjusted liquidation prices.

> **Interactive Browser Dashboard:** [PerpLab Funding Arbitrage Scanner](https://ilyakasterinbn-maker.github.io/hyperliquid-funding-scanner/) · [Liquidation Calculator](https://ilyakasterinbn-maker.github.io/liquidation-calculator/) · [CLMM IL Simulator](https://ilyakasterinbn-maker.github.io/clmm-impermanent-loss/)

## Why?
Most traders compare headline funding rates across exchanges with **different settlement intervals** (Hyperliquid settles every **1 hour**, Bybit & OKX settle every **8 hours**) and ignore round-trip taker fees. `perp-funding-cli` normalizes all rates to an 8-hour basis, accounts for exact VIP-0 taker fees (`4.5 bps` Hyperliquid, `5.0 bps` OKX, `5.5 bps` Bybit), and prints breakeven days and recommended legs.

## Quick Start

```bash
git clone https://github.com/ilyakasterinbn-maker/perp-funding-cli.git
cd perp-funding-cli

# Scan live 3-venue funding spreads (no API keys required)
node bin/perp-funding.mjs scan --min-vol 5000000 --top 15

# JSON output for bots / pipelines
node bin/perp-funding.mjs scan --top 10 --json

# Exact liquidation price & fee breakeven
node bin/perp-funding.mjs liq --sym BTC --side long --lev 10 --margin 1000 --exchange hyperliquid
```

## Library Usage

```js
import { scanCrossExchange, calcFundingArb, calcLiquidation } from './src/index.mjs';

const top = await scanCrossExchange({ minVol: 5_000_000, top: 10, capital: 10_000, leverage: 2 });
console.log(top);
```

## Web Tools & Guides
- [Live Hyperliquid vs Bybit vs OKX Scanner](https://ilyakasterinbn-maker.github.io/hyperliquid-funding-scanner/)
- [Funding Arbitrage Math & Fee Breakeven Guide](https://ilyakasterinbn-maker.github.io/guides/funding-rate-arbitrage-math/)
- [Isolated vs Cross Liquidation Formulas](https://ilyakasterinbn-maker.github.io/guides/isolated-vs-cross-liquidation-formula/)

## License
MIT
