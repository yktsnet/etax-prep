import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applied, toJournal, effectiveEntries, assetLedger,
  consumptionTax, accruals, monthlyMatrix, revenueByMonth, salaryForYear,
} from '../core/aggregate.mjs';

const accounts = {
  expense: [
    { code: 'tsushin', name: '通信費', icon: 'smartphone', vat: '10', ratio: 0.3 },
    { code: 'shomohin', name: '消耗品費', icon: 'shopping-cart', vat: '10', ratio: 1 },
  ],
  hidden: [],
  revenue: [{ code: 'uriage', name: '売上高', icon: 'banknote', vat: '10', ratio: 1 }],
};

const e = (o) => ({ kind: 'expense', ratio: 1, vat: '10', void: false, ...o });

// Guarantee: applied returns the face amount multiplied by the household apportionment ratio
test('books the amount multiplied by the apportionment ratio', () => {
  assert.equal(applied(e({ id: 'a', date: '2026-04-01', account: 'tsushin', amount: 11000, ratio: 0.3 })), 3300);
});

// Guarantee: applied treats a voided transaction as 0
test('treats a voided transaction as 0', () => {
  assert.equal(applied(e({ id: 'a', date: '2026-04-01', account: 'tsushin', amount: 11000, void: true })), 0);
});

// Guarantee: toJournal places the account on the debit side and owner's capital on the credit side for expenses
// Guarantee: The amount toJournal produces is the post-apportionment amount
test('the credit side of an expense is fixed to owner\'s capital (事業主借)', () => {
  const j = toJournal(e({ id: 'a', date: '2026-04-01', account: 'tsushin', amount: 10000, ratio: 0.3 }), accounts);
  assert.deepEqual(j, { date: '2026-04-01', debit: '通信費', credit: '事業主借', amount: 3000 });
});

// Guarantee: toJournal places the account on the credit side and owner's drawings on the debit side for revenue
test('the credit side of revenue is sales (売上高) and the debit side owner\'s drawings (事業主貸)', () => {
  const j = toJournal(e({ kind: 'revenue', id: 'b', date: '2026-06-30', account: 'uriage', amount: 50000 }), accounts);
  assert.deepEqual(j, { date: '2026-06-30', debit: '事業主貸', credit: '売上高', amount: 50000 });
});

// Guarantee: effectiveEntries spreads a lump-sum depreciation asset over three years from acquisition, one third of the acquisition cost per year
// Guarantee: effectiveEntries books nothing for a lump-sum asset in its fourth year
test('lump-sum depreciation is expensed evenly over 3 years from acquisition and nothing remains in the 4th year', () => {
  const entries = [e({ id: 'x', date: '2026-03-10', account: 'shomohin', amount: 150000, assetKind: 'lump' })];
  const at = (y) => effectiveEntries(entries, y).reduce((a, x) => a + x.amount, 0);
  assert.equal(at(2026), 50000);
  assert.equal(at(2027), 50000);
  assert.equal(at(2028), 50000);
  assert.equal(at(2029), 0);
});

// Guarantee: effectiveEntries shifts the booking date of a lump-sum asset to the same month and day of the current year from the second year onward
test('from the 2nd year, lump-sum depreciation moves to a date in the current year', () => {
  const entries = [e({ id: 'x', date: '2026-03-10', account: 'shomohin', amount: 150000, assetKind: 'lump' })];
  assert.equal(effectiveEntries(entries, 2027)[0].date, '2027-03-10');
});

// Guarantee: effectiveEntries books a small-amount-exemption asset in full in its acquisition year
// Guarantee: effectiveEntries books nothing for a small-amount-exemption asset after its acquisition year
test('the small-amount exemption is booked in full in the acquisition year and nothing remains the next year', () => {
  const entries = [e({ id: 'y', date: '2026-06-01', account: 'shomohin', amount: 220000, assetKind: 'small' })];
  assert.equal(effectiveEntries(entries, 2026)[0].amount, 220000);
  assert.equal(effectiveEntries(entries, 2027).length, 0);
});

// Guarantee: assetLedger excludes voided assets from the ledger
test('voided assets do not appear in the ledger', () => {
  const entries = [e({ id: 'z', date: '2026-03-10', account: 'shomohin', amount: 150000, assetKind: 'lump', void: true })];
  assert.equal(assetLedger(entries, 2026).length, 0);
});

// Guarantee: consumptionTax extracts the embedded tax from tax-inclusive amounts to produce output and input tax
// Guarantee: consumptionTax returns the payable under all three methods (exempt, 20% special provision, standard)
test('consumption tax is backed out of tax-inclusive amounts and given in 3 ways: exempt, 20% special and standard', () => {
  const entries = [
    e({ kind: 'revenue', id: 'r', date: '2026-06-30', account: 'uriage', amount: 110000 }),
    e({ id: 'p', date: '2026-04-01', account: 'shomohin', amount: 11000 }),
  ];
  const v = consumptionTax(entries, 2026);
  assert.equal(v.salesVat, 10000);
  assert.equal(v.purchaseVat, 1000);
  assert.equal(v.exempt, 0);
  assert.equal(v.reduced, 2000);
  assert.equal(v.standard, 9000);
});

// Guarantee: consumptionTax excludes out-of-scope tax categories from output tax
test('out-of-scope tax categories are not included in consumption tax', () => {
  const entries = [e({ kind: 'revenue', id: 'r', date: '2026-06-30', account: 'uriage', amount: 110000, vat: 'gai' })];
  assert.equal(consumptionTax(entries, 2026).salesVat, 0);
});

// Guarantee: consumptionTax computes input tax from post-apportionment amounts
test('input tax is computed from the post-apportionment amount', () => {
  const entries = [e({ id: 'p', date: '2026-04-01', account: 'tsushin', amount: 11000, ratio: 0.3 })];
  assert.equal(consumptionTax(entries, 2026).purchaseVat, 300);
});

// Guarantee: accruals totals receivables and payables separately
// Guarantee: accruals returns the matching transactions
// Guarantee: accruals excludes ordinary transactions that carry no accrual category
test('receivables and payables across the year end are totaled per category', () => {
  const entries = [
    e({ kind: 'revenue', id: 'a', date: '2026-12-31', account: 'uriage', amount: 90000, accrual: 'receivable' }),
    e({ id: 'b', date: '2026-12-31', account: 'shomohin', amount: 20000, accrual: 'payable' }),
    e({ id: 'c', date: '2026-05-01', account: 'shomohin', amount: 5000 }),
  ];
  const a = accruals(entries, 2026);
  assert.equal(a.receivable, 90000);
  assert.equal(a.payable, 20000);
  assert.equal(a.list.length, 2);
});

// Guarantee: monthlyMatrix aggregates transactions by account and month
// Guarantee: The amounts monthlyMatrix aggregates are post-apportionment amounts
// Guarantee: monthlyMatrix excludes transactions outside the given year
test('account × month uses post-apportionment amounts and only the given year', () => {
  const entries = [
    e({ id: 'a', date: '2026-04-25', account: 'tsushin', amount: 11000, ratio: 0.3 }),
    e({ id: 'b', date: '2025-04-25', account: 'tsushin', amount: 11000, ratio: 0.3 }),
  ];
  const m = monthlyMatrix(entries, accounts, 2026);
  assert.equal(m.total, 3300);
  assert.equal(m.monthTotal[3], 3300);
  assert.equal(m.rows[0].name, '通信費');
});

// Guarantee: revenueByMonth aggregates revenue by month
test('revenue accumulates by month', () => {
  const entries = [
    e({ kind: 'revenue', id: 'a', date: '2026-02-28', account: 'uriage', amount: 120000 }),
    e({ kind: 'revenue', id: 'b', date: '2026-04-30', account: 'uriage', amount: 80000 }),
  ];
  const r = revenueByMonth(entries, 2026);
  assert.equal(r.total, 200000);
  assert.equal(r.months[1], 120000);
});

// Guarantee: monthlyMatrix aggregates expenses only and excludes revenue
test('account × month aggregates only expenses and does not include revenue', () => {
  const entries = [
    e({ id: 'a', date: '2026-04-25', account: 'tsushin', amount: 11000, ratio: 0.3 }),
    e({ kind: 'revenue', id: 'b', date: '2026-04-30', account: 'uriage', amount: 80000 }),
  ];
  const m = monthlyMatrix(entries, accounts, 2026);
  assert.equal(m.total, 3300);
  assert.equal(m.monthTotal[3], 3300);
  assert.equal(m.rows.length, 1);
});

// Guarantee: revenueByMonth excludes revenue from years other than the given year
test('monthly revenue does not include revenue outside the given year', () => {
  const entries = [
    e({ kind: 'revenue', id: 'a', date: '2026-02-28', account: 'uriage', amount: 120000 }),
    e({ kind: 'revenue', id: 'b', date: '2025-02-28', account: 'uriage', amount: 50000 }),
  ];
  const r = revenueByMonth(entries, 2026);
  assert.equal(r.total, 120000);
  assert.equal(r.months[1], 120000);
});

// Guarantee: salaryForYear resolves the monthly amount in effect for each month from the effective-date history
test('salary takes the amount in effect in each month from the history of start months', () => {
  const s = salaryForYear([
    { from: '2026-01', monthly: 500000, payday: 25 },
    { from: '2026-07', monthly: 540000, payday: 25 },
  ], 2026);
  assert.equal(s.months[0], 500000);
  assert.equal(s.months[6], 540000);
  assert.equal(s.total, 500000 * 6 + 540000 * 6);
  assert.equal(s.payday, 25);
});

// Guarantee: salaryForYear books no salary for months before the first effective month
test('months before the start have no salary', () => {
  const s = salaryForYear([{ from: '2026-04', monthly: 500000 }], 2026);
  assert.equal(s.months[0], 0);
  assert.equal(s.months[3], 500000);
});

// Guarantee: consumptionTax also extracts the reduced 8% rate from tax-inclusive amounts
test('the reduced rate of 8% is also backed out of tax-inclusive amounts', () => {
  const entries = [e({ kind: 'revenue', id: 'r', date: '2026-06-30', account: 'uriage', amount: 108000, vat: '8' })];
  assert.equal(consumptionTax(entries, 2026).salesVat, 8000);
});

// Guarantee: consumptionTax excludes voided transactions
test('voided transactions are not included in the consumption tax totals', () => {
  const entries = [e({ kind: 'revenue', id: 'r', date: '2026-06-30', account: 'uriage', amount: 110000, void: true })];
  assert.equal(consumptionTax(entries, 2026).salesVat, 0);
});
