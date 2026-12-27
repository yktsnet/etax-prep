import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { salaryDeduction, salaryIncome, basicDeduction, estimate } from '../core/tax.mjs';

const cfg = JSON.parse(await readFile(new URL('../config/tax-2026.json', import.meta.url), 'utf8'));

// Guarantee: salaryDeduction never falls below the floor amount for low income
test('the salary income deduction has a lower limit', () => {
  assert.equal(salaryDeduction(300000, cfg), cfg.salary_deduction.min);
});

// Guarantee: salaryDeduction follows the formula for each income bracket
test('the salary income deduction is determined by a formula per revenue band', () => {
  assert.equal(salaryDeduction(6240000, cfg), 6240000 * 0.2 + 440000);
});

// Guarantee: salaryDeduction never exceeds the cap in the high-income bracket
test('the salary income deduction has an upper limit', () => {
  assert.equal(salaryDeduction(12000000, cfg), 1950000);
});

// Guarantee: salaryIncome returns salary revenue minus the salary income deduction
test('salary income is revenue minus the deduction', () => {
  assert.equal(salaryIncome(6240000, cfg), 6240000 - salaryDeduction(6240000, cfg));
});

// Guarantee: estimate subtracts income deductions and the basic deduction from total income to produce taxable income
test('taxable income is computed from business income and salary income combined', () => {
  const r = estimate({ businessIncome: 0, salaryGross: 6240000, deductions: 1200000, withheld: 450000 }, cfg);
  assert.equal(r.salaryIncome, 4552000);
  assert.equal(r.totalIncome, 4552000);
  assert.equal(r.taxableIncome, 4552000 - 1200000 - r.basicDeduction);
});

// Guarantee: salaryDeduction returns a flat amount across the bracket where the floor applies
test('the salary income deduction is a fixed amount up to 1.9 million yen of salary revenue', () => {
  assert.equal(salaryDeduction(1900000, cfg), 650000);
  assert.equal(salaryDeduction(1000000, cfg), 650000);
});

// Guarantee: basicDeduction returns the basic deduction for the band the total income falls in
test('the basic deduction changes with the band of total income', () => {
  assert.equal(basicDeduction(1000000, cfg.basic_deduction.income), 950000);
  assert.equal(basicDeduction(3000000, cfg.basic_deduction.income), 580000);
  assert.equal(basicDeduction(4000000, cfg.basic_deduction.income), 680000);
  assert.equal(basicDeduction(5000000, cfg.basic_deduction.income), 630000);
  assert.equal(basicDeduction(10000000, cfg.basic_deduction.income), 580000);
});

// Guarantee: basicDeduction tapers the amount in the high-income bands
// Guarantee: basicDeduction returns 0 in the top band
test('the basic deduction tapers to 0 in the high income bands', () => {
  assert.equal(basicDeduction(23800000, cfg.basic_deduction.income), 480000);
  assert.equal(basicDeduction(24200000, cfg.basic_deduction.income), 320000);
  assert.equal(basicDeduction(30000000, cfg.basic_deduction.income), 0);
  assert.equal(basicDeduction(30000000, cfg.basic_deduction.resident), 0);
});

// Guarantee: estimate uses a different basic deduction for resident tax than for income tax
test('the basic deduction of resident tax uses a different amount from income tax', () => {
  const r = estimate({ businessIncome: 0, salaryGross: 6240000, deductions: 1200000 }, cfg);
  assert.equal(r.residentBasicDeduction, 430000);
  assert.notEqual(r.residentBasicDeduction, r.basicDeduction);
});

// Guarantee: estimate adds a positive business income to salary income to form total income
test('positive business income is added to salary income to give total income', () => {
  const r = estimate({ businessIncome: 1000000, salaryGross: 6240000, deductions: 1200000 }, cfg);
  assert.equal(r.totalIncome, 1000000 + r.salaryIncome);
});

// Guarantee: The taxable income estimate returns is rounded down to a multiple of ¥1,000
test('taxable income is truncated below 1,000 yen', () => {
  const r = estimate({ businessIncome: 1234, salaryGross: 6240000, deductions: 1200000 }, cfg);
  assert.equal(r.taxableIncome % 1000, 0);
});

// Guarantee: The income tax estimate returns includes the special reconstruction surtax
test('the special income tax for reconstruction is added to income tax', () => {
  const r = estimate({ businessIncome: 0, salaryGross: 6240000, deductions: 1200000 }, cfg);
  const base = Math.floor(r.taxableIncome * 0.1 - 97500);
  assert.equal(r.incomeTax, Math.floor(base * (1 + cfg.reconstruction_rate)));
});

// Guarantee: estimate offsets a business loss against salary income (taxable income and tax come out lower than with a business income of 0)
test('a business loss is offset against salary income', () => {
  const black = estimate({ businessIncome: 0, salaryGross: 6240000, deductions: 1200000 }, cfg);
  const red = estimate({ businessIncome: -500000, salaryGross: 6240000, deductions: 1200000 }, cfg);
  assert.ok(red.taxableIncome < black.taxableIncome);
  assert.ok(red.totalTax < black.totalTax);
});

// Guarantee: The resident tax estimate returns adds a flat per-capita levy and forest environment tax on top of the income-based portion
test('the per-capita levy and forest environment tax are added to resident tax as fixed amounts', () => {
  const r = estimate({ businessIncome: 0, salaryGross: 6240000, deductions: 1200000 }, cfg);
  const shotoku = Math.floor((r.totalIncome - 1200000 - r.residentBasicDeduction) * cfg.resident_tax.rate);
  assert.equal(r.residentTax, shotoku + cfg.resident_tax.per_capita + cfg.resident_tax.forest_tax);
});

// Guarantee: The marginal rate estimate returns is the sum of the income tax rate, the resident tax rate, and the reconstruction surtax
test('the marginal rate is the sum of income tax, resident tax and the special income tax for reconstruction', () => {
  const r = estimate({ businessIncome: 0, salaryGross: 6240000, deductions: 1200000 }, cfg);
  assert.ok(Math.abs(r.marginalRate - (0.1 + 0.1 + 0.1 * cfg.reconstruction_rate)) < 1e-9);
});

// Guarantee: estimate returns a negative balance (a refund) when tax withheld exceeds the tax computed
test('withholding above the tax due gives a refund', () => {
  const r = estimate({ businessIncome: 0, salaryGross: 6240000, deductions: 1200000, withheld: 450000 }, cfg);
  assert.ok(r.balance < 0);
});

// Guarantee: estimate never returns negative taxable income, even when income falls short of the deductions
// Guarantee: estimate never returns negative income tax, even when income falls short of the deductions
test('taxable income and tax do not go negative even when income is below the deductions', () => {
  const r = estimate({ businessIncome: -9000000, salaryGross: 0, deductions: 0 }, cfg);
  assert.equal(r.taxableIncome, 0);
  assert.equal(r.incomeTax, 0);
  assert.ok(r.residentTax >= 0);
});
