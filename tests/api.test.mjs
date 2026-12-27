import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createApi } from '../core/api.mjs';

const accounts = JSON.parse(await readFile(new URL('../config/accounts.json', import.meta.url), 'utf8'));
const taxCfg = JSON.parse(await readFile(new URL('../config/tax-2026.json', import.meta.url), 'utf8'));

// The code assumes a swappable store. Tests use a fake and never touch a real one.
class FakeStore {
  constructor() {
    this.entries = [];
    this.receipts = new Map();
    this.settings = { salary: [], deductions: 0, withheld: 0 };
  }
  async listEntries() { return [...this.entries].sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id)); }
  async listYears() { return [...new Set(this.entries.map((e) => Number(e.date.slice(0, 4))))]; }
  async addEntry(e) { this.entries.push(e); return e; }
  async updateEntry(id, patch) {
    const i = this.entries.findIndex((e) => e.id === id);
    if (i < 0) return null;
    this.entries[i] = { ...this.entries[i], ...patch, id };
    return this.entries[i];
  }
  async saveReceipt(id, name, bytes) { this.receipts.set(`${id}/${name}`, bytes); return `${id}/${name}`; }
  async readReceipt(rel) { return this.receipts.get(rel) ?? null; }
  async getSettings() { return this.settings; }
  async saveSettings(s) { this.settings = s; return s; }
}

const setup = () => {
  const store = new FakeStore();
  return { store, handle: createApi({ store, accounts, taxCfg }) };
};

const post = (handle, body) => handle(new Request('http://x/api/entries', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
}));

// Guarantee: Posting an entry with an unknown account returns 400
test('registering with a nonexistent account returns 400', async () => {
  const { handle } = setup();
  const res = await post(handle, { amount: 1000, account: 'nonexistent' });
  assert.equal(res.status, 400);
});

// Guarantee: Posting an entry with a missing, zero, or negative amount returns 400
test('registering without an amount, or with 0 or less, returns 400', async () => {
  const { handle } = setup();
  assert.equal((await post(handle, { account: 'tsushin' })).status, 400);
  assert.equal((await post(handle, { amount: 0, account: 'tsushin' })).status, 400);
  assert.equal((await post(handle, { amount: -100, account: 'tsushin' })).status, 400);
});

// Guarantee: Patching a non-existent transaction returns 404
test('updating a nonexistent transaction returns 404', async () => {
  const { handle } = setup();
  const res = await handle(new Request('http://x/api/entries/nope', {
    method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ amount: 1 }),
  }));
  assert.equal(res.status, 404);
});

// Guarantee: Requesting a non-existent receipt returns 404
test('getting a nonexistent receipt returns 404', async () => {
  const { handle } = setup();
  assert.equal((await handle(new Request('http://x/api/receipts/nope/none.webp'))).status, 404);
});

// Guarantee: On creation, the default apportionment ratio and tax category are filled in from the chart of accounts
test('registering fills in the default apportionment ratio and tax category of the account master', async () => {
  const { handle } = setup();
  const e = await (await post(handle, { amount: 11000, account: 'tsushin' })).json();
  assert.equal(e.ratio, 0.3);
  assert.equal(e.vat, '10');
});

// Guarantee: Explicitly supplied apportionment ratio and tax category take precedence over the defaults
test('an explicit apportionment ratio and tax category take precedence over the defaults', async () => {
  const { handle } = setup();
  const e = await (await post(handle, { amount: 11000, account: 'tsushin', ratio: 1, vat: 'gai' })).json();
  assert.equal(e.ratio, 1);
  assert.equal(e.vat, 'gai');
});

// Guarantee: An entry posted without a date is recorded with today's date
test('omitting the date registers with today\'s date', async () => {
  const { handle } = setup();
  const e = await (await post(handle, { amount: 1000, account: 'tsushin' })).json();
  assert.equal(e.date, new Date().toISOString().slice(0, 10));
});

// Guarantee: A voided transaction drops out of aggregation
// Guarantee: A voided transaction remains in storage
test('voiding keeps the transaction and removes it only from the totals', async () => {
  const { store, handle } = setup();
  const e = await (await post(handle, { amount: 50000, account: 'shomohin', date: '2026-05-01' })).json();

  const before = await (await handle(new Request(`http://x/api/dashboard?year=2026`))).json();
  assert.equal(before.expense.total, 50000);

  await handle(new Request(`http://x/api/entries/${e.id}`, {
    method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ void: true }),
  }));

  const after = await (await handle(new Request(`http://x/api/dashboard?year=2026`))).json();
  assert.equal(after.expense.total, 0);
  assert.equal(store.entries.length, 1);
  assert.equal(store.entries[0].void, true);
});

// Guarantee: Detaching a receipt only removes the link from the transaction
// Guarantee: A detached receipt is recorded in the detached list
// Guarantee: The file of a detached receipt remains retrievable
test('detaching a receipt only removes the link and keeps the file', async () => {
  const { store, handle } = setup();
  const e = await (await post(handle, { amount: 1000, account: 'tsushin' })).json();

  await handle(new Request(`http://x/api/receipts/${e.id}?name=a.webp`, {
    method: 'POST', body: new Uint8Array([1, 2, 3]),
  }));
  assert.deepEqual(store.entries[0].receipts, [`${e.id}/a.webp`]);

  const detached = await (await handle(new Request(`http://x/api/receipts/${e.id}/a.webp`, { method: 'DELETE' }))).json();
  assert.deepEqual(detached.receipts, []);
  assert.deepEqual(detached.detachedReceipts, [`${e.id}/a.webp`]);
  assert.equal((await handle(new Request(`http://x/api/receipts/${e.id}/a.webp`))).status, 200);
});

// Guarantee: The dashboard can aggregate by a specified year
test('the dashboard can aggregate a given year', async () => {
  const { handle } = setup();
  await post(handle, { amount: 10000, account: 'shomohin', date: '2026-05-01' });
  await post(handle, { amount: 20000, account: 'shomohin', date: '2027-05-01' });

  assert.equal((await (await handle(new Request('http://x/api/dashboard?year=2026'))).json()).expense.total, 10000);
  assert.equal((await (await handle(new Request('http://x/api/dashboard?year=2027'))).json()).expense.total, 20000);
});

// Guarantee: An unknown route returns 404
test('an unknown route returns 404', async () => {
  const { handle } = setup();
  assert.equal((await handle(new Request('http://x/api/unknown'))).status, 404);
});
