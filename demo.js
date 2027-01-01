"use strict";
const $ = (id) => document.getElementById(id);
const routes = ["orders", "quotes", "invoices", "inventory"];
let en = !navigator.language.toLowerCase().startsWith("zh"),
  mode = 0;
const t = (zh, english) => (en ? english : zh);
function samples() {
  const city = t("北京", "London"),
    city2 = t("上海", "Bristol"),
    city3 = t("南京", "Leeds");
  return [
    {
      name: t("订单", "Orders"),
      title: t(
        "PO01 的哪一行换了商品？",
        "Which line of PO01 has a different item?",
      ),
      key: t("订单号 + 行号", "Order + line"),
      cols: t(["订单号", "行号", "商品编码"], ["Order", "Line", "Item code"]),
      left: [
        ["PO01", "01", "K01"],
        ["PO01", "02", "K02"],
        ["PO02", "01", "K03"],
      ],
      right: [
        ["PO01", "02", "K09"],
        ["PO01", "01", "K01"],
        ["PO02", "01", "K03"],
      ],
      correct: 0,
      why: t(
        "第 02 行从 K02 换成了 K09。只看订单号，容易把同一张订单的两行弄混。",
        "Line 02 switched from K02 to K09. Order number alone would match both lines.",
      ),
      tip: t(
        "第 01 行只是换了位置。第 02 行的商品编码变了。",
        "Line 01 moved without changing items. Check the item on line 02.",
      ),
      note: t(
        "PO02 的商品编码没变，完整样例中的数量从 4 变成了 5。",
        "The PO02 item stayed the same. Its quantity went from 4 to 5 in the full example.",
      ),
    },
    {
      name: t("采购", "Quotes"),
      title: t(
        "物料 0008，哪家涨价超过 0.01？",
        "Which price for part 0008 rose by more than 0.01?",
      ),
      key: t("供应商 + 物料", "Supplier + part"),
      cols: t(
        ["供应商", "物料", "含税单价"],
        ["Supplier", "Part", "Unit price"],
      ),
      left: [
        ["S01", "0008", "11.30"],
        ["S02", "0008", "22.60"],
        ["S03", "0010", "9.04"],
      ],
      right: [
        ["S02", "0008", "22.605"],
        ["S01", "0008", "12.43"],
        ["S04", "0010", "9.04"],
      ],
      correct: 1,
      why: t(
        "S01 涨了 1.13，涨幅 10%。S02 只涨了 0.005，仍在容差内。",
        "S01 rose by 1.13, or 10%. The 0.005 increase for S02 is within tolerance.",
      ),
      tip: t(
        "S02 的差额只有 0.005，核对规则允许相差 0.01。",
        "S02 changed by 0.005. The tolerance allows a difference of 0.01.",
      ),
      note: t(
        "S04 是新供应商。即使单价相同，也不能和 S03 配成同一条。",
        "S04 is new. A matching price does not make it the same supplier as S03.",
      ),
    },
    {
      name: t("财务", "Invoices"),
      title: t("哪张发票的余额归零了？", "Which invoice balance fell to zero?"),
      key: t("供应商 + 发票号", "Supplier + invoice"),
      cols: t(["供应商", "票号", "余额"], ["Supplier", "Invoice", "Balance"]),
      left: [
        ["S01", "000001", "1200"],
        ["S02", "000001", "75"],
        ["S02", "000002", "80"],
      ],
      right: [
        ["S02", "000001", "75"],
        ["S01", "000001", "0"],
        ["S02", "000002", "80"],
      ],
      correct: 1,
      why: t(
        "S01 的余额从 1200 变为 0。两家供应商都用了票号 000001，需要一起核对供应商编码。",
        "The balance for S01 went from 1200 to 0. Both suppliers used invoice 000001, so supplier code matters.",
      ),
      tip: t(
        "这是 S02 的同号发票，余额仍为 75。请再找 S01。",
        "This is the invoice for S02. Its balance is still 75. Look for S01.",
      ),
      note: t(
        "余额仍是 80。完整中文样例里，这一行的币种从 USD 变为 CNY。",
        "The balance is still 80. In the full English example, the currency changed from USD to EUR.",
      ),
    },
    {
      name: t("库存", "Stock"),
      title: t(
        "哪家门店的 M1 多了一件？",
        "Which store gained one unit of M1?",
      ),
      key: t("物料 + 门店", "Item + store"),
      cols: t(["物料", "门店", "数量"], ["Item", "Store", "Quantity"]),
      left: [
        ["M1", city, "10"],
        ["M1", city2, "20"],
        ["001", city, "12"],
        ["1", city, "7"],
        ["M3", city3, "8"],
      ],
      right: [
        ["M1", city2, "20"],
        ["M1", city, "11"],
        ["001", city, "12"],
        ["1", city, "7"],
        ["M4", city3, "8"],
      ],
      correct: 1,
      why: t(
        "北京的 M1 从 10 件增至 11 件。上海仍为 20 件。",
        "London went from 10 to 11 units of M1. Bristol stayed at 20.",
      ),
      tip: t(
        "上海的 M1 仍是 20 件。换个门店看看。",
        "Bristol still has 20 units of M1. Try the other store.",
      ),
      note: t(
        "物料号必须完全一致。001 和 1 是两种物料，M4 是本期新增。",
        "Match the full item ID. Items 001 and 1 are distinct, and M4 is new.",
      ),
    },
  ];
}
let data,
  selected = null,
  solved = false;
function make(tag, label) {
  const el = document.createElement(tag);
  if (label !== undefined) el.textContent = label;
  return el;
}
function drawTable(id, rows, isCurrent) {
  const table = make("table");
  table.createCaption().textContent = isCurrent
    ? t("本期 · 选一行", "Current · Pick a row")
    : t("上期 · 基准", "Previous · Baseline");
  const row = table.createTHead().insertRow();
  for (const s of ["#", ...data.cols]) {
    let cell = make("th", s);
    cell.scope = "col";
    row.append(cell);
  }
  const body = table.createTBody();
  rows.forEach((values, i) => {
    const tr = body.insertRow();
    const th = make("th", i + 2);
    th.scope = "row";
    tr.append(th);
    values.forEach((v, j) => {
      const td = tr.insertCell();
      if (isCurrent && j === 2) {
        const b = make("button", v);
        b.setAttribute(
          "aria-label",
          t("选择第 " + (i + 2) + " 行，", "Select row " + (i + 2) + ", ") +
            values.join(" / "),
        );
        b.setAttribute("aria-pressed", "false");
        td.append(b);
      } else td.textContent = v;
    });
    if (isCurrent)
      tr.onclick = () => {
        pick(i);
        if (innerWidth <= 800) $("live").scrollIntoView({ block: "nearest" });
      };
  });
  $(id).replaceChildren(table);
}
function pick(i) {
  selected = i;
  const current = data.right[i];
  const prev = data.left.findIndex(
    (v) => v[0] === current[0] && v[1] === current[1],
  );
  for (const [id, n] of [
    ["before", prev],
    ["after", i],
  ]) {
    $(id)
      .querySelectorAll("tbody tr")
      .forEach((r, j) => {
        r.classList.toggle("picked", j === n);
        if (id === "after")
          r.querySelector("button").setAttribute(
            "aria-pressed",
            String(j === n),
          );
      });
  }
  solved = i === data.correct;
  const match =
    prev < 0
      ? t("上期无匹配行", "No previous match")
      : t("上期第 " + (prev + 2) + " 行", "Previous row " + (prev + 2));
  $("summary").textContent =
    (solved ? t("找到了！", "Correct! ") : "") +
    match +
    " → " +
    t("本期第 " + (i + 2) + " 行", "Current row " + (i + 2));
  $("why").textContent = solved
    ? data.why
    : i === 0 || (mode === 0 && i === 1)
      ? data.tip
      : data.note;
  $("action").textContent = solved
    ? t("下一题", "Next example")
    : t("查看答案", "Show answer");
}
function render() {
  const list = samples();
  data = list[mode];
  selected = null;
  solved = false;
  document.documentElement.lang = t("zh-CN", "en");
  document.title = t("核表记 · ", "RowRecheck · ") + data.title;
  $("brand").textContent = t("核表记", "RowRecheck");
  $("lang").textContent = t("English", "简体中文");
  $("headline").textContent = t(
    "两张表，哪一行变了？",
    "Two spreadsheets. What changed?",
  );
  $("intro").textContent = t(
    "用核表记的模拟数据，试试按关键字段核对 Excel 和 CSV。",
    "Try matching Excel and CSV rows by key columns with sample data from RowRecheck.",
  );
  $("modes").setAttribute("aria-label", t("选择场景", "Choose a scenario"));
  const nav = list.map((item, j) => {
    const b = make("button", item.name);
    b.setAttribute("aria-pressed", String(j === mode));
    b.onclick = () => {
      if (j !== mode) {
        mode = j;
        route();
        $("modes").children[j].focus({ preventScroll: true });
      }
    };
    return b;
  });
  $("modes").replaceChildren(...nav);
  $("question").textContent = data.title;
  $("prompt").textContent =
    t("匹配字段为", "Match on ") +
    data.key +
    t(
      "。选一行查看对应的上期记录。",
      ". Choose a current row to trace its match.",
    );
  $("reset").textContent = t("重试", "Reset");
  drawTable("before", data.left, false);
  drawTable("after", data.right, true);
  $("summary").textContent = t(
    "选择本期表格中的一行",
    "Select a row in the current table",
  );
  $("why").textContent = t(
    "行号来自原表，第一行是表头。这里仅展示与问题相关的列。",
    "Row 1 contains the headers. This exercise shows only the relevant columns.",
  );
  $("action").textContent = t("查看答案", "Show answer");
  $("full").textContent = t(
    "用自己的表格核对",
    "Compare your own files offline",
  );
  $("instructions").textContent = t(
    "完整解压，用 Chrome 或 Edge 打开 RowRecheck.html。每份文件最多 5 MiB、30 列。",
    "Extract the ZIP and open RowRecheck.html in Chrome or Edge. Up to 5 MiB and 30 columns per file.",
  );
  $("download").textContent = t("下载离线版 RC7", "Download RC7 ZIP");
  $("note").textContent = t(
    "此页只演示预设样例，不接收文件。公开反馈请勿附带业务资料。",
    "Examples only. This page accepts no files. Keep private data out of public feedback.",
  );
  $("guide").textContent = t("操作指南", "Guide");
  $("guide").hash = en ? "english" : "";
  $("feedback").textContent = t("分享试用感受", "Share feedback");
}
function route() {
  const hash = "#" + (en ? "en" : "zh") + "/" + routes[mode];
  if (location.hash !== hash) history.replaceState(null, "", hash);
  render();
}
function read() {
  const [lang, slug] = location.hash.slice(1).split("/");
  if (lang === "en" || lang === "zh") en = lang === "en";
  mode = Math.max(0, routes.indexOf(slug));
  render();
}
$("lang").onclick = () => {
  const i = selected;
  en = !en;
  route();
  if (i !== null) pick(i);
};
$("reset").onclick = render;
$("action").onclick = () => {
  if (!solved) {
    pick(data.correct);
    $("live").scrollIntoView({ block: "nearest" });
  } else {
    mode = (mode + 1) % routes.length;
    route();
    $("modes").children[mode].focus({ preventScroll: true });
    $("modes").scrollIntoView({ block: "nearest" });
  }
};
window.addEventListener("hashchange", read);
read();
