# 核表记 RowRecheck · 离线核对 Excel 和 CSV

**简体中文** · [English](README.en.md) · [下载 RC7 浏览器版 ZIP](https://github.com/JinWoss/RowRecheck/releases/download/v0.13.0-rc.7/RowRecheck-v0.13.0-rc.7-browser.zip) · [中文演示](https://github.com/JinWoss/RowRecheck/releases/download/v0.13.0-rc.7/RowRecheck-RC7-zh.webm)

**[免下载，先试一道订单核对题](https://jinwoss.github.io/RowRecheck/#zh/orders)** · [四项离线任务](docs/trial.md) · [直接留言](https://github.com/JinWoss/RowRecheck/issues/1)

还可以试试[采购报价](https://jinwoss.github.io/RowRecheck/#zh/quotes)、[财务对账](https://jinwoss.github.io/RowRecheck/#zh/invoices)或[库存盘点](https://jinwoss.github.io/RowRecheck/#zh/inventory)。网页只展示模拟数据。核对自己的表格请下载离线版。

**报价表换了行序，同一件物料又有多家供应商，怎么找出哪一家涨价了？** 核表记用供应商编码和物料号一起匹配，把旧值、新值和两张表的原始行号放在同一行。下面的示例中，S01 的含税单价从 **11.30 涨到 12.43**，S02 的差额在容差内。

![核表记新旧值对照，物料 0008 的两家供应商分别显示变化和一致](docs/diff-zh.png)

## 用两份模拟报价试一次

1. [下载浏览器版 ZIP](https://github.com/JinWoss/RowRecheck/releases/download/v0.13.0-rc.7/RowRecheck-v0.13.0-rc.7-browser.zip) 并完整解压，用新版 Edge 或 Chrome 打开 `RowRecheck.html`。无需安装、登录或上传表格，断网也能核对。
2. 在工作台选「体验采购核对」→「确认字段」。保留供应商和物料两个匹配列，单价容差为 0.01。
3. 点「开始核对」。检查上期第 2 行、本期第 3 行，再点「导出报告」，在 Excel「新旧对照」里复核。选「导出 PDF」可预览并保存可搜索的简报。

**RC7 中英文公开测试版** 会跟随浏览器首选语言，中文环境用简体中文，其他环境用英文。在工作台右上角或侧栏可随时切换。界面、帮助、应用提示和新生成的报告随之切换。源数据和已保存的报告保持原样。

[工作台截图](docs/home-zh.png) · [带图操作步骤](docs/quickstart.zh.md) · [发布说明与校验文件](https://github.com/JinWoss/RowRecheck/releases/tag/v0.13.0-rc.7)

## 还能核对哪些表

| 场景 | 建议匹配字段 | 复核重点 |
| --- | --- | --- |
| 采购报价 | 供应商 + 物料 | 含税与未税单价、容差 |
| 财务对账 | 供应商 + 票据 | 金额差异、遗漏和重复 |
| 订单 | 订单号 + 行号 | 数量、日期、状态 |
| 库存 | 门店 + 物料 | 数量、拆箱和箱规 |

支持同一工作簿内两个工作表、多行表头、字段映射与规则复用。通用核对会标出重复匹配键供人工确认。多份文件可批量配对、重试失败任务、保存进度和导出汇总。压缩包内有双语 `Guide.html` 和 7 份[模拟 CSV](samples/)，可练习欧洲报价、美国订单和英国库存。

## 使用边界与数据保护

- 每份 XLSX 或 CSV 最多 5 MiB、30 列，每批最多 100 份。通用核对每份最多 5 万行，批量通用 CSV 每份最多 10 万行，两表合计最多 60 万格。库存核对每份最多 1 万行，两表合计最多 40 万格。
- 长编号与前导零请按文本保存。请人工复核公式缓存、隐藏行、重复项和币种。工具不做汇率换算。
- 升级前先在旧版备份，保留原目录。移动 HTML、更换浏览器配置或清除浏览器数据都可能导致历史记录不可访问。加密批次仍有部分元数据可见，旧的明文副本不会自动删除，导出报告需另行保管。
- 本次仅发布浏览器版。Windows 安装版仍待独立环境验证和签名。

## 参与测试

能否找到上涨的那一行？在[招募帖](https://github.com/JinWoss/RowRecheck/issues/1)留一句使用感受，或[提交试用反馈](https://github.com/JinWoss/RowRecheck/issues/new?template=trial.yml)和[报告故障](https://github.com/JinWoss/RowRecheck/issues/new?template=bug.yml)。公开反馈请只用虚构数据，不要上传业务表格、截图、客户资料、备份或口令。

[本地构建与测试](CONTRIBUTING.md) · [MIT 许可](LICENSE) · [第三方声明](THIRD-PARTY-NOTICES.txt) · © 2026 RowRecheck contributors
