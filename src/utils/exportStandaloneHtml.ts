import { AssistantSettings, ShopState } from "../types";
import { Language } from "../i18n/translations";

/**
 * Builds a 100% self-contained standalone HTML/CSS/Vanilla JavaScript business assistant.
 * - Zero internet, zero CDNs, zero API keys, zero external AI dependencies.
 * - Embeds live shop data (employees, attendance, payroll, inventory, suppliers, POs, movements).
 * - Persists chat history, settings, and confirmed record edits in localStorage.
 * - Includes deterministic rule-based calculations + optional local Ollama LLM with automatic fallback.
 */
export function buildStandaloneAssistantHtml(
  state: ShopState,
  defaultLang: Language,
  settings: AssistantSettings
): string {
  const safeJson = JSON.stringify(state).replace(/</g, "\\u003c");
  const safeSettings = JSON.stringify(settings).replace(/</g, "\\u003c");
  const safeShopTitle = state.shopName.replace(/[<>&"']/g, "");

  return `<!DOCTYPE html>
<html lang="${defaultLang}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeShopTitle} — Offline Business Assistant</title>
  <style>
    :root {
      --bg: #f4f6f9;
      --surface: #ffffff;
      --surface-soft: #f8fafc;
      --border: #e2e8f0;
      --text: #0f172a;
      --muted: #64748b;
      --primary: #1e3a5f;
      --primary-hover: #162c49;
      --emerald: #047857;
      --emerald-bg: #ecfdf5;
      --amber: #b45309;
      --amber-bg: #fffbeb;
      --red: #b91c1c;
      --red-bg: #fef2f2;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans Bengali", "SolaimanLipi", "Vrinda", sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .app-shell {
      max-width: 1180px;
      margin: 0 auto;
      padding: 16px;
      display: grid;
      grid-template-columns: 1fr 320px;
      gap: 16px;
      min-height: 100vh;
    }
    @media (max-width: 920px) {
      .app-shell {
        grid-template-columns: 1fr;
      }
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .chat-card {
      height: calc(100vh - 32px);
      min-height: 560px;
    }
    @media (max-width: 920px) {
      .chat-card {
        height: 78vh;
      }
    }
    .header {
      padding: 14px 18px;
      background: var(--surface-soft);
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .title-row {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .title-row h1 {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
    }
    .badge {
      font-size: 11px;
      font-weight: 600;
      padding: 2px 8px;
      border-radius: 6px;
      background: var(--emerald-bg);
      color: var(--emerald);
      border: 1px solid #a7f3d0;
    }
    .badge-amber {
      background: var(--amber-bg);
      color: var(--amber);
      border: 1px solid #fde68a;
    }
    .subtitle {
      font-size: 12px;
      color: var(--muted);
      margin-top: 2px;
    }
    .toolbar {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    button {
      font-family: inherit;
      cursor: pointer;
    }
    .btn {
      padding: 6px 12px;
      font-size: 12px;
      font-weight: 600;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
    }
    .btn:hover { background: #f1f5f9; }
    .btn-primary {
      background: var(--primary);
      color: #fff;
      border-color: var(--primary);
    }
    .btn-primary:hover { background: var(--primary-hover); }
    .btn-danger {
      color: var(--red);
      border-color: #fecaca;
      background: var(--red-bg);
    }
    .disclosure {
      padding: 8px 18px;
      font-size: 11.5px;
      background: #f8fafc;
      border-bottom: 1px solid var(--border);
      color: #475569;
    }
    .tiles {
      padding: 10px 14px;
      background: #f1f5f9;
      border-bottom: 1px solid var(--border);
      display: grid;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 8px;
    }
    @media (max-width: 760px) {
      .tiles {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    .tile-btn {
      text-align: left;
      padding: 8px 10px;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      background: #fff;
      font-size: 11.5px;
      font-weight: 700;
      color: var(--text);
    }
    .tile-btn:hover { background: #e2e8f0; }
    .tile-sub {
      display: block;
      font-size: 10px;
      font-weight: 400;
      color: var(--muted);
      margin-top: 2px;
    }
    .messages {
      flex: 1;
      overflow-y: auto;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .msg-wrap {
      display: flex;
      flex-direction: column;
      max-width: 88%;
    }
    .msg-wrap.user { align-self: flex-end; align-items: flex-end; }
    .msg-wrap.assistant { align-self: flex-start; align-items: flex-start; }
    .bubble {
      padding: 10px 14px;
      border-radius: 12px;
      font-size: 13.5px;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .msg-wrap.user .bubble {
      background: var(--primary);
      color: #fff;
    }
    .msg-wrap.assistant .bubble {
      background: var(--surface-soft);
      border: 1px solid var(--border);
      color: var(--text);
    }
    .msg-meta {
      margin-top: 4px;
      font-size: 11px;
      color: var(--muted);
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .action-card {
      margin-top: 8px;
      width: 100%;
      background: #fff;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 10px 12px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .action-title { font-size: 13px; font-weight: 700; }
    .action-sub { font-size: 11.5px; color: var(--muted); }
    .input-bar {
      padding: 12px 14px;
      border-top: 1px solid var(--border);
      background: var(--surface-soft);
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .input-bar input {
      flex: 1;
      padding: 10px 12px;
      font-size: 13.5px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      outline: none;
    }
    .input-bar input:focus { border-color: var(--primary); }
    .side-col {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .side-body { padding: 14px; font-size: 12.5px; }
    .side-body h3 { margin: 0 0 8px 0; font-size: 13.5px; }
    .field { margin-bottom: 10px; }
    .field label {
      display: block;
      font-size: 11.5px;
      font-weight: 600;
      color: #475569;
      margin-bottom: 4px;
    }
    .field input[type="text"] {
      width: 100%;
      padding: 7px 10px;
      font-size: 12px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
    }
    .prompt-btn {
      width: 100%;
      text-align: left;
      padding: 8px 10px;
      margin-bottom: 6px;
      border: 1px solid var(--border);
      background: var(--surface-soft);
      border-radius: 8px;
      font-size: 12px;
      color: var(--text);
    }
    .prompt-btn:hover { background: #e2e8f0; }
    .kpi-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .kpi-box {
      padding: 8px 10px;
      background: var(--surface-soft);
      border: 1px solid var(--border);
      border-radius: 8px;
    }
    .kpi-val { font-size: 15px; font-weight: 700; font-family: monospace; }
    .kpi-lbl { font-size: 11px; color: var(--muted); }
    .disabled-box {
      margin: auto;
      max-width: 420px;
      text-align: center;
      padding: 24px;
    }
  </style>
</head>
<body>
  <div class="app-shell">
    <section class="card chat-card">
      <div class="header">
        <div>
          <div class="title-row">
            <h1 id="shopHeading"></h1>
            <span class="badge" id="modeBadge"></span>
          </div>
          <div class="subtitle" id="subHeading"></div>
        </div>
        <div class="toolbar">
          <button type="button" class="btn" id="langBtn">বাংলা</button>
          <button type="button" class="btn" id="clearBtn"></button>
          <button type="button" class="btn btn-danger" id="resetBtn"></button>
        </div>
      </div>

      <div class="disclosure" id="disclosureText"></div>

      <div class="tiles" id="tilesBar"></div>

      <div class="messages" id="messagesBox"></div>

      <form class="input-bar" id="chatForm">
        <input type="text" id="chatInput" autocomplete="off" />
        <button type="submit" class="btn btn-primary" id="sendBtn"></button>
      </form>
    </section>

    <aside class="side-col">
      <section class="card">
        <div class="side-body">
          <h3 id="kpiTitle"></h3>
          <div class="kpi-grid" id="kpiGrid"></div>
        </div>
      </section>

      <section class="card">
        <div class="side-body">
          <h3 id="settingsTitle"></h3>
          <div class="field">
            <label>
              <input type="checkbox" id="optEnabled" />
              <span id="lblEnabled"></span>
            </label>
          </div>
          <div class="field">
            <label>
              <input type="checkbox" id="optOllama" />
              <span id="lblOllama"></span>
            </label>
          </div>
          <div class="field">
            <label id="lblOllamaUrl"></label>
            <input type="text" id="ollamaUrl" />
          </div>
          <div class="field">
            <label id="lblOllamaModel"></label>
            <input type="text" id="ollamaModel" />
          </div>
          <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
            <button type="button" class="btn" id="testOllamaBtn"></button>
            <span id="ollamaStatus" style="font-size:11px; color:#475569;"></span>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="side-body">
          <h3 id="quickTitle"></h3>
          <div id="quickPrompts"></div>
        </div>
      </section>
    </aside>
  </div>

  <script>
    (function () {
      var INITIAL_SHOP = ${safeJson};
      var INITIAL_SETTINGS = ${safeSettings};
      var INITIAL_LANG = "${defaultLang}";

      var STORE_KEY = "amishghor_standalone_shop_v1";
      var CHAT_KEY = "amishghor_standalone_chat_v1";
      var SETTINGS_KEY = "amishghor_standalone_settings_v1";
      var LANG_KEY = "amishghor_standalone_lang_v1";

      function safeLoad(key, fallback) {
        try {
          var raw = localStorage.getItem(key);
          if (!raw) return fallback;
          return JSON.parse(raw);
        } catch (e) {
          return fallback;
        }
      }

      function safeSave(key, val) {
        try {
          localStorage.setItem(key, JSON.stringify(val));
        } catch (e) {}
      }

      var shop = safeLoad(STORE_KEY, INITIAL_SHOP);
      var chat = safeLoad(CHAT_KEY, []);
      var settings = safeLoad(SETTINGS_KEY, INITIAL_SETTINGS);
      var lang = (function () {
        try {
          var saved = localStorage.getItem(LANG_KEY);
          return saved === "bn" || saved === "en" ? saved : INITIAL_LANG;
        } catch (e) {
          return INITIAL_LANG;
        }
      })();

      function fmtMoney(n) {
        var c = shop.currency || "USD";
        var num = Number(n || 0);
        if (c === "BDT") {
          return "৳" + num.toLocaleString("en-US", { maximumFractionDigits: 2 });
        }
        try {
          return new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: c,
            maximumFractionDigits: 2,
          }).format(num);
        } catch (e) {
          return c + " " + num.toFixed(2);
        }
      }

      function totalUnits(g) {
        var vals = Object.values(g.sizes || {});
        var sum = 0;
        for (var i = 0; i < vals.length; i++) sum += Number(vals[i] || 0);
        return sum;
      }

      function zeroSizes(g) {
        var out = [];
        var entries = Object.entries(g.sizes || {});
        for (var i = 0; i < entries.length; i++) {
          if (Number(entries[i][1] || 0) <= 0) out.push(entries[i][0]);
        }
        return out;
      }

      function isLow(g) {
        return totalUnits(g) <= Number(g.reorderLevel || 0);
      }

      function buildActionProposals(rawQuery, isBn) {
        var q = rawQuery.toLowerCase();
        var actions = [];

        var wantsRestock = /\\b(restock|add stock|increase stock)\\b/i.test(q) || q.indexOf("স্টক যোগ") >= 0 || q.indexOf("রিস্টক") >= 0;
        var wantsDeduct = /\\b(deduct|remove stock|record sale|write off|damaged)\\b/i.test(q) || q.indexOf("স্টক কমা") >= 0;

        if (wantsRestock || wantsDeduct) {
          var gMatch = null;
          for (var i = 0; i < shop.inventory.length; i++) {
            var item = shop.inventory[i];
            if (q.indexOf(item.sku.toLowerCase()) >= 0 || q.indexOf(item.name.toLowerCase()) >= 0) {
              gMatch = item;
              break;
            }
          }
          if (gMatch) {
            var qtyM = rawQuery.match(/(\\d+)/);
            var qty = Math.max(1, qtyM ? Number(qtyM[1]) : 10);
            var delta = wantsDeduct ? -qty : qty;
            var sizes = Object.keys(gMatch.sizes || {});
            var picked = null;
            for (var sIdx = 0; sIdx < sizes.length; sIdx++) {
              if (q.indexOf("size " + sizes[sIdx].toLowerCase()) >= 0 || q.indexOf(" " + sizes[sIdx].toLowerCase() + " ") >= 0) {
                picked = sizes[sIdx];
                break;
              }
            }
            if (!picked) {
              var zs = zeroSizes(gMatch);
              picked = zs[0] || sizes[0] || "Free";
            }
            var cur = Number(gMatch.sizes[picked] || 0);
            var nxt = Math.max(0, cur + delta);
            actions.push({
              id: "act-" + Date.now() + "-st",
              type: "adjust_stock",
              title: isBn
                ? (delta >= 0 ? "স্টক যোগ: " : "স্টক কর্তন: ") + Math.abs(delta) + " x " + gMatch.sku + " (" + picked + ")"
                : (delta >= 0 ? "Restock " : "Deduct ") + Math.abs(delta) + " x " + gMatch.sku + " (" + picked + ")",
              summary: gMatch.name + " · " + cur + " -> " + nxt,
              payload: { garmentId: gMatch.id, size: picked, delta: delta },
            });
            return {
              actions: actions,
              note: isBn
                ? gMatch.name + " (" + picked + ") সাইজের স্টক " + cur + " থেকে " + nxt + " করার প্রস্তাব প্রস্তুত। নিচে নিশ্চিত করুন।"
                : "Prepared stock update for " + gMatch.name + " (" + picked + "): " + cur + " -> " + nxt + ". Confirm below before saving.",
            };
          }
        }

        var wantsBonus = /\\b(bonus|allowance|incentive)\\b/i.test(q) || q.indexOf("বোনাস") >= 0;
        var wantsDed = /\\b(deduct|deduction|fine)\\b/i.test(q) || q.indexOf("কর্তন") >= 0;
        if (wantsBonus || wantsDed) {
          var emp = null;
          for (var eIdx = 0; eIdx < shop.employees.length; eIdx++) {
            var candidate = shop.employees[eIdx];
            if (q.indexOf(candidate.name.toLowerCase()) >= 0 || q.indexOf(candidate.code.toLowerCase()) >= 0) {
              emp = candidate;
              break;
            }
          }
          if (emp) {
            var amtM = rawQuery.match(/(\\d+(?:\\.\\d+)?)/);
            var amt = Math.max(1, amtM ? Number(amtM[1]) : 50);
            var bonusDelta = wantsDed && !wantsBonus ? 0 : amt;
            var dedDelta = wantsDed && !wantsBonus ? amt : 0;
            actions.push({
              id: "act-" + Date.now() + "-pay",
              type: "apply_payroll_bonus",
              title: (isBn ? "বেতন সমন্বয়: " : "Adjust Payroll: ") + emp.name,
              summary: (shop.currentPeriod || "") + " · " + (bonusDelta > 0 ? "+" + fmtMoney(bonusDelta) + " bonus" : "-" + fmtMoney(dedDelta) + " deduction"),
              payload: { employeeId: emp.id, bonusDelta: bonusDelta, deductionDelta: dedDelta },
            });
            return {
              actions: actions,
              note: isBn
                ? emp.name + "-এর বেতনে " + fmtMoney(amt) + " সমন্বয়ের প্রস্তাব তৈরি। নিচে নিশ্চিত করুন।"
                : "Prepared payroll adjustment for " + emp.name + " (" + fmtMoney(amt) + "). Confirm below to apply.",
            };
          }
        }

        return { actions: [], note: null };
      }

      function runRules(rawQuery) {
        var q = String(rawQuery || "").toLowerCase().trim();
        var isBn = lang === "bn" || /[\\u0980-\\u09FF]/.test(rawQuery);

        var prop = buildActionProposals(rawQuery, isBn);
        if (prop.actions.length > 0 && prop.note) {
          return { text: prop.note, source: "offline-rules", proposedActions: prop.actions };
        }

        if (q.indexOf("report") >= 0 || q.indexOf("summary") >= 0 || q.indexOf("রিপোর্ট") >= 0 || q.indexOf("হিসাব") >= 0) {
          var pres = shop.employees.filter(function (e) { return e.attendanceToday === "Present"; }).length;
          var away = shop.employees.filter(function (e) { return e.attendanceToday === "Absent" || e.attendanceToday === "Leave"; }).length;
          var units = 0, costV = 0, retV = 0, lowC = 0;
          for (var i = 0; i < shop.inventory.length; i++) {
            var g = shop.inventory[i];
            var u = totalUnits(g);
            units += u;
            costV += u * Number(g.costPrice || 0);
            retV += u * Number(g.retailPrice || 0);
            if (isLow(g) || zeroSizes(g).length > 0) lowC++;
          }
          var pRows = shop.payroll.filter(function (p) { return p.period === shop.currentPeriod; });
          var netPay = pRows.reduce(function (s, p) { return s + Number(p.netPay || 0); }, 0);
          var openPOs = shop.purchaseOrders.filter(function (po) { return po.status !== "Received"; }).length;

          return {
            text: isBn
              ? shop.shopName + " রিপোর্ট (" + shop.currentPeriod + ")\\n• কর্মচারী: " + shop.employees.length + " (উপস্থিত: " + pres + ", অনুপস্থিত/ছুটি: " + away + ")\\n• মোট বেতন: " + fmtMoney(netPay) + "\\n• স্টক: " + shop.inventory.length + " SKU / " + units + " পিস (বিক্রয়মূল্য " + fmtMoney(retV) + ")\\n• কম স্টক সতর্কতা: " + lowC + "টি | খোলা PO: " + openPOs + "টি"
              : shop.shopName + " Store Report (" + shop.currentPeriod + ")\\n• Staff: " + shop.employees.length + " (" + pres + " Present, " + away + " Absent/Leave)\\n• Payroll Net: " + fmtMoney(netPay) + " (" + pRows.length + " records)\\n• Stock: " + shop.inventory.length + " SKUs / " + units + " units (Retail " + fmtMoney(retV) + ", Cost " + fmtMoney(costV) + ")\\n• Low-stock alerts: " + lowC + " | Open POs: " + openPOs,
            source: "offline-rules",
            proposedActions: [],
          };
        }

        if (q.indexOf("low") >= 0 || q.indexOf("reorder") >= 0 || q.indexOf("sold out") >= 0 || q.indexOf("কম স্টক") >= 0 || q.indexOf("শেষ") >= 0) {
          var flagged = shop.inventory.filter(function (g) { return isLow(g) || zeroSizes(g).length > 0; });
          if (!flagged.length) {
            return {
              text: isBn ? "সব পোশাকের স্টক ঠিক আছে।" : "All garment SKUs are stocked above reorder levels.",
              source: "offline-rules",
              proposedActions: [],
            };
          }
          var lines = flagged.map(function (g) {
            var z = zeroSizes(g);
            return "• " + g.sku + " (" + g.name + ") — " + totalUnits(g) + " (min " + g.reorderLevel + ")" + (z.length ? " | Out: [" + z.join(", ") + "]" : "");
          });
          return {
            text: (isBn ? "কম স্টক সতর্কতা (" + flagged.length + "টি):\\n" : "Low-Stock Alerts (" + flagged.length + " SKUs):\\n") + lines.join("\\n"),
            source: "offline-rules",
            proposedActions: [],
          };
        }

        if (q.indexOf("absent") >= 0 || q.indexOf("leave") >= 0 || q.indexOf("attendance") >= 0 || q.indexOf("staff") >= 0 || q.indexOf("employee") >= 0 || q.indexOf("অনুপস্থিত") >= 0 || q.indexOf("হাজিরা") >= 0 || q.indexOf("কর্মচারী") >= 0) {
          if (q.indexOf("absent") >= 0 || q.indexOf("অনুপস্থিত") >= 0) {
            var awayList = shop.employees.filter(function (e) { return e.attendanceToday === "Absent" || e.attendanceToday === "Leave"; });
            if (!awayList.length) {
              return {
                text: isBn ? "আজ কেউ অনুপস্থিত বা ছুটিতে নেই।" : "No employees are Absent or on Leave today.",
                source: "offline-rules",
                proposedActions: [],
              };
            }
            return {
              text: (isBn ? "আজ অনুপস্থিত/ছুটিতে (" + awayList.length + " জন):\\n" : "Absent or on Leave today (" + awayList.length + "):\\n") +
                awayList.map(function (e) { return "• " + e.name + " (" + e.code + ") — " + e.attendanceToday + " · " + e.phone; }).join("\\n"),
              source: "offline-rules",
              proposedActions: [],
            };
          }
          return {
            text: (isBn ? "কর্মচারী ও হাজিরা (" + shop.employees.length + "):\\n" : "Staff & Attendance (" + shop.employees.length + "):\\n") +
              shop.employees.map(function (e) { return "• " + e.name + " (" + e.role + ") — " + e.attendanceToday + " | MTD: " + e.daysWorkedMonth + "d"; }).join("\\n"),
            source: "offline-rules",
            proposedActions: [],
          };
        }

        if (q.indexOf("payroll") >= 0 || q.indexOf("salary") >= 0 || q.indexOf("বেতন") >= 0 || q.indexOf("মজুরি") >= 0) {
          var recs = shop.payroll.filter(function (p) { return p.period === shop.currentPeriod; });
          var netSum = recs.reduce(function (s, p) { return s + Number(p.netPay || 0); }, 0);
          return {
            text: (isBn ? "বেতন সারসংক্ষেপ (" + shop.currentPeriod + ") · মোট: " + fmtMoney(netSum) + "\\n" : "Payroll (" + shop.currentPeriod + ") · Total Net: " + fmtMoney(netSum) + "\\n") +
              recs.map(function (p) { return "• " + p.employeeName + " [" + p.status + "]: " + fmtMoney(p.netPay); }).join("\\n"),
            source: "offline-rules",
            proposedActions: [],
          };
        }

        if (q.indexOf("supplier") >= 0 || q.indexOf("order") >= 0 || /\\bpo\\b/.test(q) || q.indexOf("সাপ্লায়ার") >= 0 || q.indexOf("অর্ডার") >= 0) {
          var sTxt = shop.suppliers.map(function (s) { return "• " + s.name + " (" + s.city + ") — " + s.phone; }).join("\\n");
          var poTxt = shop.purchaseOrders.map(function (po) { return "• " + po.poNumber + " [" + po.status + "] — " + po.sku + " (" + po.size + ") x" + po.quantity + " = " + fmtMoney(po.totalCost); }).join("\\n");
          return {
            text: (isBn ? "সাপ্লায়ার (" + shop.suppliers.length + "):\\n" : "Suppliers (" + shop.suppliers.length + "):\\n") + sTxt + "\\n\\n" + (isBn ? "ক্রয় অর্ডার (" + shop.purchaseOrders.length + "):\\n" : "Purchase Orders (" + shop.purchaseOrders.length + "):\\n") + (poTxt || "-"),
            source: "offline-rules",
            proposedActions: [],
          };
        }

        if (q.indexOf("sale") >= 0 || q.indexOf("top") >= 0 || q.indexOf("movement") >= 0 || q.indexOf("বিক্রি") >= 0) {
          var top = shop.employees.filter(function (e) { return e.monthlySales > 0; }).sort(function (a, b) { return b.monthlySales - a.monthlySales; });
          return {
            text: (isBn ? "শীর্ষ বিক্রয়কর্মী:\\n" : "Top Floor Sales:\\n") +
              top.map(function (e, i) { return (i + 1) + ". " + e.name + ": " + fmtMoney(e.monthlySales); }).join("\\n") +
              "\\n\\n" + (isBn ? "মোট স্টক লেনদেন: " : "Logged stock movements: ") + shop.movements.length,
            source: "offline-rules",
            proposedActions: [],
          };
        }

        var prodMatches = shop.inventory.filter(function (g) {
          var hay = (g.sku + " " + g.name + " " + g.fabric + " " + g.color + " " + g.category + " " + g.rackLocation).toLowerCase();
          return hay.indexOf(q) >= 0;
        });

        if (prodMatches.length > 0) {
          return {
            text: (isBn ? "পণ্য অনুসন্ধান (" + prodMatches.length + "):\\n" : "Product Search (" + prodMatches.length + "):\\n") +
              prodMatches.slice(0, 10).map(function (g) {
                var sz = Object.entries(g.sizes).map(function (e) { return e[0] + ":" + e[1]; }).join(" ");
                return "• " + g.sku + " — " + g.name + " (" + totalUnits(g) + " units, Retail " + fmtMoney(g.retailPrice) + ") [" + sz + "]";
              }).join("\\n"),
            source: "offline-rules",
            proposedActions: [],
          };
        }

        if (q.indexOf("stock") >= 0 || q.indexOf("inventory") >= 0 || q.indexOf("স্টক") >= 0 || q.indexOf("মজুদ") >= 0) {
          var sumU = shop.inventory.reduce(function (s, g) { return s + totalUnits(g); }, 0);
          var sumR = shop.inventory.reduce(function (s, g) { return s + totalUnits(g) * g.retailPrice; }, 0);
          return {
            text: isBn
              ? "মোট মজুদ: " + shop.inventory.length + "টি SKU · " + sumU + " পিস · বিক্রয়মূল্য " + fmtMoney(sumR)
              : "Total Inventory: " + shop.inventory.length + " SKUs · " + sumU + " units · Retail " + fmtMoney(sumR),
            source: "offline-rules",
            proposedActions: [],
          };
        }

        return {
          text: isBn
            ? "অফলাইন নিয়ম-ভিত্তিক মোডে সুনির্দিষ্ট নিয়ম মেলেনি। জিজ্ঞাসা করুন: 'কম স্টক', 'আজকে কারা অনুপস্থিত?', 'বেতন', 'রিপোর্ট', 'সাপ্লায়ার' অথবা পণ্যের SKU লিখুন।"
            : "No specific offline rule matched. Try asking about: 'low stock', 'who is absent', 'payroll', 'report', 'suppliers', or a product name/SKU.",
          source: "offline-rules",
          proposedActions: [],
        };
      }

      async function askAssistant(query) {
        var ruleRes = runRules(query);
        if (!settings.ollamaEnabled) return ruleRes;

        var url = String(settings.ollamaUrl || "http://localhost:11434").replace(/\\/+$/, "");
        var model = String(settings.ollamaModel || "llama3.2");
        var controller = new AbortController();
        var t = setTimeout(function () { controller.abort(); }, 12000);
        try {
          var ctx = "Shop: " + shop.shopName + " | Currency: " + shop.currency + " | Period: " + shop.currentPeriod + "\\nEmployees: " + shop.employees.length + " | SKUs: " + shop.inventory.length;
          var res = await fetch(url + "/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              model: model,
              stream: false,
              messages: [
                { role: "system", content: "You are an offline garment shop assistant. Only cite facts from context: " + ctx },
                { role: "user", content: query }
              ]
            })
          });
          if (!res.ok) throw new Error("HTTP " + res.status);
          var data = await res.json();
          var text = (data && data.message && data.message.content) || data.response || "";
          if (!text.trim()) throw new Error("Empty");
          return { text: text.trim(), source: "ollama", proposedActions: ruleRes.proposedActions };
        } catch (err) {
          var prefix = lang === "bn"
            ? "(লোকাল Ollama পাওয়া যায়নি — অফলাইন নিয়ম-ভিত্তিক উত্তর)\\n\\n"
            : "(Local Ollama unreachable — answered via offline rules)\\n\\n";
          return { text: prefix + ruleRes.text, source: "ollama-fallback", proposedActions: ruleRes.proposedActions };
        } finally {
          clearTimeout(t);
        }
      }

      function applyProposedAction(msgId, actId) {
        var msg = chat.find(function (m) { return m.id === msgId; });
        if (!msg || !msg.proposedActions) return;
        var act = msg.proposedActions.find(function (a) { return a.id === actId; });
        if (!act || act.applied || act.dismissed) return;

        if (act.type === "adjust_stock") {
          for (var i = 0; i < shop.inventory.length; i++) {
            if (shop.inventory[i].id === act.payload.garmentId) {
              var cur = Number(shop.inventory[i].sizes[act.payload.size] || 0);
              shop.inventory[i].sizes[act.payload.size] = Math.max(0, cur + Number(act.payload.delta || 0));
              break;
            }
          }
        } else if (act.type === "apply_payroll_bonus") {
          for (var j = 0; j < shop.payroll.length; j++) {
            var r = shop.payroll[j];
            if (r.employeeId === act.payload.employeeId && r.period === shop.currentPeriod) {
              r.bonus = Math.max(0, Number(r.bonus || 0) + Number(act.payload.bonusDelta || 0));
              r.deductions = Math.max(0, Number(r.deductions || 0) + Number(act.payload.deductionDelta || 0));
              r.netPay = Number((r.basePay + r.overtimePay + r.commission + r.bonus - r.deductions).toFixed(2));
            }
          }
        }
        act.applied = true;
        safeSave(STORE_KEY, shop);
        safeSave(CHAT_KEY, chat);
        render();
      }

      function dismissProposedAction(msgId, actId) {
        var msg = chat.find(function (m) { return m.id === msgId; });
        if (!msg || !msg.proposedActions) return;
        var act = msg.proposedActions.find(function (a) { return a.id === actId; });
        if (!act) return;
        act.dismissed = true;
        safeSave(CHAT_KEY, chat);
        render();
      }

      function render() {
        var bn = lang === "bn";
        document.documentElement.lang = lang;
        document.getElementById("shopHeading").textContent = shop.shopName + " — " + (bn ? "অফলাইন বিজনেস অ্যাসিস্ট্যান্ট" : "Offline Business Assistant");
        document.getElementById("subHeading").textContent = (shop.location || "") + " · " + (shop.currentPeriod || "");

        var badge = document.getElementById("modeBadge");
        badge.textContent = settings.ollamaEnabled
          ? (bn ? "লোকাল Ollama + অফলাইন নিয়ম" : "Local Ollama + Offline Rules")
          : (bn ? "অফলাইন নিয়ম-ভিত্তিক" : "Offline Rule-Based");
        badge.className = "badge" + (settings.ollamaEnabled ? " badge-amber" : "");

        document.getElementById("disclosureText").textContent = bn
          ? "স্বচ্ছতা: এটি সম্পূর্ণ অফলাইন নিয়ম-ভিত্তিক হিসাব ইঞ্জিন। স্থানীয় Ollama LLM ইনস্টল ও চালু না থাকলে নিয়ম-ভিত্তিক ইঞ্জিন কাজ করে।"
          : "Notice: Standalone offline intelligence is deterministic & rule-based unless a local Ollama LLM is installed and enabled below.";

        document.getElementById("langBtn").textContent = bn ? "English" : "বাংলা";
        document.getElementById("clearBtn").textContent = bn ? "চ্যাট মুছুন" : "Clear Chat";
        document.getElementById("resetBtn").textContent = bn ? "ডাটা রিসেট" : "Reset Snapshot";
        document.getElementById("chatInput").placeholder = bn ? "স্টক, হাজিরা, বেতন বা পণ্যের নাম লিখুন..." : "Ask about stock, attendance, payroll, or SKU...";
        document.getElementById("sendBtn").textContent = bn ? "পাঠান" : "Send";
        document.getElementById("kpiTitle").textContent = bn ? "লাইভ ডাটা সারসংক্ষেপ" : "Live Data Snapshot";
        document.getElementById("settingsTitle").textContent = bn ? "অ্যাসিস্ট্যান্ট ও Ollama সেটিংস" : "Assistant & Ollama Settings";
        document.getElementById("lblEnabled").textContent = bn ? "অ্যাসিস্ট্যান্ট চালু রাখুন" : "Enable Assistant";
        document.getElementById("lblOllama").textContent = bn ? "ঐচ্ছিক লোকাল Ollama ব্যবহার করুন" : "Enable Optional Local Ollama LLM";
        document.getElementById("lblOllamaUrl").textContent = bn ? "Ollama ঠিকানা (URL)" : "Ollama Endpoint URL";
        document.getElementById("lblOllamaModel").textContent = bn ? "মডেল নাম" : "Model Name";
        document.getElementById("testOllamaBtn").textContent = bn ? "সংযোগ যাচাই" : "Test Connection";
        document.getElementById("quickTitle").textContent = bn ? "দ্রুত প্রশ্নসমূহ" : "Quick Prompts";

        document.getElementById("optEnabled").checked = !!settings.enabled;
        document.getElementById("optOllama").checked = !!settings.ollamaEnabled;
        document.getElementById("ollamaUrl").value = settings.ollamaUrl || "http://localhost:11434";
        document.getElementById("ollamaModel").value = settings.ollamaModel || "llama3.2";
        document.getElementById("chatInput").disabled = !settings.enabled;
        document.getElementById("sendBtn").disabled = !settings.enabled;

        // KPIs
        var totalU = shop.inventory.reduce(function (s, g) { return s + totalUnits(g); }, 0);
        var lowC = shop.inventory.filter(function (g) { return isLow(g) || zeroSizes(g).length > 0; }).length;
        var pres = shop.employees.filter(function (e) { return e.attendanceToday === "Present"; }).length;
        var kpiHtml =
          '<div class="kpi-box"><div class="kpi-val">' + pres + '/' + shop.employees.length + '</div><div class="kpi-lbl">' + (bn ? "উপস্থিত কর্মচারী" : "Present Staff") + '</div></div>' +
          '<div class="kpi-box"><div class="kpi-val">' + totalU + '</div><div class="kpi-lbl">' + (bn ? "মোট পোশাক পিস" : "Total Units") + '</div></div>' +
          '<div class="kpi-box"><div class="kpi-val">' + lowC + '</div><div class="kpi-lbl">' + (bn ? "কম স্টক SKU" : "Low Stock SKUs") + '</div></div>' +
          '<div class="kpi-box"><div class="kpi-val">' + shop.purchaseOrders.length + '</div><div class="kpi-lbl">' + (bn ? "ক্রয় অর্ডার" : "Purchase Orders") + '</div></div>';
        document.getElementById("kpiGrid").innerHTML = kpiHtml;

        // Quick tiles
        var tiles = bn
          ? [
              ["রিপোর্ট", "সম্পূর্ণ হিসাব", "দোকানের সম্পূর্ণ রিপোর্ট দেখাও"],
              ["আজকের হাজিরা", "কে অনুপস্থিত?", "আজকে কারা অনুপস্থিত?"],
              ["কম স্টক", "শেষ সাইজ", "কোন পোশাকের কম স্টক বা সাইজ শেষ?"],
              ["মাসিক বেতন", "পে-রোল হিসাব", "বর্তমান মাসের বেতন হিসাব দেখাও"],
              ["শীর্ষ বিক্রয়", "ফ্লোর সেলস", "সেরা বিক্রয়কর্মী কারা?"],
              ["সাপ্লায়ার", "ক্রয় অর্ডার", "সাপ্লায়ার ও ক্রয় অর্ডার দেখাও"],
            ]
          : [
              ["Full Report", "Store summary", "Show full store operations report"],
              ["Who is Absent?", "Today staff", "Who is absent or on leave today?"],
              ["Low Stock", "Sold-out sizes", "Which garments have low stock or sold-out sizes?"],
              ["Payroll", "Monthly salary", "Summarize current period payroll"],
              ["Top Sales", "Best sellers", "Who are the top sales staff?"],
              ["Suppliers & POs", "Open orders", "Show suppliers and purchase orders"],
            ];

        var tilesBar = document.getElementById("tilesBar");
        tilesBar.innerHTML = "";
        tiles.forEach(function (tItem) {
          var b = document.createElement("button");
          b.type = "button";
          b.className = "tile-btn";
          b.disabled = !settings.enabled;
          b.innerHTML = tItem[0] + '<span class="tile-sub">' + tItem[1] + "</span>";
          b.onclick = function () { submitQuery(tItem[2]); };
          tilesBar.appendChild(b);
        });

        var promptsEl = document.getElementById("quickPrompts");
        promptsEl.innerHTML = "";
        tiles.forEach(function (tItem) {
          var pb = document.createElement("button");
          pb.type = "button";
          pb.className = "prompt-btn";
          pb.disabled = !settings.enabled;
          pb.textContent = tItem[2];
          pb.onclick = function () { submitQuery(tItem[2]); };
          promptsEl.appendChild(pb);
        });

        // Messages
        var box = document.getElementById("messagesBox");
        box.innerHTML = "";
        if (!settings.enabled) {
          var dis = document.createElement("div");
          dis.className = "disabled-box";
          dis.textContent = bn
            ? "অফলাইন বিজনেস অ্যাসিস্ট্যান্ট বর্তমানে বন্ধ আছে। ডান পাশের সেটিংস থেকে আবার চালু করুন।"
            : "Business assistant is currently disabled. Re-enable it in the settings panel to continue.";
          box.appendChild(dis);
          return;
        }

        if (chat.length === 0) {
          var empty = document.createElement("div");
          empty.className = "disabled-box";
          empty.style.color = "#475569";
          empty.style.fontSize = "13px";
          empty.textContent = bn
            ? "ইন্টারনেট বা কোনো API কী ছাড়াই আপনার দোকানের আসল তথ্য থেকে প্রশ্ন করুন।"
            : "Ask business questions offline directly against your shop records with zero external API calls.";
          box.appendChild(empty);
          return;
        }

        chat.forEach(function (m) {
          var wrap = document.createElement("div");
          wrap.className = "msg-wrap " + m.role;
          var bub = document.createElement("div");
          bub.className = "bubble";
          bub.textContent = m.text;
          wrap.appendChild(bub);

          if (m.proposedActions && m.proposedActions.length) {
            m.proposedActions.forEach(function (act) {
              var ac = document.createElement("div");
              ac.className = "action-card";
              var left = document.createElement("div");
              left.innerHTML = '<div class="action-title"></div><div class="action-sub"></div>';
              left.querySelector(".action-title").textContent = act.title;
              left.querySelector(".action-sub").textContent = act.summary;
              ac.appendChild(left);

              var right = document.createElement("div");
              if (act.applied) {
                var sp = document.createElement("span");
                sp.style.fontSize = "12px";
                sp.style.fontWeight = "700";
                sp.style.color = "#047857";
                sp.textContent = bn ? "প্রয়োগ সম্পন্ন" : "Applied";
                right.appendChild(sp);
              } else if (act.dismissed) {
                var sp2 = document.createElement("span");
                sp2.style.fontSize = "12px";
                sp2.style.color = "#64748b";
                sp2.textContent = bn ? "বাতিল করা হয়েছে" : "Dismissed";
                right.appendChild(sp2);
              } else {
                var okBtn = document.createElement("button");
                okBtn.type = "button";
                okBtn.className = "btn btn-primary";
                okBtn.textContent = bn ? "নিশ্চিত ও প্রয়োগ" : "Confirm & Apply";
                okBtn.onclick = function () { applyProposedAction(m.id, act.id); };

                var cancelBtn = document.createElement("button");
                cancelBtn.type = "button";
                cancelBtn.className = "btn";
                cancelBtn.style.marginLeft = "6px";
                cancelBtn.textContent = bn ? "বাতিল" : "Dismiss";
                cancelBtn.onclick = function () { dismissProposedAction(m.id, act.id); };

                right.appendChild(okBtn);
                right.appendChild(cancelBtn);
              }
              ac.appendChild(right);
              wrap.appendChild(ac);
            });
          }

          var meta = document.createElement("div");
          meta.className = "msg-meta";
          meta.textContent = m.timestamp + (m.source ? " · " + m.source : "");
          wrap.appendChild(meta);
          box.appendChild(wrap);
        });
        box.scrollTop = box.scrollHeight;
      }

      async function submitQuery(text) {
        var trimmed = String(text || "").trim();
        if (!trimmed || !settings.enabled) return;
        chat.push({
          id: "u-" + Date.now(),
          role: "user",
          text: trimmed,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        });
        safeSave(CHAT_KEY, chat.slice(-100));
        render();

        var res = await askAssistant(trimmed);
        chat.push({
          id: "a-" + Date.now(),
          role: "assistant",
          text: res.text,
          source: res.source,
          proposedActions: res.proposedActions || [],
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        });
        safeSave(CHAT_KEY, chat.slice(-100));
        render();
      }

      document.getElementById("chatForm").onsubmit = function (e) {
        e.preventDefault();
        var inp = document.getElementById("chatInput");
        var v = inp.value;
        inp.value = "";
        submitQuery(v);
      };

      document.getElementById("langBtn").onclick = function () {
        lang = lang === "bn" ? "en" : "bn";
        try { localStorage.setItem(LANG_KEY, lang); } catch (e) {}
        render();
      };

      document.getElementById("clearBtn").onclick = function () {
        var msg = lang === "bn" ? "চ্যাটের সব ইতিহাস মুছে ফেলবেন?" : "Clear saved local chat history?";
        if (window.confirm(msg)) {
          chat = [];
          safeSave(CHAT_KEY, chat);
          render();
        }
      };

      document.getElementById("resetBtn").onclick = function () {
        var msg = lang === "bn" ? "মূল স্ন্যাপশট ডাটা পুনরায় লোড করবেন?" : "Restore embedded shop snapshot data?";
        if (window.confirm(msg)) {
          shop = JSON.parse(JSON.stringify(INITIAL_SHOP));
          safeSave(STORE_KEY, shop);
          render();
        }
      };

      document.getElementById("optEnabled").onchange = function (e) {
        settings.enabled = e.target.checked;
        safeSave(SETTINGS_KEY, settings);
        render();
      };

      document.getElementById("optOllama").onchange = function (e) {
        settings.ollamaEnabled = e.target.checked;
        safeSave(SETTINGS_KEY, settings);
        render();
      };

      document.getElementById("ollamaUrl").onchange = function (e) {
        settings.ollamaUrl = e.target.value.trim() || "http://localhost:11434";
        safeSave(SETTINGS_KEY, settings);
      };

      document.getElementById("ollamaModel").onchange = function (e) {
        settings.ollamaModel = e.target.value.trim() || "llama3.2";
        safeSave(SETTINGS_KEY, settings);
      };

      document.getElementById("testOllamaBtn").onclick = async function () {
        var statusEl = document.getElementById("ollamaStatus");
        var url = (document.getElementById("ollamaUrl").value || "http://localhost:11434").replace(/\\/+$/, "");
        statusEl.textContent = lang === "bn" ? "যাচাই হচ্ছে..." : "Checking...";
        try {
          var res = await fetch(url + "/api/tags");
          if (!res.ok) throw new Error("HTTP " + res.status);
          var data = await res.json();
          var names = (data.models || []).map(function (m) { return m.name; }).filter(Boolean);
          statusEl.textContent = names.length
            ? (lang === "bn" ? "সংযুক্ত: " : "Connected: ") + names.slice(0, 3).join(", ")
            : (lang === "bn" ? "সংযুক্ত (মডেল নেই)" : "Connected (0 models)");
        } catch (err) {
          statusEl.textContent = lang === "bn" ? "অফলাইন/পাওয়া যায়নি — নিয়ম-ভিত্তিক মোড সক্রিয়" : "Unreachable — rule-based fallback active";
        }
      };

      render();
    })();
  </script>
</body>
</html>`;
}
