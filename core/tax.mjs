export function salaryDeduction(gross, cfg) {
  const d = cfg.salary_deduction;
  for (const b of d.brackets) {
    if (b.upto === null || gross <= b.upto) {
      const v = b.flat !== undefined
        ? b.flat
        : b.sub !== undefined ? gross * b.rate - b.sub : gross * b.rate + b.add;
      return Math.max(d.min, Math.floor(v));
    }
  }
  return d.min;
}

export function salaryIncome(gross, cfg) {
  return Math.max(0, gross - salaryDeduction(gross, cfg));
}

// Basic deduction depends on total income (non-monotonic for income tax: special add-on for 令和7-8 (2025-2026)).
export function basicDeduction(totalIncome, table) {
  for (const b of table) {
    if (b.upto === null || totalIncome <= b.upto) return b.amount;
  }
  return 0;
}

function applyBrackets(taxable, brackets) {
  for (const b of brackets) {
    if (b.upto === null || taxable <= b.upto) {
      return { tax: Math.max(0, Math.floor(taxable * b.rate - b.deduct)), rate: b.rate };
    }
  }
  return { tax: 0, rate: 0 };
}

// From business income (after blue-return deduction) and salary revenue: combined taxable income, tax, marginal rate.
// deductions is the sum of social insurance, iDeCo and other income deductions (basic deduction excluded).
export function estimate({ businessIncome, salaryGross, deductions = 0, withheld = 0 }, cfg) {
  const salary = salaryIncome(salaryGross, cfg);
  const total = businessIncome + salary;

  const basic = basicDeduction(total, cfg.basic_deduction.income);
  const residentBasic = basicDeduction(total, cfg.basic_deduction.resident);

  const taxableIncome = Math.max(0, Math.floor((total - deductions - basic) / 1000) * 1000);
  const { tax: base, rate } = applyBrackets(taxableIncome, cfg.income_tax_brackets);
  const incomeTax = Math.floor(base * (1 + cfg.reconstruction_rate));

  const taxableResident = Math.max(0, total - deductions - residentBasic);
  // Forest environment tax is national but collected with resident tax, so include it in resident tax.
  const residentTax = Math.floor(taxableResident * cfg.resident_tax.rate)
    + cfg.resident_tax.per_capita
    + (cfg.resident_tax.forest_tax ?? 0);

  // Tax saved per extra yen of expense. Even with negative business income, offsetting against salary lowers tax.
  const marginal = rate + cfg.resident_tax.rate + rate * cfg.reconstruction_rate;

  return {
    salaryIncome: salary,
    businessIncome,
    totalIncome: total,
    basicDeduction: basic,
    residentBasicDeduction: residentBasic,
    taxableIncome,
    incomeTax,
    residentTax,
    totalTax: incomeTax + residentTax,
    balance: incomeTax - withheld,
    marginalRate: marginal,
  };
}
