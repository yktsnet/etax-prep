# Adapting to your municipality and tax year

The bundled `config/tax-2026.json` is the configuration for **Osaka City (大阪市), tax year 2026 (令和8年)**. To use another municipality or year, replace this configuration file. Do not touch the calculation code.

## What differs by region

Only resident tax (住民税). Income tax and the special income tax for reconstruction are the same nationwide, and `income_tax_brackets`, `salary_deduction`, `basic_deduction` and `reconstruction_rate` have no regional differences.

Change the 3 keys in the `resident_tax` block to the values of your municipality.

| Key | Value for Osaka City | What differs |
|---|---|---|
| `rate` | `0.10` | Total rate of the income-based levy (所得割). 10% in almost all municipalities (municipality 6% + prefecture 4%; in designated cities, city 8% + prefecture 2%, the same total). There are only a few exceptions, such as Nagoya 9.7% and Toyooka 10.1% |
| `per_capita` | `4300` | Per-capita levy (均等割). The standard is municipality 3,000 yen + prefecture 1,000 yen = 4,000 yen. **Any amount the prefecture adds by ordinance goes here** (Osaka Prefecture adds 300 yen as its forest environment tax, making 1,300 yen). Whether there is an addition, and how much, differs by prefecture |
| `forest_tax` | `1000` | Forest environment tax (森林環境税, a national tax). A uniform 1,000 yen nationwide; it is levied and collected together with resident tax, so it is included in the amount payable. Treated as 0 if omitted |

`municipality` is only a label for people to read and is not used in the calculation.

### How to find your values

Search for your municipality's official page with 「**〈市区町村名〉 市民税 府民税 税額の計算**」. The breakdown of the per-capita levy (municipal and prefectural parts) and the rate of the income-based levy are listed in a table. The prefectural addition is often included on the municipality's page.

## Adding a tax year

Add `config/tax-<year>.json`. Tax rates and deduction amounts move with each year's tax reform, so **always verify them against primary sources of the National Tax Agency (国税庁) before starting operation and before filing for each year**.

The bundled 2026 configuration reflects the following.

- Minimum guaranteed salary income deduction of 650,000 yen (a fixed amount for salary revenue of 1.9 million yen or less)
- Table of the basic deduction by income band. For 令和7–8 (2025–2026) there is a special add-on, and it becomes **non-monotonic**: 950,000 yen for total income of 1.32 million yen or less, 680,000 yen for over 3.36 million up to 4.89 million yen, and 630,000 yen for over 4.89 million up to 6.55 million yen. From 令和9 (2027) this special add-on does not exist, so always rebuild the table
- The basic deduction for resident tax is not covered by the increase and stays at 430,000 yen. It is in a separate table from income tax

## Limitations

- The per-capita levy and the forest environment tax are not charged at or below the tax-exempt limit, but this configuration adds them as fixed amounts regardless of income. Resident tax comes out too high in a year with extremely low income
- The income-based levy of resident tax is charged on the previous year's income, but this calculation estimates it from the same year's income. Use it as an estimate at filing time
