import { ShopState } from "../types";
import { Language } from "../i18n/translations";

export function buildStandaloneAgentHtml(state: ShopState, defaultLang: Language = "en"): string {
  const safeJson = JSON.stringify(state).replace(/</g, "\\u003c");
  const generatedDate = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return `<!doctype html>
<html lang="${defaultLang}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${state.shopName} — Offline AI Agent</title>
  <style>
    :root {
      --bg: #f6f7f9;
      --surface: #ffffff;
      --ink: #0f172a;
      --muted: #64748b;
      --line: #e2e8f0;
      --accent: #1e3a5f;
      --accent-hover: #162c49;
      --ok: #15803d;
      --warn: #b45309;
      --bad: #b91c1c;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans Bengali", Roboto, sans-serif;
      background: var(--bg);
      color: var(--ink);
      line-height: 1.5;
    }
    .shell {
      max-width: 1120px;
      margin: 0 auto;
      padding: 24px 20px 48px;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding-bottom: 18px;
      border-bottom: 1px solid var(--line);
      margin-bottom: 24px;
    }
    .brand {
      font-size: 20px;
      font-weight: 700;
      letter-spacing: -0.02em;
    }
    .meta {
      font-size: 13px;
      color: var(--muted);
    }
    .lang-check {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 7px 12px;
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      user-select: none;
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 10px;
      margin-bottom: 24px;
      overflow: hidden;
    }
    .kpi {
      padding: 16px 20px;
      border-right: 1px solid var(--line);
    }
    .kpi:last-child { border-right: none; }
    .kpi-label {
      font-size: 12px;
      color: var(--muted);
      margin-bottom: 4px;
    }
    .kpi-val {
      font-size: 22px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    .layout {
      display: grid;
      grid-template-columns: 1fr 310px;
      gap: 20px;
      align-items: start;
    }
    @media (max-width: 860px) {
      .layout { grid-template-columns: 1fr; }
      .kpi { border-right: none; border-bottom: 1px solid var(--line); }
      .kpi:last-child { border-bottom: none; }
    }
    .panel {
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 10px;
      overflow: hidden;
    }
    .panel-head {
      padding: 14px 18px;
      border-bottom: 1px solid var(--line);
      font-size: 14px;
      font-weight: 600;
    }
    .chat-log {
      height: 440px;
      overflow-y: auto;
      padding: 18px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .msg {
      max-width: 88%;
      padding: 12px 15px;
      border-radius: 8px;
      font-size: 14px;
      white-space: pre-wrap;
    }
    .msg.user {
      align-self: flex-end;
      background: var(--accent);
      color: #ffffff;
    }
    .msg.agent {
      align-self: flex-start;
      background: #f1f5f9;
      color: var(--ink);
      border: 1px solid var(--line);
    }
    .composer {
      display: flex;
      gap: 10px;
      padding: 14px 18px;
      border-top: 1px solid var(--line);
      background: #fcfcfd;
    }
    .composer input {
      flex: 1;
      padding: 10px 14px;
      border: 1px solid var(--line);
      border-radius: 8px;
      font-size: 14px;
      outline: none;
    }
    .composer input:focus {
      border-color: var(--accent);
    }
    button.primary {
      background: var(--accent);
      color: #fff;
      border: none;
      border-radius: 8px;
      padding: 10px 18px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    button.primary:hover { background: var(--accent-hover); }
    .prompts {
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .prompt-btn {
      text-align: left;
      background: #f8fafc;
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 10px 12px;
      font-size: 13px;
      color: var(--ink);
      cursor: pointer;
    }
    .prompt-btn:hover {
      background: #eef2f7;
      border-color: #cbd5e1;
    }
    .table-wrap {
      overflow-x: auto;
      padding: 12px 18px 18px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
      font-variant-numeric: tabular-nums;
    }
    th, td {
      text-align: left;
      padding: 8px 10px;
      border-bottom: 1px solid var(--line);
    }
    th { color: var(--muted); font-weight: 500; }
    .right { text-align: right; }
    .warn { color: var(--warn); font-weight: 600; }
    .bad { color: var(--bad); font-weight: 600; }
  </style>
</head>
<body>
  <div class="shell">
    <header>
      <div>
        <div class="brand" id="shopTitle"></div>
        <div class="meta" id="shopMeta"></div>
      </div>
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
        <span class="meta" id="genMeta"></span>
        <label class="lang-check">
          <input type="checkbox" id="langCheckbox" ${defaultLang === "bn" ? "checked" : ""} />
          <span>বাংলা (Bangla)</span>
        </label>
      </div>
    </header>

    <section class="kpis" id="kpiBar"></section>

    <div class="layout">
      <section class="panel">
        <div class="panel-head" id="chatPanelHead"></div>
        <div class="chat-log" id="chatLog"></div>
        <form class="composer" id="chatForm">
          <input type="text" id="chatInput" autocomplete="off" />
          <button type="submit" class="primary" id="askBtn"></button>
        </form>
      </section>

      <aside class="panel">
        <div class="panel-head" id="quickPanelHead"></div>
        <div class="prompts" id="promptList"></div>
      </aside>
    </div>

    <section class="panel" style="margin-top: 20px;">
      <div class="panel-head" id="lowPanelHead"></div>
      <div class="table-wrap" id="lowStockTable"></div>
    </section>
  </div>

  <script>
    const SHOP = ${safeJson};
    let LANG = ${JSON.stringify(defaultLang)};
    const fmt = (n) => {
      const val = Number(n) || 0;
      if (SHOP.currency === 'BDT') return '৳' + new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(val);
      return new Intl.NumberFormat('en-US', { style: 'currency', currency: SHOP.currency || 'USD', maximumFractionDigits: 2 }).format(val);
    };
    const units = (g) => Object.values(g.sizes || {}).reduce((s, q) => s + (Number(q) || 0), 0);

    const activeStaff = (SHOP.employees || []).filter(e => e.status === 'Active').length;
    const totalUnits = (SHOP.inventory || []).reduce((s, g) => s + units(g), 0);
    const retailVal = (SHOP.inventory || []).reduce((s, g) => s + units(g) * g.retailPrice, 0);
    const currentPayroll = (SHOP.payroll || []).filter(p => p.period === SHOP.currentPeriod);
    const netPayroll = currentPayroll.reduce((s, p) => s + (Number(p.netPay) || 0), 0);
    const lowStock = (SHOP.inventory || []).filter(g => units(g) <= g.reorderLevel);

    const UI = {
      en: {
        agentSuffix: ' — AI Agent',
        periodPrefix: 'Active period: ',
        genMeta: 'Offline Snapshot Agent · ${generatedDate}',
        chatHead: 'Shop Data Query Agent',
        placeholder: 'Ask about low stock, sizes, payroll totals, staff attendance, or suppliers...',
        askBtn: 'Ask Agent',
        quickHead: 'Quick Queries',
        lowHead: 'Embedded Low-Stock Garment Snapshot',
        kpis: ['Active Staff', 'Payroll (' + (SHOP.currentPeriod || 'Current') + ')', 'Garment Units', 'Retail Stock Value', 'Low-Stock SKUs'],
        prompts: [
          ['Low stock & sold-out sizes', 'Which garments are low stock or sold out in any size?'],
          ['Current payroll summary', 'Summarize payroll for the current period.'],
          ['Staff & attendance today', 'Who is on the team and what is today attendance?'],
          ['Inventory value by category', 'Show inventory valuation by category.'],
          ['Top sales staff', 'Who are our top sales contributors?'],
          ['Supplier reorder plan', 'Generate a reorder plan with supplier costs.']
        ],
        headers: ['SKU', 'Garment', 'Category', 'Units', 'Reorder At', 'Zero-Stock Sizes'],
        noLow: 'All garments are above reorder thresholds.',
        none: 'None',
        welcome: 'Hello! I am running completely offline using your embedded snapshot of ' + SHOP.shopName + ' (' + (SHOP.employees || []).length + ' employees, ' + (SHOP.inventory || []).length + ' garment SKUs, payroll period ' + (SHOP.currentPeriod || '') + '). Ask me anything about your shop data.'
      },
      bn: {
        agentSuffix: ' — অফলাইন এআই এজেন্ট',
        periodPrefix: 'চলতি মাস: ',
        genMeta: 'অফলাইন এজেন্ট · ${generatedDate}',
        chatHead: 'দোকানের তথ্য অনুসন্ধান এজেন্ট',
        placeholder: 'কম স্টক, সাইজ, বেতন, কর্মচারী উপস্থিতি বা সাপ্লায়ার সম্পর্কে লিখুন...',
        askBtn: 'জিজ্ঞাসা করুন',
        quickHead: 'দ্রুত প্রশ্নসমূহ',
        lowHead: 'কম স্টক থাকা গার্মেন্টসের তালিকা',
        kpis: ['সক্রিয় কর্মচারী', 'বেতন (' + (SHOP.currentPeriod || 'চলতি') + ')', 'মোট পোশাক', 'বিক্রয়মূল্য', 'কম স্টক SKU'],
        prompts: [
          ['কম স্টক ও শেষ হওয়া সাইজ', 'কম স্টক বা শেষ হওয়া সাইজ দেখাও'],
          ['চলতি মাসের বেতন সারসংক্ষেপ', 'বেতন সারসংক্ষেপ দেখাও'],
          ['কর্মচারী ও আজকের উপস্থিতি', 'কর্মচারী এবং আজকের উপস্থিতি দেখাও'],
          ['ক্যাটাগরি অনুযায়ী স্টক মূল্য', 'ক্যাটাগরি অনুযায়ী স্টকের মূল্য দেখাও'],
          ['শীর্ষ বিক্রয়কর্মী', 'শীর্ষ বিক্রয়কর্মী কারা?'],
          ['সাপ্লায়ার পুনঃঅর্ডার পরিকল্পনা', 'সাপ্লায়ার পুনঃঅর্ডার পরিকল্পনা দাও']
        ],
        headers: ['SKU', 'পোশাক', 'ক্যাটাগরি', 'স্টক', 'অর্ডার সীমা', 'শেষ হওয়া সাইজ'],
        noLow: 'সব পোশাকের স্টক পর্যাপ্ত পরিমাণে আছে।',
        none: 'নেই',
        welcome: 'স্বাগতম! আমি ' + SHOP.shopName + '-এর সংরক্ষিত তথ্য (' + (SHOP.employees || []).length + ' জন কর্মচারী, ' + (SHOP.inventory || []).length + ' টি পোশাক SKU, বেতনের মাস ' + (SHOP.currentPeriod || '') + ') ব্যবহার করে সম্পূর্ণ অফলাইনে কাজ করছি। যেকোনো প্রশ্ন করুন।'
      }
    };

    const chatLog = document.getElementById('chatLog');
    function addMessage(role, text) {
      const el = document.createElement('div');
      el.className = 'msg ' + role;
      el.textContent = text;
      chatLog.appendChild(el);
      chatLog.scrollTop = chatLog.scrollHeight;
    }

    function renderUI() {
      const t = UI[LANG];
      document.documentElement.lang = LANG;
      document.getElementById('shopTitle').textContent = SHOP.shopName + t.agentSuffix;
      document.getElementById('shopMeta').textContent = (SHOP.location || '') + ' · ' + t.periodPrefix + (SHOP.currentPeriod || '');
      document.getElementById('genMeta').textContent = t.genMeta;
      document.getElementById('chatPanelHead').textContent = t.chatHead;
      document.getElementById('chatInput').placeholder = t.placeholder;
      document.getElementById('askBtn').textContent = t.askBtn;
      document.getElementById('quickPanelHead').textContent = t.quickHead;
      document.getElementById('lowPanelHead').textContent = t.lowHead;

      const kpiVals = [
        activeStaff + ' / ' + (SHOP.employees || []).length,
        fmt(netPayroll),
        totalUnits.toLocaleString(),
        fmt(retailVal),
        lowStock.length
      ];
      document.getElementById('kpiBar').innerHTML = t.kpis.map((label, i) =>
        '<div class="kpi"><div class="kpi-label">' + label + '</div><div class="kpi-val">' + kpiVals[i] + '</div></div>'
      ).join('');

      const promptList = document.getElementById('promptList');
      promptList.innerHTML = '';
      t.prompts.forEach(([label, query]) => {
        const btn = document.createElement('button');
        btn.className = 'prompt-btn';
        btn.textContent = label;
        btn.addEventListener('click', () => {
          addMessage('user', query);
          addMessage('agent', answerQuery(query));
        });
        promptList.appendChild(btn);
      });

      const lowTableHtml = lowStock.length === 0
        ? '<p class="meta">' + t.noLow + '</p>'
        : '<table><thead><tr><th>' + t.headers[0] + '</th><th>' + t.headers[1] + '</th><th>' + t.headers[2] + '</th><th class="right">' + t.headers[3] + '</th><th class="right">' + t.headers[4] + '</th><th>' + t.headers[5] + '</th></tr></thead><tbody>' +
          lowStock.map(g => {
            const zeros = Object.entries(g.sizes || {}).filter(([, q]) => Number(q) <= 0).map(([k]) => k).join(', ') || t.none;
            return '<tr><td>' + g.sku + '</td><td>' + g.name + '</td><td>' + g.category + '</td><td class="right warn">' + units(g) + '</td><td class="right">' + g.reorderLevel + '</td><td class="' + (zeros !== t.none ? 'bad' : '') + '">' + zeros + '</td></tr>';
          }).join('') + '</tbody></table>';
      document.getElementById('lowStockTable').innerHTML = lowTableHtml;
    }

    function answerQuery(raw) {
      const q = raw.toLowerCase();
      const bn = LANG === 'bn';
      const isLowQ = q.includes('low') || q.includes('reorder') || q.includes('sold out') || q.includes('out of stock') || q.includes('কম স্টক') || q.includes('শেষ') || q.includes('পুনঃঅর্ডার');
      const isPlanQ = q.includes('supplier') || q.includes('plan') || q.includes('পরিকল্পনা') || q.includes('সাপ্লায়ার');

      if (isLowQ) {
        if (isPlanQ) {
          if (!lowStock.length) return bn ? 'সব পোশাকের স্টক পর্যাপ্ত আছে। নতুন অর্ডারের প্রয়োজন নেই।' : 'All SKUs are above reorder level. No urgent purchase orders needed.';
          let est = 0;
          const lines = lowStock.map(g => {
            const sup = (SHOP.suppliers || []).find(s => s.id === g.supplierId);
            const qty = Math.max(10, g.reorderLevel * 2 - units(g));
            const cost = qty * g.costPrice;
            est += cost;
            return '• ' + g.sku + ' ' + g.name + ': ' + qty + (bn ? ' পিস অর্ডার করুন — ' : ' units from ') + (sup ? sup.name : 'Supplier') + ' (' + fmt(cost) + ')';
          });
          return (bn ? 'প্রস্তাবিত পুনঃঅর্ডার পরিকল্পনা (' + lowStock.length + ' টি SKU, আনুমানিক ' + fmt(est) + '):\n\n' : 'Recommended Reorder Plan (' + lowStock.length + ' SKUs, est. ' + fmt(est) + '):\n\n') + lines.join('\n');
        }
        const flagged = (SHOP.inventory || []).filter(g => units(g) <= g.reorderLevel || Object.values(g.sizes || {}).some(v => Number(v) <= 0));
        if (!flagged.length) return bn ? 'সব পোশাক ও সাইজের স্টক পর্যাপ্ত আছে।' : 'Inventory looks healthy — no SKUs are below reorder level or missing sizes.';
        return (bn ? 'কম স্টক বা সাইজ শেষ হওয়া পোশাক (' + flagged.length + ' টি):\n\n' : 'Low-stock or missing-size garments (' + flagged.length + '):\n\n') + flagged.map(g => {
          const zeros = Object.entries(g.sizes || {}).filter(([, v]) => Number(v) <= 0).map(([k]) => k);
          return '• ' + g.sku + ' — ' + g.name + ' (' + units(g) + (bn ? ' টি, অর্ডার সীমা ' : ' units, reorder at ') + g.reorderLevel + ')' + (zeros.length ? (bn ? ' [শেষ: ' : ' [Sold out: ') + zeros.join(', ') + ']' : '');
        }).join('\n');
      }

      if (q.includes('payroll') || q.includes('salary') || q.includes('pay') || q.includes('commission') || q.includes('bonus') || q.includes('বেতন')) {
        const base = currentPayroll.reduce((s, p) => s + (Number(p.basePay) || 0), 0);
        const ot = currentPayroll.reduce((s, p) => s + (Number(p.overtimePay) || 0), 0);
        const comm = currentPayroll.reduce((s, p) => s + (Number(p.commission) || 0), 0);
        const bonus = currentPayroll.reduce((s, p) => s + (Number(p.bonus) || 0), 0);
        const ded = currentPayroll.reduce((s, p) => s + (Number(p.deductions) || 0), 0);
        const lines = currentPayroll.map(p => '• ' + p.employeeName + ' (' + p.status + '): ' + (bn ? 'নিট ' : 'Net ') + fmt(p.netPay) + ' [' + (bn ? 'মূল ' : 'Base ') + fmt(p.basePay) + ', ' + (bn ? 'কমিশন ' : 'Comm ') + fmt(p.commission) + ']');
        return (bn ? 'বেতন সারসংক্ষেপ — ' : 'Payroll Summary — ') + (SHOP.currentPeriod || '') + ':\n' +
          (bn ? 'সর্বমোট প্রদেয়: ' : 'Total Net Payout: ') + fmt(netPayroll) + '\n' +
          (bn ? 'মূল বেতন: ' : 'Base: ') + fmt(base) + ' | OT: ' + fmt(ot) + ' | ' + (bn ? 'কমিশন: ' : 'Commission: ') + fmt(comm) + ' | ' + (bn ? 'বোনাস: ' : 'Bonus: ') + fmt(bonus) + ' | ' + (bn ? 'কর্তন: -' : 'Deductions: -') + fmt(ded) + '\n\n' +
          lines.join('\n');
      }

      if ((q.includes('top') && q.includes('sale')) || q.includes('শীর্ষ বিক্রয়')) {
        const ranked = [...(SHOP.employees || [])].sort((a, b) => (b.monthlySales || 0) - (a.monthlySales || 0)).filter(e => e.monthlySales > 0);
        if (!ranked.length) return bn ? 'এখনো কোনো বিক্রয় তথ্য নেই।' : 'No sales attribution data recorded yet.';
        return (bn ? 'শীর্ষ বিক্রয়কর্মী তালিকা:\n\n' : 'Top Sales Contributors:\n\n') + ranked.map((e, i) => (i + 1) + '. ' + e.name + ' (' + e.role + ') — ' + fmt(e.monthlySales) + (bn ? ' বিক্রয় (' : ' sales (') + e.commissionRate + '%)').join('\n');
      }

      if (q.includes('staff') || q.includes('employee') || q.includes('team') || q.includes('attendance') || q.includes('কর্মচারী') || q.includes('উপস্থিতি')) {
        const att = {};
        (SHOP.employees || []).forEach(e => { att[e.attendanceToday] = (att[e.attendanceToday] || 0) + 1; });
        const summary = Object.entries(att).map(([k, v]) => k + ': ' + v).join(' · ');
        return (bn ? 'কর্মচারী ও উপস্থিতি (' + (SHOP.employees || []).length + ' জন) — আজ: ' : 'Team Overview (' + (SHOP.employees || []).length + ' staff) — Today: ') + summary + '\n\n' +
          (SHOP.employees || []).map(e => '• ' + e.name + ' · ' + e.role + ' (' + e.department + ') — ' + e.attendanceToday + ', ' + e.daysWorkedMonth + 'd / ' + e.hoursWorkedMonth + 'h').join('\n');
      }

      if (q.includes('category') || q.includes('valuation') || q.includes('value') || q.includes('ক্যাটাগরি') || q.includes('মূল্য')) {
        const map = {};
        (SHOP.inventory || []).forEach(g => {
          if (!map[g.category]) map[g.category] = { skus: 0, units: 0, cost: 0, retail: 0 };
          const u = units(g);
          map[g.category].skus++;
          map[g.category].units += u;
          map[g.category].cost += u * g.costPrice;
          map[g.category].retail += u * g.retailPrice;
        });
        const totalCost = Object.values(map).reduce((s, c) => s + c.cost, 0);
        return (bn ? 'স্টকের মোট মূল্য — ক্রয়মূল্য: ' : 'Inventory Valuation — Cost: ') + fmt(totalCost) + (bn ? ' | বিক্রয়মূল্য: ' : ' | Retail: ') + fmt(retailVal) + '\n\n' +
          Object.entries(map).map(([cat, v]) => '• ' + cat + ': ' + v.skus + ' SKUs, ' + v.units + (bn ? ' পিস, বিক্রয়মূল্য ' : ' units, Retail ') + fmt(v.retail) + ' (' + (bn ? 'ক্রয় ' : 'Cost ') + fmt(v.cost) + ')').join('\n');
      }

      const matchedItems = (SHOP.inventory || []).filter(g => (g.sku + ' ' + g.name + ' ' + g.fabric + ' ' + g.color + ' ' + g.category + ' ' + g.subType).toLowerCase().includes(q));
      const matchedStaff = (SHOP.employees || []).filter(e => (e.name + ' ' + e.role + ' ' + e.department).toLowerCase().includes(q));
      if (matchedItems.length || matchedStaff.length) {
        const parts = [];
        if (matchedItems.length) {
          parts.push((bn ? 'মিলে যাওয়া পোশাক:\n' : 'Matching Garments:\n') + matchedItems.map(g => '• ' + g.sku + ' ' + g.name + ' (' + g.fabric + ', ' + g.color + ') — ' + units(g) + ' units @ ' + fmt(g.retailPrice) + ' | Sizes: ' + Object.entries(g.sizes).map(([k, v]) => k + ':' + v).join(' ')).join('\n'));
        }
        if (matchedStaff.length) {
          parts.push((bn ? 'মিলে যাওয়া কর্মচারী:\n' : 'Matching Employees:\n') + matchedStaff.map(e => '• ' + e.name + ' (' + e.role + ', ' + e.department + ') — ' + e.attendanceToday + ', Rate ' + fmt(e.baseRate) + '/' + (e.payType === 'hourly' ? 'hr' : 'mo')).join('\n'));
        }
        return parts.join('\n\n');
      }

      return bn
        ? 'আপনার দোকানের তথ্য থেকে খুঁজতে নিচের বিষয়গুলো জিজ্ঞাসা করুন:\n• কম স্টক বা শেষ হওয়া সাইজ\n• বেতন সারসংক্ষেপ\n• কর্মচারী ও আজকের উপস্থিতি\n• ক্যাটাগরি অনুযায়ী স্টক মূল্য\n• অথবা যেকোনো পোশাকের নাম, SKU বা কর্মচারীর নাম লিখুন।'
        : 'I searched your embedded shop snapshot offline. Try asking about:\n• Low stock or sold-out sizes\n• Current payroll summary\n• Staff attendance today\n• Inventory value by category\n• Or type a garment name, fabric, SKU, or employee name.';
    }

    renderUI();
    addMessage('agent', UI[LANG].welcome);

    document.getElementById('langCheckbox').addEventListener('change', (e) => {
      LANG = e.target.checked ? 'bn' : 'en';
      renderUI();
      addMessage('agent', UI[LANG].welcome);
    });

    document.getElementById('chatForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('chatInput');
      const text = input.value.trim();
      if (!text) return;
      input.value = '';
      addMessage('user', text);
      addMessage('agent', answerQuery(text));
    });
  </script>
</body>
</html>`;
}
