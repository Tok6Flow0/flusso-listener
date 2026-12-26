// Offline teaching example for whole-cent synthetic USD closes only. No account data.
import sample from './example.v1.json' with { type: 'json' };

export function exampleNetCents(report) {
  if (report?.version !== 1 || report.kind !== 'synthetic' || report.hasMore !== false
      || !Array.isArray(report.rows) || !report.rows.length || report.rows.length !== report.expectedRows
      || !(Date.parse(report.windowStartUtc) < Date.parse(report.asOfUtc))) return null;
  let total = 0n;
  const seen = new Set();
  for (const row of report.rows) {
    if (!row?.id || seen.has(row.id) || row.currency !== 'USD' || row.quality !== 'fresh'
        || row.priced !== true || !['beforeSlippage', 'fills'].includes(row.basis)
        || ![row.grossCents, row.fundingCents, row.feeCents, row.slippageCents].every(Number.isSafeInteger)
        || row.feeCents < 0 || row.slippageCents < 0) return null;
    seen.add(row.id);
    total += BigInt(row.grossCents) + BigInt(row.fundingCents) - BigInt(row.feeCents);
    if (row.basis !== 'fills') total -= BigInt(row.slippageCents);
  }
  return Number.isSafeInteger(Number(total)) ? Number(total) : null;
}

if (import.meta.main) console.log({ kind: sample.kind, asOfUtc: sample.asOfUtc, netUsdCents: exampleNetCents(sample) });
