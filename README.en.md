# RowRecheck · Offline Excel and CSV comparison

[简体中文](README.md) · [Download the RC6 browser kit](https://github.com/JinWoss/RowRecheck/releases/download/v0.13.0-rc.6/RowRecheck-v0.13.0-rc.6-browser.zip) · [48-second walkthrough](https://github.com/JinWoss/RowRecheck/releases/download/v0.13.0-rc.6/RowRecheck-RC6.webm) · [Chinese manual](docs/RowRecheck-Guide-ZH.pdf)

**Which supplier raised a price after the spreadsheet was reordered?** Match XLSX and CSV rows by one or more business keys, review old and new values side by side, and trace changes back to the original row numbers.

RowRecheck runs locally in your browser without an account or spreadsheet uploads. **RC6 has a Simplified Chinese interface and PDF manual. There is no language switch yet.**

[English button guide](docs/quickstart.en.md) · [Join the two-minute trial](https://github.com/JinWoss/RowRecheck/issues/1) · [Give feedback or request English](https://github.com/JinWoss/RowRecheck/issues/new?template=trial.yml) · [Report a bug](https://github.com/JinWoss/RowRecheck/issues/new?template=bug.yml)

![RowRecheck browser preview](docs/rc6/cover-en.png)

## Try a supplier quote

1. Download the **browser kit** above. Extract the entire ZIP into a stable folder. In a current version of Edge or Chrome, open `开始试用.html` for the guided trial or `RowRecheck.html` to go straight to the app.
2. Choose **体验采购核对** (try a sample quote), then **确认字段** (review fields). Match by supplier and item together. Keep the unit price tolerance at 0.01.
3. Choose **开始核对** (compare), then **变化 1** (one change). Supplier S01 raised the price of item 0008 from **11.30 to 12.43**. A difference of 0.005 for S02 falls within tolerance.
4. Choose **导出报告** (export). Use the **新旧对照** sheet to trace changes to the two source rows.

The two practice CSVs in the ZIP form a separate exercise. They include duplicate keys, a currency change, a 20-digit ID and an exact tolerance boundary. See the [answer key in Chinese](docs/rc6/核验答案.md).

## Where it helps

| Scenario | Match by | Review |
| --- | --- | --- |
| Supplier quotes | Supplier and item | Prices, currencies and missing quotes |
| Orders and statements | Order and line | Added or removed lines, quantity, amount and date |
| Inventory | Item and store | Split stock, pack sizes and invalid quantities |
| Month-end batches | File names or folders, then saved rules | Paused tasks, retries and consolidated changes |

Compare sheets in one workbook, map multi-row headers, and save rules for repeat jobs. Duplicate keys are flagged for review. Export Excel reports, highlighted workbook copies or searchable PDFs.

## Limits and privacy

- Each file supports up to 5 MiB and 30 columns. A batch accepts up to 100 files. General comparisons allow 50,000 rows per file, or 100,000 for general CSV batches, with a combined limit of 600,000 cells per pair. Inventory comparisons allow 10,000 rows per file and 400,000 cells per pair.
- Keep long IDs and leading zeros as text. Verify formulas, hidden rows, duplicates and currencies before relying on the results.
- Start with [synthetic data](samples/). Back up existing records before changing versions. Moving the HTML file, switching browser profiles or clearing site data may make history inaccessible.
- Encrypted batches still expose some metadata. Saving an encrypted copy leaves older plaintext copies in place. Protect exported reports and passwords separately.
- This release contains the browser edition only. Windows signing and independent installation tests remain pending.

## Development and feedback

[Build and test](CONTRIBUTING.md) · [Release notes](https://github.com/JinWoss/RowRecheck/releases/tag/v0.13.0-rc.6) · [Report an issue](https://github.com/JinWoss/RowRecheck/issues/new/choose)

Please use synthetic examples. Never post actual workbooks, customer details, backups, passwords or sensitive screenshots. The optional feedback form saves locally and sends nothing automatically.

[MIT License](LICENSE) · Copyright (c) 2026 RowRecheck contributors · [Third-party notices](THIRD-PARTY-NOTICES.txt)
