#!/usr/bin/env node
/**
 * Optional hourly Telegram / Discord alert dispatcher using scanCrossExchange().
 */
import { PERPLAB_URL, scanCrossExchange } from './index.mjs';

const dryRun = process.argv.includes('--dry-run');
const minApr = Number(process.env.MIN_APR || '40');
const minVol = Number(process.env.MIN_VOL_USD || '5000000');

async function main() {
  const rows = await scanCrossExchange({ minVol, top: 10 });
  const hits = rows.filter((r) => r.annualizedAprPct >= minApr);
  if (!hits.length) {
    console.log(`No funding spreads >= ${minApr}% APR found.`);
    return;
  }
  const msg = [
    `PerpLab Funding Arb Alert (>= ${minApr}% APR, >= $${(minVol / 1e6).toFixed(0)}M vol)`,
    '',
    ...hits.map((r) => `${r.base}: ${r.annualizedAprPct.toFixed(1)}% APR (${r.spreadBps8h.toFixed(2)} bps/8h) | BE ${Number.isFinite(r.breakevenDays) ? r.breakevenDays.toFixed(1) + 'd' : 'inf'} | ${r.longVenue} -> ${r.shortVenue}`),
    '',
    `Scanner: ${PERPLAB_URL}/hyperliquid-funding-scanner/`,
    `Bridge : ${PERPLAB_URL}/bridge-fee-calculator/`,
  ].join('\n');
  console.log(msg);
  if (dryRun) return;

  if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) {
    await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text: msg, disable_web_page_preview: true }),
    });
  }
  if (process.env.DISCORD_WEBHOOK_URL) {
    await fetch(process.env.DISCORD_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: msg }),
    });
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
