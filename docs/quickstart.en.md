# Compare two quotes in RowRecheck RC6

[Download the offline browser kit](https://github.com/JinWoss/RowRecheck/releases/download/v0.13.0-rc.6/RowRecheck-v0.13.0-rc.6-browser.zip) · [English overview](../README.en.md) · [Leave feedback](https://github.com/JinWoss/RowRecheck/issues/1)

RC6 has a Simplified Chinese interface. Use the matching labels below. There is no language switch in this build.

## First comparison

Extract the entire ZIP into its own folder. Open `RowRecheck.html` in Edge or Chrome. Leave your own spreadsheets closed. If your computer blocks the file, stop and follow your organization's software policy.

| On screen | What to do |
| --- | --- |
| 体验采购核对 | Load the built-in supplier quotes. |
| 确认字段 | Keep the supplier and item as the joint key. Leave the price tolerance at 0.01. |
| 开始核对 | Compare both tables. |
| 变化 | Select changed rows. Read the price before and after. |
| 导出报告 | Save a report locally. |
| 新旧对照 | In the exported workbook, open this sheet to trace a price to the original rows. |

![Changes in the sample quote](rc6/change.png)

You should see one change, one match, one addition and one removal. Supplier S01 raised the price of item 0008 from 11.30 to 12.43. A difference of 0.005 is within tolerance.

## Try the two practice files

These are a second dataset. After saving the sample report, reopen the app. Choose 采购报价 (supplier quotes), then 选择自己的文件 (select files). Load `练习报价_上期.csv` first and `练习报价_本期.csv` second. Import them directly to preserve identifiers. Keep the same key and tolerance.

| Result | Groups | What to check |
| --- | ---: | --- |
| 变化 · Changed | 2 | A 20-digit ID has a price difference just over 0.01. Another item changed currency. |
| 待确认 · Review | 2 | One group has duplicate keys. Another has missing prices. |
| 一致 · Matched | 2 | The difference for S01 / 0008 is exactly 0.01. Item 8 is a separate ID. |
| 新增 · Added | 1 | S06 / 0044 appears only in the new file. |
| 移除 · Removed | 1 | S04 / 0033 appears only in the previous file. |

The report contains ten detail rows for eight groups because a duplicate group expands into three source records. Keep reports private. [Tell us where you got stuck](https://github.com/JinWoss/RowRecheck/issues/new?template=trial.yml) without sharing files, screenshots or business data.
