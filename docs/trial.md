# 任选一个场景试用核表记 · Try one RowRecheck task

**[下载 RC7 / Download RC7](https://github.com/JinWoss/RowRecheck/releases/download/v0.13.0-rc.7/RowRecheck-v0.13.0-rc.7-browser.zip)** · [中文演示](https://github.com/JinWoss/RowRecheck/releases/download/v0.13.0-rc.7/RowRecheck-RC7-zh.webm) · [English demo](https://github.com/JinWoss/RowRecheck/releases/download/v0.13.0-rc.7/RowRecheck-RC7-en.webm) · [留言 / Reply](https://github.com/JinWoss/RowRecheck/issues/1)

## 简体中文

**[先试网页模拟题](https://jinwoss.github.io/RowRecheck/#zh/orders)**，无需下载或上传文件。以下步骤用于离线版。反馈请说明用的是网页示例还是离线版。

完整解压，在新版 Chrome 或 Edge 中打开 `RowRecheck.html`。用工作台右上角切换语言，然后选一个最接近日常工作的场景。全程只用内置模拟数据。

| 任务 | 从工作台开始 | 试着找出 |
| --- | --- | --- |
| 采购报价 | 采购报价 → 用示例练习 | 同样是物料 0008，哪家涨价，哪家在容差内？ |
| 财务对账 | 财务对账 → 用示例练习 | 哪一笔金额相同但余额变了？还有哪一笔换了币种？ |
| 订单核对 | 订单核对 → 用示例练习 | PO01 哪一行换了商品？哪一行只是日期写法变了？ |
| 库存盘点 | 库存练习 → 载入示例 | M1 在哪家门店多了一件？另一家呢？ |

保留默认设置，依次点「确认字段」和「开始核对」。如果平时要交表，可以试试导出报告，看看能否找回原表行号。

<details>
<summary>做完再看答案</summary>

- **采购**　S01 从 11.30 涨到 12.43，源行是 2 和 3。S02 差 0.005，在 0.01 的容差内。
- **财务**　S01 / 000001 的余额从 1200 变到 0。S02 / 000002 的币种从 USD 变为 CNY。核表记不换算汇率。
- **订单**　PO01 第 02 行从 K02 换成 K09。第 01 行日期等价。PO02 第 01 行数量从 4 到 5。
- **库存**　北京 M1 从 10 到 11，上海仍为 20。南京的 M3 移除，M4 新增。

</details>

[在招募帖留言](https://github.com/JinWoss/RowRecheck/issues/1)，说说你试了哪个场景、看到了什么或卡在哪里。如果愿意，再补一句上次在工作中怎么做、花了多久。没打开也可以反馈。[详细反馈表](https://github.com/JinWoss/RowRecheck/issues/new?template=trial.yml)

## English

**[Try the web demo](https://jinwoss.github.io/RowRecheck/#en/orders)** with fixed examples and no download. The steps below are for offline RC7. Please mention which version you tried in your feedback.

Extract the ZIP and open `RowRecheck.html` in a recent Chrome or Edge browser. Select English at the top right of Home before loading the sample. Choose one task that resembles your work. No data of your own is needed.

| Task | Start from Home | What to find |
| --- | --- | --- |
| Quotes | Supplier quotes → Try sample | For part 0008, which supplier raised its price and which change is within tolerance? |
| Reconciliation | Reconciliation → Try sample | Which invoice kept the same amount but changed balance? Which changed currency? |
| Orders | Orders → Try sample | Which PO01 line changed items? Which changed only the date format? |
| Inventory | Practice inventory → Load sample | Which store gained one unit of M1? What happened at the other store? |

Keep the defaults, select **Review fields → Compare** and check the result. If you usually send a report, try exporting one and tracing a change back to the original rows.

<details>
<summary>Check the answers for the English samples</summary>

- **Quotes** — S01 rose from 11.30 to 12.43 on rows 2 and 3. The S02 difference of 0.005 is within the 0.01 tolerance.
- **Reconciliation** — The balance for S01 / 000001 fell from 1200 to 0. The currency for S02 / 000002 changed from USD to EUR. No exchange rates are applied.
- **Orders** — PO01 line 02 changed from K02 to K09. Line 01 has an equivalent date. PO02 line 01 went from 4 units to 5.
- **Inventory** — M1 rose from 10 to 11 in London and held at 20 in Bristol. Leeds lost M3 and added M4.

</details>

[Leave one comment](https://github.com/JinWoss/RowRecheck/issues/1) with your task and what you found or where you got stuck. Optionally add how you handled this last time at work and how long it took. Trouble opening the app is useful feedback too. [Detailed feedback form](https://github.com/JinWoss/RowRecheck/issues/new?template=trial.yml)

**所有回复公开可见。请勿发送真实表格、截图、公司信息、联系方式或凭据。** All replies are public. Keep files, screenshots, company details, contact information and credentials private.
