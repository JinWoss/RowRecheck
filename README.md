# 核表记 · RowRecheck — Excel / CSV 表格比对与对账

[English](README.en.md) · [下载 RC6 浏览器版](https://github.com/JinWoss/RowRecheck/releases/download/v0.13.0-rc.6/RowRecheck-v0.13.0-rc.6-browser.zip) · [48 秒演示](https://github.com/JinWoss/RowRecheck/releases/download/v0.13.0-rc.6/RowRecheck-RC6.webm) · [中文手册](docs/RowRecheck-Guide-ZH.pdf)

**两张报价单，行序变了、列名改了，哪些物料真的涨价了？** 核表记按供应商、物料号等业务字段匹配 Excel 和 CSV。你可以逐项查看新旧值，从报告回到两张表的原始行。

文件在本机浏览器里处理。无需安装、登录或上传表格。当前为 **v0.13.0-rc.6 公开测试版**，界面为简体中文，暂不支持切换语言。

**参与两分钟试用** · [用内置报价找一条涨价记录](https://github.com/JinWoss/RowRecheck/issues/1) · [提交试用反馈](https://github.com/JinWoss/RowRecheck/issues/new?template=trial.yml) · [报告故障](https://github.com/JinWoss/RowRecheck/issues/new?template=bug.yml)

只使用模拟数据即可。打不开、找不到差异或看不懂报告，都可以在置顶帖直接留言。

![核表记的工作台和采购报价核对界面](docs/rc6/cover.png)

## 两分钟找到第一条涨价记录

1. 下载上方的**浏览器版 ZIP**，将整个压缩包解压到固定目录。使用新版 Edge 或 Chrome 打开 `开始试用.html`，点「打开核表记」。直接使用工具可打开 `RowRecheck.html`。
2. 在工作台点「体验采购核对」→「确认字段」。用供应商编码和物料号共同匹配，单价容差保留为 0.01。
3. 点「开始核对」→「变化 1」。找出供应商 S01 的物料 0008，含税单价从 **11.30 涨到 12.43**。S02 的差额只有 0.005，仍在容差内。
4. 点「导出报告」，在「新旧对照」里核查两期源行。

![筛选一组变化，查看供应商、物料号与单价的新旧值](docs/rc6/change.png)

想试边界情况？用压缩包里的两份练习 CSV 完成 [三项练习](docs/rc6/内测任务卡.md)，再看 [核验答案](docs/rc6/核验答案.md)。这组数据与内置示例不同，包含 20 位编号、重复键、币种变化和刚好落在容差边界的报价。

## 选哪种核对方式

| 业务场景 | 建议匹配字段 | 复核重点 |
| --- | --- | --- |
| 采购报价 | 供应商编码 + 物料号 | 单价容差、币种、空白报价 |
| 订单与供应商对账 | 订单号 + 行号 | 增删、数量、金额、日期 |
| 库存盘点 | 物料号 + 门店 | 拆仓、箱规、异常数量 |
| 多门店月结 | 按文件名或目录配对，再套用规则 | 中断恢复、失败重试、汇总差异 |

支持同一工作簿中不同工作表、多行表头、字段映射和规则复用。重复键会列为待确认，避免擅自选中第一条。可导出 Excel 报告、标记副本或可搜索 PDF。更多 [模拟样表](samples/) 可用于复现和测试。

## 使用边界和数据保护

- 支持 XLSX 和 CSV。每份最多 5 MiB、30 列，每批最多 100 份。通用核对每份最多 5 万行，批量通用 CSV 每份最多 10 万行，两表合计最多 60 万格。库存核对每份最多 1 万行，两表合计最多 40 万格。
- 请将长编号和带前导零的编号保存为文本。源表已经丢失的数字无法还原。先检查公式、隐藏区域、重复键和币种，再采用报告结果。
- 建议先用模拟数据试用。备份并验证原有数据后再切换版本。更换浏览器配置、移动 HTML 或清理站点数据可能影响历史记录。
- 加密批次仍会显示部分元数据。另存加密批次不会删除旧明文副本。导出的普通报告需要单独保护。请妥善保管口令。
- 本次仅发布浏览器版。Windows 安装与升级仍待隔离环境验证，发行人签名尚未完成。

## 开发与反馈

[本地构建与测试](CONTRIBUTING.md) · [RC6 发布说明](https://github.com/JinWoss/RowRecheck/releases/tag/v0.13.0-rc.6) · [提交问题](https://github.com/JinWoss/RowRecheck/issues/new/choose)

反馈请使用最小模拟样本。公开 Issue 中请勿提交原表、客户信息、备份、口令或含敏感内容的截图。试用页仅生成本地反馈文件，由你决定是否分享。

项目自有代码采用 [MIT 许可](LICENSE)，Copyright (c) 2026 RowRecheck contributors。请一并保留 [第三方声明](THIRD-PARTY-NOTICES.txt)。
