# RowRecheck RC7 · Check two supplier quotes

[简体中文](quickstart.zh.md) · [Download the offline ZIP](https://github.com/JinWoss/RowRecheck/releases/download/v0.13.0-rc.7/RowRecheck-v0.13.0-rc.7-browser.zip) · [Watch the English demo](https://github.com/JinWoss/RowRecheck/releases/download/v0.13.0-rc.7/RowRecheck-RC7-en.webm)

## 1. Open the sample

Extract everything, then open `RowRecheck.html` in a recent version of Edge or Chrome. Choose English at the top right of Home. System follows the browser’s preferred language. Select **Try sample quotes**. If you dismissed the tour, open **Supplier quotes** and try the sample there.

![Home with the sample quote shortcut](home-en.png)

## 2. Check the keys

Select **Review fields**. Two suppliers can quote the same material, so match on both supplier code and material ID. Compare tax-inclusive prices separately from net prices. Leave tolerance at 0.01.

![Matching keys and price columns](fields-en.png)

## 3. Trace a change to the original rows

Select **Compare**. Expect one changed group, one unchanged, one added and one removed. For material 0008, S01 raised the price from 11.30 to 12.43. Check row 2 in the previous file against row 3 in the current file. The S02 difference of 0.005 is within tolerance.

![Price changes and original row numbers](diff-en.png)

## 4. Share the result

Choose **Export report** and open the **Before and after** sheet in Excel. For a searchable PDF, select **Export PDF → Print preview**. To create a report in another language, change the language before exporting again. Saved files stay as they were.

![English print preview](preview-en.png)

## Try another scenario

- In the extracted `samples` folder, pair the two `eu-quotes` files using the supplier quotes template. Try `us-orders` with general comparison or compare two consecutive months of `uk-stock` with Inventory. Check currencies separately.
- If history seems empty, reopen the original file from its original path in the original browser profile. Avoid clearing browser data. Back up before upgrading. The ZIP includes a full offline `Guide.html`.
- [Tell us where you got stuck](https://github.com/JinWoss/RowRecheck/issues/1). Use synthetic data only. Keep files, screenshots, customer details and credentials private.
