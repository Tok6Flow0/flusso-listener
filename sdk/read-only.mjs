// MIT. Use a caller-owned, authenticated MCP client. Never accept raw keys or a target URL.
const account = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const operationId = 'getTradingAccountResource';

export function performanceRequest(accountId) {
  if (typeof accountId !== 'string' || !account.test(accountId)) throw new TypeError('Choose one account ID.');
  return { name: 'read_flusso', arguments: {
    operationId, pathParameters: { id: accountId, resource: 'performance-series' },
    query: { dashboard: 'performance', window: '30d', timeZone: 'UTC' }, detail: 'full',
  } };
}

// Abort this signal when the account, authorization or plan changes. No caching or retries.
export async function readPerformance(client, accountId, { signal, approveCredit } = {}) {
  const request = performanceRequest(accountId);
  if (!signal || typeof approveCredit !== 'function') throw new Error('A session and per-call approval are required.');
  signal.throwIfAborted();
  const { tools } = await client.listTools({}, { signal });
  signal.throwIfAborted();
  if (!tools.some(tool => tool.name === request.name && tool.annotations?.readOnlyHint === true))
    throw new Error('The read tool is unavailable on this connection.');
  if (await approveCredit({ accountId, operationId, flowCredits: 1 }) !== true)
    throw new Error('Read declined.');
  signal.throwIfAborted();
  const reply = await client.callTool(request, undefined, { signal });
  signal.throwIfAborted();
  if (reply.isError || reply.content?.[0]?.type !== 'text') throw new Error('Read rejected.');
  const envelope = JSON.parse(reply.content[0].text);
  const result = envelope?.result;
  const window = result?.window;
  if (envelope?.operationId !== operationId || envelope.ok !== true || envelope.status !== 200 || envelope.valid === false
      || envelope.outcome !== 'succeeded' || result?.accountId !== accountId
      || result.scopeType !== 'account' || result.scopeId !== 'all' || result.dashboard !== 'performance'
      || result.timeZone !== 'UTC' || result.warning || result.status || result.hasMore || result.valid === false
      || !['fresh', 'authoritative'].includes(result.quality) || !['fresh', 'succeeded'].includes(result.reconciliationStatus)
      || result.quarantinedCount !== 0 || typeof result.asOfUtc !== 'string'
      || !Number.isFinite(Date.parse(result.asOfUtc))
      || window?.key !== '30d' || !['net', 'return'].includes(window.basis) || window.covered !== true || !Number.isFinite(window.netUsd)
      || ![window.startDate, window.endDate].every(day => /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day))
        && new Date(day).toISOString().slice(0, 10) === day)
      || window.startDate > window.endDate || typeof result.endPartial !== 'boolean')
    throw new Error('Account or reporting evidence is incomplete.');
  return { accountId, asOfUtc: result.asOfUtc, startDate: window.startDate, endDate: window.endDate,
    endPartial: result.endPartial, netUsd: window.netUsd };
}
