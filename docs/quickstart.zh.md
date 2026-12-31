# 核表记 RC7 · 用模拟报价核对一次

[English](quickstart.en.md) · [下载离线包](https://github.com/JinWoss/RowRecheck/releases/download/v0.13.0-rc.7/RowRecheck-v0.13.0-rc.7-browser.zip) · [看中文演示](https://github.com/JinWoss/RowRecheck/releases/download/v0.13.0-rc.7/RowRecheck-RC7-zh.webm)

## 1. 选择语言和示例

完整解压，用新版 Edge 或 Chrome 打开 `RowRecheck.html`。在工作台右上角选「简体中文」或 English。「跟随系统」会读取浏览器首选语言。点击「体验采购核对」。若已关闭引导，从「采购报价」进入示例练习。

![从工作台选择采购报价练习](home-zh.png)

## 2. 先确认匹配列

选择「确认字段」。同一物料可以由不同供应商报价，单用物料号无法区分。请同时匹配供应商和物料，把含税、未税单价分别对应，保留 0.01 的容差。

![核查两张表的对应列和容差](fields-zh.png)

## 3. 复核结果和原始行号

点「开始核对」，应看到变化、一致、新增和移除各一组。物料 0008 在 S01 的报价从 11.30 涨到 12.43，原始行号是 2 和 3。S02 差了 0.005，按当前规则算一致。

![查看新旧值和原表行号](diff-zh.png)

## 4. 选择交付方式

「导出报告」生成 Excel，查看「新旧对照」工作表。「导出 PDF」→「打印预览」可保存可搜索的 PDF。要生成另一种语言的报告，请先切换语言再导出。既有文件不会被翻译。

![预览中文核对简报](preview-zh.png)

## 换成自己的场景

- 先用压缩包里 `samples` 的模拟文件。欧洲报价用 `eu-quotes` 两份文件和采购报价模板，美国订单用 `us-orders` 两份文件做通用核对，英国库存用 `uk-stock` 相邻两月做库存核对。请勿混用币种。
- 看不到历史时，先在原浏览器配置下打开原路径的旧版，切勿急着清除浏览器数据。升级前先备份。更多说明见解压目录下的 `Guide.html`。
- [告诉我们哪一步卡住了](https://github.com/JinWoss/RowRecheck/issues/1)。请只写模拟操作，不要上传文件、截图、客户资料或口令。
