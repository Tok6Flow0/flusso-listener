# Read-only client and report example · v1 preview

Use Node 24.19.0 from the repository root. No package installation, key, model, Journal database or network connection is needed for these checks.

```sh
node sdk/example.mjs
node --test test/read-only.test.mjs
```

## Check the arithmetic

[Dataset v1](example.v1.json) contains one invented USD close from 1 December 2026 UTC. The output is `netUsdCents: 1000` ($10). The input is whole cents. It has no market data, execution latency, partial fills, deposits, taxes, borrowing or claims about a strategy.

| Basis | Gross | Funding | Fees | Slippage deducted separately | Net |
| --- | ---: | ---: | ---: | ---: | ---: |
| Reference prices | $12 | +$2 | −$3 | −$1 | $10 |
| Actual fill prices in the example | $11 | +$2 | −$3 | $0 | $10 |

Funding is a signed payment between sides of a contract. Fees are charged costs. Slippage is the difference between reference and fill prices. Deduct it once. Change `fundingCents` to `null` and the result becomes `null` (incomplete). Measured zero funding is valid and yields $8. A missing page, duplicate close, unpriced asset, stale row or mixed currency also suppresses the total.

Realized P&L follows closed quantities. Unrealized P&L marks open quantities at a stated time. Equity includes open marks. Drawdown is the fall from a prior peak on the **same** series and needs a valid positive peak for a percentage. This calculator only adds closed results. It never estimates current equity or recreates the production engine. Backtests use historical assumptions, paper runs simulate execution and live records require venue evidence. This sample is none of those.

## Inspect a request offline

```sh
node --input-type=module -e "import {performanceRequest} from './sdk/read-only.mjs'; console.log(performanceRequest('11111111-1111-4111-8111-111111111111'))"
```

The [v1 parameter schema](read-only.v1.schema.json) narrows MCP `tools/call` to one request. [Synthetic request and response](performance.v1.json) show the first JSON text block from the performance dashboard contract. The 30-day UTC example is separate from the one-day calculator. Tests use a fake client. On 26 December 2026 Flusso checked this shape against its dashboard request, view and MCP response formatting code. No third-party data, private server code or model weights are included. These files use the repository's [MIT license](../LICENSE). Hosted access and trademarks are separate.

## Connect only with explicit consent

Use a trusted, authenticated MCP client with a current **read-only** grant. Check the installed host's operation discovery first. It must list `getTradingAccountResource` with `performance-series` on `read_flusso`. Some hosts offer different tools. Discovery through a metered tool can itself cost a Flow Credit. Website sign-in, model permission and connector approval are separate.

```js
import { readPerformance } from './sdk/read-only.mjs';

// The host supplies the authenticated client, chosen ID and interactive prompt.
// Abort this session on logout, account switch, downgrade or revoked consent.
const report = await readPerformance(client, selectedAccountId, {
  signal: session.signal,
  approveCredit: promptUserForThisRead,
});
```

The prompt receives `{ accountId, operationId, flowCredits: 1 }` and must resolve to `true` for this call only. The client first checks the host tool list. A completed read can use one Flow Credit even if the answer is unavailable or the client discards it. There is no purchase, trade, transfer, withdrawal, activation, generic command, background refresh, retry or local cache here. The server remains responsible for ownership, roles, plan, grant and billing. Cancelling a session discards pending results and cannot recall an already delivered request. Clear any prior display and create a new session before reconnecting.

Use the returned `asOfUtc`, `startDate`, `endDate` and `endPartial` with settled `netUsd`. A partial final day is still changing. HTTP success alone is insufficient. The client rejects the wrong account or scope, warnings, incomplete coverage, stale quality, unfinished reconciliation, quarantined results and missing amounts. It relies on server quality flags and does not independently verify the ledger. Do not convert failures into zero. See [limits and reporting](https://flusso.stream/security).
