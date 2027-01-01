# RowRecheck · Compare Excel and CSV files offline

[简体中文](README.md) · **English** · [Download the RC7 browser ZIP](https://github.com/JinWoss/RowRecheck/releases/download/v0.13.0-rc.7/RowRecheck-v0.13.0-rc.7-browser.zip) · [Watch the English demo](https://github.com/JinWoss/RowRecheck/releases/download/v0.13.0-rc.7/RowRecheck-RC7-en.webm)

**[Try an order comparison in your browser](https://jinwoss.github.io/RowRecheck/#en/orders)** · [Four offline tasks](docs/trial.md#english) · [Leave a comment](https://github.com/JinWoss/RowRecheck/issues/1)

Explore [quotes](https://jinwoss.github.io/RowRecheck/#en/quotes), [invoices](https://jinwoss.github.io/RowRecheck/#en/invoices) or [inventory](https://jinwoss.github.io/RowRecheck/#en/inventory) with built-in examples. To compare your own files, download the offline ZIP.

**Two suppliers quote the same part. The rows have moved. Which supplier raised its price?** Match on supplier code and material ID together to see old and new prices alongside the original row numbers. In this example, S01 went from **11.30 to 12.43**. The difference for S02 falls within tolerance.

![RowRecheck shows one price change and one match within tolerance for material 0008](docs/diff-en.png)

## Try the sample quotes

1. [Download the browser ZIP](https://github.com/JinWoss/RowRecheck/releases/download/v0.13.0-rc.7/RowRecheck-v0.13.0-rc.7-browser.zip), extract all files and open `RowRecheck.html` in a recent version of Chrome or Edge. It works offline without an account, installation or spreadsheet upload.
2. Choose **Try sample quotes → Review fields**. Keep supplier and material as the joint key and leave price tolerance at 0.01.
3. Select **Compare**. Check row 2 in the previous quote against row 3 in the current quote. Select **Export report** to review the **Before and after** sheet in Excel. **Export PDF** opens options for a printable, searchable summary.

**RC7 is a bilingual public beta.** System mode uses the browser’s preferred language. Chinese locales open in Simplified Chinese and all others open in English. Switch from Home or the sidebar to change the interface, guide, app messages and newly generated reports. Source values and saved reports keep their original language.

[Workspace screenshot](docs/home-en.png) · [Illustrated walkthrough](docs/quickstart.en.md) · [Release notes and checksums](https://github.com/JinWoss/RowRecheck/releases/tag/v0.13.0-rc.7)

## What can I compare?

| Scenario | Suggested key | What to check |
| --- | --- | --- |
| Supplier quotes | Supplier + material | Net and tax-inclusive prices, tolerance |
| Reconciliation | Supplier + document number | Amounts, missing and duplicate entries |
| Orders | Order + line number | Quantity, dates and status |
| Inventory | Store + material | Stock changes and pack sizes |

Compare two sheets in one workbook, handle multi-row headers, map columns and reuse rules. General comparison flags duplicate keys for review. Pair files in batches, retry failed tasks, resume saved work and export a consolidated report. The ZIP includes a bilingual `Guide.html` and seven [synthetic CSV files](samples/) covering EU quotes, US orders and UK stock.

## Limits and privacy

- Each XLSX or CSV file supports up to 5 MiB and 30 columns. A batch accepts up to 100 files. General comparison allows 50,000 rows per file, or 100,000 for general CSV batches, with 600,000 cells per pair. Inventory allows 10,000 rows per file and 400,000 cells per pair.
- Keep long IDs and leading zeros as text. Check cached formula results, hidden rows, duplicates and currency codes. The app does not convert currencies.
- Back up in your current version and keep the old folder. Moving the HTML file, changing browser profiles or clearing browser data can make history inaccessible. Encrypted batches retain some visible metadata. Protect exports and older plaintext copies separately.
- This release includes the browser edition only. Windows installation testing and signing are pending.

## Help test RC7

Could you find the source rows? [Leave a short comment](https://github.com/JinWoss/RowRecheck/issues/1), [share trial feedback](https://github.com/JinWoss/RowRecheck/issues/new?template=trial.yml) or [report a bug](https://github.com/JinWoss/RowRecheck/issues/new?template=bug.yml). Comments are public. Use synthetic examples only. Keep workbooks, screenshots, customer details, backups and passwords private.

[Build and test](CONTRIBUTING.md) · [MIT License](LICENSE) · [Third-party notices](THIRD-PARTY-NOTICES.txt) · © 2026 RowRecheck contributors
