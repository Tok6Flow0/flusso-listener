import test from 'node:test';
import assert from 'node:assert/strict';
import { performanceRequest, readPerformance } from '../sdk/read-only.mjs';
import { exampleNetCents } from '../sdk/example.mjs';
import sample from '../sdk/example.v1.json' with { type: 'json' };

import performance from '../sdk/performance.v1.json' with { type: 'json' };
const { result } = performance.response;
const id = result.accountId;
const other = '22222222-2222-4222-8222-222222222222';
function fixture() {
  const controller = new AbortController();
  const calls = [];
  const answer = structuredClone(performance.response);
  const client = {
    listTools: async () => ({ tools: [{ name: 'read_flusso', annotations: { readOnlyHint: true } }] }),
    callTool: async request => {
      calls.push(request);
      return { content: [{ type: 'text', text: JSON.stringify(answer) }] };
    },
  };
  const options = { signal: controller.signal, approveCredit: proposal => proposal.flowCredits === 1 && proposal.accountId === id };
  return { answer, client, controller, calls, options };
}

test('the only request is a single account performance read after approval', async () => {
  const { client, calls, options } = fixture();
  const read = await readPerformance(client, id, options);
  assert.equal(read.netUsd, 10);
  assert.deepEqual(calls, [performance.request]);
  for (const value of ['submitOrder', 'withdraw', 'transfer', 'live', '../other', { operationId: 'trade' }])
    assert.throws(() => performanceRequest(value));
});

test('no consent, declined credit, missing tool or an ended session prevents dispatch', async () => {
  const { client, calls, options, controller } = fixture();
  await assert.rejects(readPerformance(client, id));
  await assert.rejects(readPerformance(client, other, options), /declined/);
  await assert.rejects(readPerformance({ ...client, listTools: async () => ({ tools: [] }) }, id, options), /unavailable/);
  await assert.rejects(readPerformance(client, id, { ...options, approveCredit() { controller.abort(); return true; } }));
  await assert.rejects(readPerformance(client, id, options));
  assert.equal(calls.length, 0);
});

test('a session change discards a pending answer, without retrying', async () => {
  const { client, controller, calls, options } = fixture();
  const original = client.callTool;
  client.callTool = async (...args) => { const reply = await original(...args); controller.abort(); return reply; };
  await assert.rejects(readPerformance(client, id, options), { name: 'AbortError' });
  assert.equal(calls.length, 1);
});

test('a success status alone cannot establish ownership or complete data', async () => {
  for (const override of [{ accountId: other }, { valid: false }, { quality: 'stale' }, { quarantinedCount: 1 },
    { warning: 'unpriced' }, { asOfUtc: null }, { scopeType: 'instance' }, { reconciliationStatus: 'running' }, { status: 'incomplete_history' }, { hasMore: true },
    { window: { ...result.window, endDate: '2026-11-31' } }, { window: { ...result.window, basis: 'gross' } },
    { window: { ...result.window, covered: false } }, { window: { ...result.window, netUsd: null } }]) {
    const { client, options, answer } = fixture();
    answer.result = { ...result, ...override };
    await assert.rejects(readPerformance(client, id, options), /incomplete/);
  }
});

test('slippage is deducted exactly once, even when already in fills', () => {
  assert.equal(exampleNetCents(sample), 1000);
  assert.equal(exampleNetCents({ ...sample, rows: [{ ...sample.rows[0], basis: 'fills', grossCents: 1100 }] }), 1000);
  assert.equal(exampleNetCents({ ...sample, rows: [{ ...sample.rows[0], fundingCents: 0 }] }), 800);
});

test('incomplete evidence suppresses the entire example total', () => {
  const row = sample.rows[0];
  for (const override of [{ fundingCents: null }, { quality: 'stale' }, { priced: false }, { currency: 'EUR' },
    { feeCents: undefined }, { grossCents: NaN }, { id: row.id }]) {
    const rows = [row, { ...row, id: 'another-close', ...override }];
    assert.equal(exampleNetCents({ ...sample, rows, expectedRows: 2 }), null);
  }
  assert.equal(exampleNetCents({ ...sample, hasMore: true }), null);
  assert.equal(exampleNetCents({ ...sample, expectedRows: 2 }), null);
});
