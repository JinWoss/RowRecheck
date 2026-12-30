// Fold layout differences only. Units, tax basis and currency remain part of a label.
export const fold = (label: string) =>
  label
    .normalize('NFKC')
    .replace(/[\s_\-\u200B\uFEFF]/g, '')
    .toLowerCase()
const groups = {
  order: [
    '订单号',
    '订单编号',
    '订单号码',
    '订单编码',
    'order id',
    'order no',
    'order number',
    '销售订单号',
  ],
  po: [
    '采购订单号',
    '采购单号',
    '采购订单编号',
    'purchase order',
    'po no',
    'po number',
    'PO号',
  ],
  line: [
    '行号',
    '行项目号',
    '行项目编号',
    '订单行号',
    '明细行号',
    'line id',
    'line no',
    'line number',
    'line item no',
  ],
  material: [
    '物料号',
    '物料编号',
    '物料编码',
    '料号',
    '物料代码',
    'material no',
    'material id',
    'material code',
    'part number',
    'part no',
  ],
  sku: [
    'sku',
    'sku编码',
    'sku编号',
    '商品编码',
    '商品编号',
    '货号',
    '产品编码',
    'item code',
    'product code',
    'item no',
  ],
  supplier: [
    '供应商编号',
    '供应商编码',
    '供应商代码',
    '供方编码',
    'vendor id',
    'supplier id',
    'supplier code',
    'vendor code',
  ],
  invoice: ['发票号码', '发票号', 'invoice number', 'invoice no', 'invoice id'],
  document: ['单号', '单据号', '单据编号', 'document no', 'document number'],
  employee: ['工号', '员工编号', '员工工号', 'employee id'],
  id: ['ID'],
  store: ['门店编号', '门店编码', '门店代码', 'store code', 'store id'],
  shop: ['门店', '店铺', '门店名称', 'store', 'store name'],
  bin: ['库位', '货位', '仓位', '库位编码', 'bin', 'storage bin'],
  qty: ['数量', 'qty', 'quantity'],
  stock: [
    '库存数量',
    '结存数量',
    '期末库存',
    '库存量',
    '现存量',
    '账面库存',
    'on hand',
    'on hand qty',
    'stock qty',
  ],
  unit: ['单位', '计量单位', '基本单位', 'unit', 'uom', 'unit of measure'],
  price: ['单价', 'unit price', 'price per unit'],
  gross: ['含税单价', '含税价', '单价(含税)', 'unit price incl tax'],
  net: [
    '未税单价',
    '不含税单价',
    '单价(未税)',
    '单价(不含税)',
    'unit price excl tax',
  ],
  amount: ['金额', 'amount', '合计金额', '总金额', 'total amount'],
  balance: ['余额', '结余金额', 'balance'],
  currency: ['币种', '货币', 'currency', 'currency code'],
  product: [
    '品名',
    '商品名称',
    '商品',
    '产品名称',
    '物料名称',
    'item name',
    'product name',
  ],
  date: ['交期', '交货日期', '交付日期', 'delivery date', '交货时间'],
  status: ['交付状态', '交货状态', 'delivery status'],
  memo: ['备注', '说明', 'remarks', 'remark', 'note'],
}
const aliases = new Map<string, string>()
for (const [key, words] of Object.entries(groups))
  for (const w of words) aliases.set(fold(w), key)
const ids = new Set([
  'order',
  'po',
  'line',
  'material',
  'sku',
  'supplier',
  'invoice',
  'document',
  'employee',
  'id',
  'store',
])
export function concept(label: string) {
  const path = label.split(' / ')
  const leaf = fold(path.at(-1) ?? '')
  const kind = aliases.get(leaf)
  if (!kind || path.length === 1) return kind
  if (
    ['price', 'amount', 'qty', 'stock', 'balance', 'net', 'gross'].includes(
      kind,
    ) &&
    path
      .slice(0, -1)
      .some((x) =>
        /含税|未税|不含税|本币|外币|USD|CNY|EUR|GBP|JPY|RMB|港币|欧元|折扣|单价|人民币|美元|期初|期末|入库|出库|实收|应付|已付|销售|采购价|采购$|批发|零售|进价|成本|sell|purchase price|gross|net|excluding|including/i.test(
          x,
        ),
      )
  )
    return undefined
  return kind
}
export const identifier = (s: string) => ids.has(concept(s) ?? '')
export function correspond(left: string[], right: string[]) {
  const target = left.map(() => -1)
  const used = new Set<number>()
  for (const normalize of [(s: string) => s.trim(), fold, concept]) {
    const a = left.map(normalize),
      b = right.map(normalize)
    a.forEach((v, i) => {
      if (
        !v ||
        target[i] >= 0 ||
        a.indexOf(v) !== a.lastIndexOf(v) ||
        b.indexOf(v) !== b.lastIndexOf(v)
      )
        return
      const j = b.indexOf(v)
      if (j >= 0 && !used.has(j)) {
        target[i] = j
        used.add(j)
      }
    })
  }
  return target
}
