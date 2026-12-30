import {
  AssistantSettings,
  AttendanceStatus,
  ChatMessage,
  GarmentItem,
  ProposedAgentAction,
  ShopState,
} from "../types";
import { Language } from "../i18n/translations";
import { formatCurrency, getGarmentTotalUnits, getZeroStockSizes, isLowStockGarment } from "./storage";

export interface AssistantResponse {
  text: string;
  source: "offline-rules" | "ollama" | "ollama-fallback";
  toolsUsed: string[];
  proposedActions: ProposedAgentAction[];
}

export interface OllamaConnectionResult {
  ok: boolean;
  models: string[];
  error?: string;
}

function buildActionProposals(
  rawQuery: string,
  state: ShopState,
  lang: Language
): { actions: ProposedAgentAction[]; summaryNote?: string } {
  const q = rawQuery.toLowerCase();
  const bn = lang === "bn" || /[\u0980-\u09FF]/.test(rawQuery);
  const actions: ProposedAgentAction[] = [];

  // 1. Detect Restock / Deduct Stock / Sale Proposal
  const wantsRestock =
    /\b(restock|add stock|increase stock)\b/i.test(q) ||
    q.includes("স্টক যোগ") ||
    q.includes("রিস্টক");
  const wantsDeduct =
    /\b(deduct|remove stock|record sale|write off|damaged)\b/i.test(q) ||
    q.includes("স্টক কমা") ||
    q.includes("বিক্রি যোগ");

  if (wantsRestock || wantsDeduct) {
    const matchedGarment = state.inventory.find(
      (g) => q.includes(g.sku.toLowerCase()) || q.includes(g.name.toLowerCase())
    );
    if (matchedGarment) {
      const qtyMatch = rawQuery.match(/(\d+)/);
      const qty = Math.max(1, qtyMatch ? Number(qtyMatch[1]) : 10);
      const delta = wantsDeduct ? -qty : qty;

      const availableSizes = Object.keys(matchedGarment.sizes);
      const matchedSize =
        availableSizes.find((s) =>
          new RegExp(`(?:size\\s*|সাইজে?\\s*|\\b)${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:\\b|\\s|$)`, "i").test(
            rawQuery
          )
        ) ||
        availableSizes.find((s) => (matchedGarment.sizes[s] ?? 0) === 0) ||
        availableSizes[0] ||
        "Free";

      const currQty = matchedGarment.sizes[matchedSize] ?? 0;
      const nextQty = Math.max(0, currQty + delta);
      const wasClamped = delta < 0 && currQty + delta < 0;

      actions.push({
        id: `act-${Date.now()}-stock`,
        type: "adjust_stock",
        title: bn
          ? `${delta >= 0 ? "স্টক যোগ" : "স্টক কর্তন"}: ${Math.abs(delta)} × ${matchedGarment.sku} (${matchedSize})`
          : `${delta >= 0 ? "Restock" : "Deduct"} ${Math.abs(delta)} × ${matchedGarment.sku} (${matchedSize})`,
        summary: bn
          ? `${matchedGarment.name} · বর্তমান: ${currQty} → নতুন: ${nextQty} পিস${wasClamped ? " (স্টক ০-এর নিচে নামবে না)" : ""}`
          : `${matchedGarment.name} · Current: ${currQty} → New: ${nextQty} units${wasClamped ? " (clamped at 0)" : ""}`,
        payload: {
          garmentId: matchedGarment.id,
          sku: matchedGarment.sku,
          garmentName: matchedGarment.name,
          size: matchedSize,
          delta,
          reason: delta >= 0 ? "Offline assistant restock proposal" : "Offline assistant deduction",
        },
      });

      const note = bn
        ? `নিশ্চিতকরণের জন্য প্রস্তাব প্রস্তুত করা হয়েছে: **${matchedGarment.name}** (${matchedGarment.sku}, সাইজ ${matchedSize}) — ${currQty} পিস থেকে ${nextQty} পিস হবে।${wasClamped ? " অনুরোধকৃত পরিমাণ উপলব্ধ স্টকের চেয়ে বেশি, তাই ০-তে সীমাবদ্ধ করা হবে।" : ""} অনুগ্রহ করে নিচে 'নিশ্চিত ও প্রয়োগ করুন' বাটনে চাপুন।`
        : `Prepared a stock adjustment proposal for **${matchedGarment.name}** (${matchedGarment.sku}, size ${matchedSize}): ${currQty} → ${nextQty} units.${wasClamped ? " Requested deduction exceeded available stock; it will be clamped at 0." : ""} Please confirm below before saving.`;
      return { actions, summaryNote: note };
    }
  }

  // 2. Detect Payroll Bonus / Deduction Proposal
  const wantsBonus =
    /\b(bonus|allowance|incentive)\b/i.test(q) || q.includes("বোনাস");
  const wantsDeduction =
    /\b(deduct|deduction|fine|penalty)\b/i.test(q) || q.includes("কর্তন");

  if (wantsBonus || wantsDeduction) {
    const matchedEmp = state.employees.find(
      (e) =>
        q.includes(e.name.toLowerCase()) ||
        q.includes(e.code.toLowerCase()) ||
        e.name
          .toLowerCase()
          .split(" ")
          .some((part) => part.length > 2 && q.includes(part))
    );

    if (matchedEmp) {
      const payrollRecord = state.payroll.find(
        (r) => r.employeeId === matchedEmp.id && r.period === state.currentPeriod
      );
      if (!payrollRecord) {
        return {
          actions: [],
          summaryNote: bn
            ? `**${matchedEmp.name}**-এর জন্য ${state.currentPeriod} সময়ের কোনো বেতন রেকর্ড পাওয়া যায়নি। তাই কোনো পরিবর্তনের প্রস্তাব করা হলো না। আগে বেতন রেকর্ড তৈরি/সিঙ্ক করুন।`
            : `No payroll record found for **${matchedEmp.name}** in ${state.currentPeriod}. No change was proposed. Create/sync the payroll record first.`,
        };
      }

      const amtMatch = rawQuery.match(/(?:\$|৳|tk|bdt|usd)?\s*(\d+(?:\.\d+)?)/i);
      const amount = Math.max(1, amtMatch ? Number(amtMatch[1]) : 50);
      const bonusDelta = wantsDeduction && !wantsBonus ? 0 : amount;
      const deductionDelta = wantsDeduction && !wantsBonus ? amount : 0;

      actions.push({
        id: `act-${Date.now()}-pay`,
        type: "apply_payroll_bonus",
        title: bn
          ? `বেতন সমন্বয়: ${matchedEmp.name}`
          : `Adjust Payroll: ${matchedEmp.name}`,
        summary: bn
          ? `${state.currentPeriod} · ${bonusDelta > 0 ? `+${formatCurrency(bonusDelta, state.currency)} বোনাস` : `+${formatCurrency(deductionDelta, state.currency)} কর্তন`} (বর্তমান নেট: ${formatCurrency(payrollRecord.netPay, state.currency)})`
          : `${state.currentPeriod} · ${bonusDelta > 0 ? `+${formatCurrency(bonusDelta, state.currency)} bonus` : `+${formatCurrency(deductionDelta, state.currency)} deduction`} (current net: ${formatCurrency(payrollRecord.netPay, state.currency)})`,
        payload: {
          employeeId: matchedEmp.id,
          employeeName: matchedEmp.name,
          period: state.currentPeriod,
          bonusDelta,
          deductionDelta,
          reason: bonusDelta > 0 ? "Proposed sales/performance bonus" : "Proposed payroll deduction",
        },
      });

      const note = bn
        ? `**${matchedEmp.name}**-এর ${state.currentPeriod} মাসের বেতনে ${formatCurrency(amount, state.currency)} ${bonusDelta > 0 ? "বোনাস যোগ" : "কর্তন"} করার প্রস্তাব তৈরি হয়েছে (বর্তমান নেট: ${formatCurrency(payrollRecord.netPay, state.currency)})। পরিবর্তন সংরক্ষণ করতে নিচে নিশ্চিত করুন।`
        : `Prepared a payroll update for **${matchedEmp.name}** (${state.currentPeriod}): ${bonusDelta > 0 ? `+${formatCurrency(bonusDelta, state.currency)} bonus` : `+${formatCurrency(deductionDelta, state.currency)} deduction`} (current net: ${formatCurrency(payrollRecord.netPay, state.currency)}). Confirm below to apply.`;
      return { actions, summaryNote: note };
    }
  }

  // 3. Detect Draft Purchase Order Proposal
  const wantsPO =
    /\b(draft|create|make|new)\s+(po|purchase order|reorder)\b/i.test(q) ||
    q.includes("ক্রয় অর্ডার তৈরি") ||
    q.includes("অর্ডার তৈরি");

  if (wantsPO) {
    const lowItems = state.inventory
      .filter((g) => isLowStockGarment(g) || getZeroStockSizes(g).length > 0)
      .filter((g) => {
        if (q.includes("outerwear") || q.includes("জ্যাকেট")) return g.category === "Outerwear";
        if (q.includes("knitwear")) return g.subType.toLowerCase().includes("knit");
        if (q.includes("men")) return g.category === "Men's";
        if (q.includes("women")) return g.category === "Women's";
        return true;
      })
      .sort((a, b) => getGarmentTotalUnits(a) - getGarmentTotalUnits(b));

    const targets: GarmentItem[] =
      lowItems.length > 0
        ? lowItems.slice(0, 3)
        : state.inventory
            .filter((g) => q.includes(g.sku.toLowerCase()) || q.includes(g.name.toLowerCase()))
            .slice(0, 2);

    if (targets.length > 0) {
      for (const g of targets) {
        const sup =
          state.suppliers.find((s) => s.id === g.supplierId) || state.suppliers[0];
        const zeroSizes = getZeroStockSizes(g);
        const targetSize = zeroSizes[0] || Object.keys(g.sizes)[0] || "Free";
        const orderQty = Math.max(10, g.reorderLevel * 2 - getGarmentTotalUnits(g));
        actions.push({
          id: `act-${Date.now()}-po-${g.id}`,
          type: "create_purchase_order",
          title: bn
            ? `খসড়া PO: ${orderQty} × ${g.sku} (${targetSize})`
            : `Draft PO: ${orderQty} × ${g.sku} (${targetSize})`,
          summary: `${sup ? sup.name : "Supplier"} · ${formatCurrency(orderQty * g.costPrice, state.currency)} · ${g.name}`,
          payload: {
            supplierId: sup?.id || "",
            supplierName: sup?.name || "Supplier",
            garmentId: g.id,
            garmentName: g.name,
            sku: g.sku,
            size: targetSize,
            quantity: orderQty,
            unitCost: g.costPrice,
            notes: "Drafted by offline business assistant",
          },
        });
      }

      const note = bn
        ? `কম স্টক থাকা ${targets.length}টি পোশাকের জন্য সাপ্লায়ার ক্রয় অর্ডার (PO) খসড়া তৈরি করা হয়েছে। অর্ডার সেভ করতে প্রতিটি কার্ডে 'নিশ্চিত ও প্রয়োগ করুন' চাপুন।`
        : `Prepared ${targets.length} draft purchase order(s) for low-stock garments. Review and confirm each order below to create it.`;
      return { actions, summaryNote: note };
    }
  }

  // 4. Detect Attendance Update Proposal
  const attMatch =
    q.includes("mark") || q.includes("set attendance") || q.includes("হাজিরা দাও");
  if (attMatch) {
    const matchedEmp = state.employees.find(
      (e) =>
        q.includes(e.name.toLowerCase()) ||
        q.includes(e.code.toLowerCase()) ||
        e.name
          .toLowerCase()
          .split(" ")
          .some((part) => part.length > 2 && q.includes(part))
    );
    let nextStatus: AttendanceStatus | null = null;
    if (q.includes("absent") || q.includes("অনুপস্থিত")) nextStatus = "Absent";
    else if (q.includes("leave") || q.includes("ছুটি")) nextStatus = "Leave";
    else if (q.includes("half") || q.includes("অর্ধ")) nextStatus = "Half Day";
    else if (q.includes("present") || q.includes("উপস্থিত")) nextStatus = "Present";

    if (matchedEmp && nextStatus) {
      actions.push({
        id: `act-${Date.now()}-att`,
        type: "update_attendance",
        title: bn
          ? `হাজিরা আপডেট: ${matchedEmp.name} → ${nextStatus}`
          : `Update Attendance: ${matchedEmp.name} → ${nextStatus}`,
        summary: bn
          ? `বর্তমান অবস্থা: ${matchedEmp.attendanceToday} → নতুন: ${nextStatus}`
          : `Current: ${matchedEmp.attendanceToday} → New: ${nextStatus}`,
        payload: {
          employeeId: matchedEmp.id,
          employeeName: matchedEmp.name,
          status: nextStatus,
        },
      });
      return {
        actions,
        summaryNote: bn
          ? `**${matchedEmp.name}**-এর আজকের হাজিরা পরিবর্তন করে **${nextStatus}** করার প্রস্তাব তৈরি হয়েছে। অনুগ্রহ করে নিচে নিশ্চিত করুন।`
          : `Prepared attendance update for **${matchedEmp.name}** (${matchedEmp.attendanceToday} → ${nextStatus}). Confirm below to apply.`,
      };
    }
  }

  return { actions };
}

export function runRuleBasedAssistant(
  rawQuery: string,
  state: ShopState,
  lang: Language
): AssistantResponse {
  const q = rawQuery.toLowerCase().trim();
  const bn = lang === "bn" || /[\u0980-\u09FF]/.test(rawQuery);
  const c = state.currency || "USD";

  // Check for modification/write proposals first (always requires confirmation!)
  const { actions, summaryNote } = buildActionProposals(rawQuery, state, lang);
  if (actions.length > 0 && summaryNote) {
    return {
      text: summaryNote,
      source: "offline-rules",
      toolsUsed: ["rule_based_action_proposal"],
      proposedActions: actions,
    };
  }

  // Help / Capabilities / About
  if (
    q === "help" ||
    q === "সাহায্য" ||
    q.includes("what can you do") ||
    q.includes("how do you work") ||
    q.includes("কীভাবে কাজ") ||
    q.includes("তুমি কি করতে পারো")
  ) {
    return {
      text: bn
        ? `${state.shopName}-এর অফলাইন বিজনেস অ্যাসিস্ট্যান্ট (নিয়ম-ভিত্তিক ও লোকাল ডাটা):\n\nআমি ইন্টারনেট বা বাইরের কোনো API ছাড়াই আপনার দোকানের আসল তথ্য থেকে নির্ভুল হিসাব দিতে পারি (স্থানীয় Ollama LLM চালু না থাকলে নিয়ম-ভিত্তিক ইঞ্জিন কাজ করে):\n• 👥 কর্মচারী ও হাজিরা (উপস্থিত, অনুপস্থিত, ছুটি, কাজের ঘণ্টা)\n• 💰 বেতন ও কমিশন (${state.currentPeriod}-এর পে-রোল, বোনাস, কর্তন)\n• 👕 পোশাক ও স্টক সার্চ (SKU, সাইজ, র‍্যাক নম্বর, ক্রয়/বিক্রয়মূল্য)\n• ⚠️ কম স্টক ও শেষ হওয়া সাইজের সতর্কতা\n• 📦 সাপ্লায়ার, ক্রয় অর্ডার (PO) ও বিক্রয় রিপোর্ট\n• ✅ স্টক আপডেট, বোনাস বা PO খসড়া প্রস্তাব (নিশ্চিতকরণ সহ)`
        : `${state.shopName} Offline Business Assistant (Rule-Based Engine):\n\nThis assistant operates completely offline on your live local database using deterministic rule-based calculations (unless an optional local Ollama LLM is enabled in Settings):\n• 👥 Staff & Attendance (present, half-day, absent, leave, hours worked)\n• 💰 Payroll & Commissions (period totals, draft payouts, bonuses, deductions)\n• 👕 Inventory & Product Search (by SKU, garment name, fabric, color, rack, or size)\n• ⚠️ Low-Stock & Sold-Out Size Alerts\n• 📦 Suppliers, Purchase Orders, Sales & Movement Reports\n• ✅ Guided Proposals for Stock Adjustments, POs & Bonuses (confirmation required before saving)`,
      source: "offline-rules",
      toolsUsed: ["help_capabilities"],
      proposedActions: [],
    };
  }

  // 1. Full Business Summary / Operational Report
  const isReportQ =
    q.includes("report") ||
    q.includes("overview") ||
    q.includes("full summary") ||
    q.includes("business summary") ||
    q.includes("রিপোর্ট") ||
    q.includes("সম্পূর্ণ হিসাব") ||
    q.includes("দোকানের অবস্থা");

  if (isReportQ) {
    const present = state.employees.filter((e) => e.attendanceToday === "Present").length;
    const away = state.employees.filter(
      (e) => e.attendanceToday === "Leave" || e.attendanceToday === "Absent"
    ).length;
    const totalUnits = state.inventory.reduce((s, g) => s + getGarmentTotalUnits(g), 0);
    const costVal = state.inventory.reduce(
      (s, g) => s + getGarmentTotalUnits(g) * g.costPrice,
      0
    );
    const retailVal = state.inventory.reduce(
      (s, g) => s + getGarmentTotalUnits(g) * g.retailPrice,
      0
    );
    const lowCount = state.inventory.filter(
      (g) => isLowStockGarment(g) || getZeroStockSizes(g).length > 0
    ).length;
    const periodPay = state.payroll.filter((p) => p.period === state.currentPeriod);
    const netPay = periodPay.reduce((s, p) => s + p.netPay, 0);
    const totalSales = state.employees.reduce((s, e) => s + (e.monthlySales || 0), 0);
    const openPOs = state.purchaseOrders.filter((po) => po.status !== "Received");
    const receivedPOs = state.purchaseOrders.filter((po) => po.status === "Received");
    const openPOVal = openPOs.reduce((s, po) => s + (po.totalCost || 0), 0);
    const receivedPOVal = receivedPOs.reduce((s, po) => s + (po.totalCost || 0), 0);
    const saleMoves = state.movements.filter((m) => m.type === "Sale");
    const returnMoves = state.movements.filter((m) => m.type === "Return");
    const soldUnitsGross = saleMoves.reduce((s, m) => s + Math.abs(m.delta || 0), 0);
    const returnedUnits = returnMoves.reduce((s, m) => s + Math.abs(m.delta || 0), 0);
    const soldUnits = Math.max(0, soldUnitsGross - returnedUnits);
    const margin = retailVal - costVal;
    const marginPct = retailVal > 0 ? ((margin / retailVal) * 100).toFixed(1) : "0";

    return {
      text: bn
        ? `📊 **${state.shopName} — সম্পূর্ণ ব্যবসায়িক রিপোর্ট (${state.currentPeriod})**\n\n` +
          `• 👥 **কর্মচারী ও হাজিরা**: মোট ${state.employees.length} জন (আজ উপস্থিত: ${present} জন, ছুটি/অনুপস্থিত: ${away} জন)\n` +
          `• 💰 **মাসিক বেতন (${state.currentPeriod})**: মোট নিট প্রদেয় ${formatCurrency(netPay, c)} (${periodPay.length}টি রেকর্ড)\n` +
          `• 📈 **মাসিক বিক্রয় (দায়বদ্ধ, ম্যানুয়াল)**: ${formatCurrency(totalSales, c)} • মুভমেন্ট অনুযায়ী নেট বিক্রিত (ইউনিট): ${soldUnits} (সেল ${saleMoves.length}টি, ফেরত ${returnMoves.length}টি)\n` +
          `• 👕 **পোশাক মজুদ**: ${state.inventory.length}টি SKU · মোট ${totalUnits} পিস\n` +
          `  - ক্রয়মূল্য: ${formatCurrency(costVal, c)} | বিক্রয়মূল্য: ${formatCurrency(retailVal, c)} | সম্ভাব্য মার্জিন: ${formatCurrency(margin, c)} (${marginPct}%)\n` +
          `• ⚠️ **কম স্টক / সাইজ শেষ**: ${lowCount}টি পোশাক সতর্কতায় আছে\n` +
          `• 📦 **সাপ্লায়ার ও ক্রয় অর্ডার**: ${state.suppliers.length} জন সাপ্লায়ার · খোলা PO: ${openPOs.length} (${formatCurrency(openPOVal, c)}) · গৃহীত PO: ${receivedPOs.length} (${formatCurrency(receivedPOVal, c)})\n` +
          `• ℹ️ **নোট**: অন্য কোনো খরচের রেকর্ড সিস্টেমে নেই; লাভ/ক্ষতি শুধু রেকর্ডকৃত মূল্য ডাটা থেকে দেখানো হয়েছে।`
        : `📊 **${state.shopName} — Store Operations Report (${state.currentPeriod})**\n\n` +
          `• 👥 **Staff & Attendance**: ${state.employees.length} total (${present} Present today, ${away} Leave/Absent)\n` +
          `• 💰 **Payroll (${state.currentPeriod})**: ${formatCurrency(netPay, c)} total net pay (${periodPay.length} records)\n` +
          `• 📈 **Attributed Monthly Sales**: ${formatCurrency(totalSales, c)} • Net sold units (movements): ${soldUnits} (${saleMoves.length} sale, ${returnMoves.length} return)\n` +
          `• 👕 **Garment Inventory**: ${state.inventory.length} SKUs · ${totalUnits} units\n` +
          `  - Cost Value: ${formatCurrency(costVal, c)} | Retail Value: ${formatCurrency(retailVal, c)} | Potential Margin: ${formatCurrency(margin, c)} (${marginPct}%)\n` +
          `• ⚠️ **Low Stock / Sold-Out Sizes**: ${lowCount} SKU(s) need attention\n` +
          `• 📦 **Suppliers & POs**: ${state.suppliers.length} suppliers · Open: ${openPOs.length} (${formatCurrency(openPOVal, c)}) · Received: ${receivedPOs.length} (${formatCurrency(receivedPOVal, c)})\n` +
          `• ℹ️ **Note**: No other expense records are stored; profit shown only where catalog cost/price data exists.`,
      source: "offline-rules",
      toolsUsed: ["employees", "payroll", "inventory", "purchase_orders", "stock_movements"],
      proposedActions: [],
    };
  }

  // 2. Low-Stock Alerts & Sold-Out Sizes
  const isLowQ =
    q.includes("low") ||
    q.includes("reorder") ||
    q.includes("sold out") ||
    q.includes("out of stock") ||
    q.includes("zero") ||
    q.includes("alert") ||
    q.includes("কম স্টক") ||
    q.includes("শেষ") ||
    q.includes("ঘাটতি") ||
    q.includes("পুনঃঅর্ডার");

  if (isLowQ) {
    const flagged = state.inventory
      .filter((g) => isLowStockGarment(g) || getZeroStockSizes(g).length > 0)
      .sort((a, b) => getGarmentTotalUnits(a) - getGarmentTotalUnits(b));

    if (flagged.length === 0) {
      return {
        text: bn
          ? "✅ দোকানের সব পোশাক এবং সাইজের স্টক নির্ধারিত সীমার উপরে আছে। কোনো মাল ঘাটতি নেই।"
          : "✅ All garment SKUs and sizes are stocked above reorder thresholds.",
        source: "offline-rules",
        toolsUsed: ["inventory_alerts"],
        proposedActions: [],
      };
    }

    const lines = flagged.map((g) => {
      const total = getGarmentTotalUnits(g);
      const zeros = getZeroStockSizes(g);
      const sup = state.suppliers.find((s) => s.id === g.supplierId);
      return bn
        ? `• **${g.sku}** (${g.name}) — মোট ${total} পিস (সীমা: ${g.reorderLevel}, র‍্যাক: ${g.rackLocation})${
            zeros.length ? ` · ⚠️ শেষ সাইজ: [${zeros.join(", ")}]` : ""
          }${sup ? ` · সাপ্লায়ার: ${sup.name}` : ""}`
        : `• **${g.sku}** (${g.name}) — ${total} units (reorder ≤ ${g.reorderLevel}, rack ${g.rackLocation})${
            zeros.length ? ` · ⚠️ Sold out: [${zeros.join(", ")}]` : ""
          }${sup ? ` · Supplier: ${sup.name}` : ""}`;
    });

    return {
      text: bn
        ? `⚠️ **কম স্টক বা সাইজ শেষ হওয়া পোশাক (${flagged.length}টি)**:\n\n${lines.join("\n")}`
        : `⚠️ **Low-Stock or Sold-Out Size Alerts (${flagged.length} SKUs)**:\n\n${lines.join("\n")}`,
      source: "offline-rules",
      toolsUsed: ["inventory_alerts", "suppliers"],
      proposedActions: [],
    };
  }

  // 3. Specific Employee Profile Search (if user names an employee alongside non-bulk query)
  const matchedStaff = state.employees.filter(
    (e) =>
      q.includes(e.name.toLowerCase()) ||
      q.includes(e.code.toLowerCase())
  );

  // 4. Payroll & Salaries
  const isPayrollQ =
    q.includes("payroll") ||
    q.includes("salary") ||
    q.includes("salaries") ||
    q.includes("wage") ||
    q.includes("payout") ||
    q.includes("draft") ||
    q.includes("commission") ||
    q.includes("overtime") ||
    q.includes("বেতন") ||
    q.includes("মজুরি") ||
    q.includes("কমিশন") ||
    q.includes("পাওনা");

  if (isPayrollQ && !(q.includes("top") && q.includes("sale"))) {
    let records = state.payroll.filter((p) => p.period === state.currentPeriod);
    if (matchedStaff.length > 0) {
      const ids = new Set(matchedStaff.map((m) => m.id));
      records = records.filter((p) => ids.has(p.employeeId));
    }
    if (q.includes("draft") || q.includes("খসড়া")) {
      const draftOnly = records.filter((r) => r.status === "Draft");
      if (draftOnly.length > 0 || q.includes("only draft")) records = draftOnly;
    }

    if (records.length === 0) {
      return {
        text: bn
          ? `${state.currentPeriod} সময়ের জন্য মিলে যাওয়া কোনো বেতন রেকর্ড পাওয়া যায়নি।`
          : `No matching payroll records found for ${state.currentPeriod}.`,
        source: "offline-rules",
        toolsUsed: ["payroll_ledger"],
        proposedActions: [],
      };
    }

    const base = records.reduce((s, p) => s + p.basePay, 0);
    const ot = records.reduce((s, p) => s + p.overtimePay, 0);
    const comm = records.reduce((s, p) => s + p.commission, 0);
    const bonus = records.reduce((s, p) => s + p.bonus, 0);
    const ded = records.reduce((s, p) => s + p.deductions, 0);
    const net = records.reduce((s, p) => s + p.netPay, 0);

    const draftCnt = records.filter((r) => r.status === "Draft").length;
    const appCnt = records.filter((r) => r.status === "Approved").length;
    const paidCnt = records.filter((r) => r.status === "Paid").length;

    const lines = records.map((p) =>
      bn
        ? `• **${p.employeeName}** [${p.status}] — নিট: **${formatCurrency(p.netPay, c)}** (মূল: ${formatCurrency(p.basePay, c)}, OT: ${formatCurrency(p.overtimePay, c)}, কমিশন: ${formatCurrency(p.commission, c)}, বোনাস: ${formatCurrency(p.bonus, c)}, কর্তন: -${formatCurrency(p.deductions, c)})`
        : `• **${p.employeeName}** [${p.status}] — Net: **${formatCurrency(p.netPay, c)}** (Base: ${formatCurrency(p.basePay, c)}, OT: ${formatCurrency(p.overtimePay, c)}, Comm: ${formatCurrency(p.commission, c)}, Bonus: ${formatCurrency(p.bonus, c)}, Ded: -${formatCurrency(p.deductions, c)})`
    );

    return {
      text: bn
        ? `💰 **বেতন সারসংক্ষেপ (${state.currentPeriod})**\n` +
          `সর্বমোট নিট প্রদেয়: **${formatCurrency(net, c)}** (${records.length} জন · খসড়া: ${draftCnt}, অনুমোদিত: ${appCnt}, পরিশোধিত: ${paidCnt})\n` +
          `মূল বেতন: ${formatCurrency(base, c)} | ওভারটাইম: ${formatCurrency(ot, c)} | কমিশন: ${formatCurrency(comm, c)} | বোনাস: ${formatCurrency(bonus, c)} | কর্তন: -${formatCurrency(ded, c)}\n\n` +
          lines.join("\n")
        : `💰 **Payroll Summary (${state.currentPeriod})**\n` +
          `Total Net Payout: **${formatCurrency(net, c)}** (${records.length} records · Draft: ${draftCnt}, Approved: ${appCnt}, Paid: ${paidCnt})\n` +
          `Base: ${formatCurrency(base, c)} | OT: ${formatCurrency(ot, c)} | Commission: ${formatCurrency(comm, c)} | Bonus: ${formatCurrency(bonus, c)} | Deductions: -${formatCurrency(ded, c)}\n\n` +
          lines.join("\n"),
      source: "offline-rules",
      toolsUsed: ["payroll_ledger"],
      proposedActions: [],
    };
  }

  // 5. Top Sales Staff / Floor Sales & Stock Movements / Best-selling products / Trend
  const isTopSalesQ =
    (q.includes("top") && (q.includes("sale") || q.includes("sell") || q.includes("staff"))) ||
    q.includes("বিক্রয়কর্মী") ||
    q.includes("সেরা বিক্রি") ||
    q.includes("বেশি বিক্রি");

  const isSalesMovementQ =
    isTopSalesQ ||
    q.includes("sales") ||
    q.includes("movement") ||
    q.includes("sold") ||
    q.includes("sell") ||
    q.includes("revenue") ||
    q.includes("trend") ||
    q.includes("best sell") ||
    q.includes("best-sell") ||
    q.includes("বিক্রি") ||
    q.includes("বিক্রয়") ||
    q.includes("লেনদেন") ||
    q.includes("ট্রেন্ড");

  if (isSalesMovementQ) {
    const ranked = [...state.employees]
      .filter((e) => (e.monthlySales || 0) > 0)
      .sort((a, b) => b.monthlySales - a.monthlySales);
    const totalAttrSales = ranked.reduce((s, e) => s + (e.monthlySales || 0), 0);
    const totalCommEarned = ranked.reduce(
      (s, e) => s + ((e.monthlySales || 0) * (e.commissionRate || 0)) / 100,
      0
    );

    const salesMovements = state.movements.filter((m) => m.type === "Sale");
    const returnMovements = state.movements.filter((m) => m.type === "Return");
    const soldUnitsGross = salesMovements.reduce((s, m) => s + Math.abs(m.delta || 0), 0);
    const returnedUnits = returnMovements.reduce((s, m) => s + Math.abs(m.delta || 0), 0);
    const soldUnitsTotal = Math.max(0, soldUnitsGross - returnedUnits);
    const recentMoves = state.movements.slice(0, 6);

    // Best-selling products by sold units (real movement data)
    const soldBySku = new Map<string, { sku: string; name: string; units: number }>();
    for (const m of salesMovements) {
      const key = m.garmentId || m.sku;
      const prev = soldBySku.get(key) || { sku: m.sku, name: m.garmentName, units: 0 };
      prev.units += Math.abs(m.delta || 0);
      soldBySku.set(key, prev);
    }
    const bestProducts = [...soldBySku.values()].sort((a, b) => b.units - a.units).slice(0, 5);

    // Simple last-7-day units trend (real)
    const dayMap = new Map<string, number>();
    for (const m of salesMovements) {
      const d = new Date(m.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      dayMap.set(key, (dayMap.get(key) || 0) + Math.abs(m.delta || 0));
    }
    const trend: string[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const label = d.toLocaleDateString(bn ? "bn-BD" : "en-GB", { day: "2-digit", month: "short" });
      trend.push(`${label}: ${dayMap.get(key) || 0}`);
    }

    const sellerLines = ranked.map(
      (e, i) =>
        `${i + 1}. **${e.name}** (${e.role}) — ${formatCurrency(e.monthlySales, c)} (${e.commissionRate}% = ${formatCurrency((e.monthlySales * e.commissionRate) / 100, c)})`
    );
    const productLines = bestProducts.map(
      (p, i) => `${i + 1}. **${p.sku}** ${p.name} — ${p.units} ${bn ? "ইউনিট বিক্রি" : "units sold"}`
    );
    const moveLines = recentMoves.map(
      (m) =>
        `• [${m.type}] ${m.sku} ${m.garmentName} (${m.size}): ${m.delta >= 0 ? "+" : ""}${m.delta} → ${bn ? "ব্যালেন্স" : "bal"} ${m.balanceAfter} (${m.note})`
    );

    return {
      text: bn
        ? `📈 **বিক্রয় ও লেনদেন সারসংক্ষেপ (${state.currentPeriod})**\n` +
          `মোট ফ্লোর বিক্রয় (আরোপিত): **${formatCurrency(totalAttrSales, c)}** (মোট কমিশন: ${formatCurrency(totalCommEarned, c)})\n` +
          `মোট বিক্রিত ইউনিট (মুভমেন্ট থেকে): **${soldUnitsTotal}** (${salesMovements.length}টি সেল রেকর্ড)\n\n` +
          `**সেরা বিক্রিত পণ্য (রেকর্ডকৃত)**:\n${productLines.join("\n") || "কোনো বিক্রয় মুভমেন্ট নেই।"}\n\n` +
          `**শেষ ৭ দিনের বিক্রয় ইউনিট (রেকর্ডকৃত)**:\n${trend.join(" | ")}\n\n` +
          `**শীর্ষ বিক্রয়কর্মী**:\n${sellerLines.join("\n") || "কোনো বিক্রয় তথ্য নেই।"}\n\n` +
          `**সাম্প্রতিক স্টক লেনদেন (${salesMovements.length}টি বিক্রয় রেকর্ডসহ মোট ${state.movements.length}টি)**:\n${moveLines.join("\n") || "এখনো কোনো লেনদেন নেই।"}`
        : `📈 **Sales & Stock Movements (${state.currentPeriod})**\n` +
          `Total Attributed Floor Sales: **${formatCurrency(totalAttrSales, c)}** (Earned Commissions: ${formatCurrency(totalCommEarned, c)})\n` +
          `Net Sold Units (from movements): **${soldUnitsTotal}** (${salesMovements.length} sale, ${returnMovements.length} return records)\n\n` +
          `**Best-Selling Products (recorded movements)**:\n${productLines.join("\n") || "No sale movements recorded yet."}\n\n` +
          `**Last 7 Days Sold Units (recorded)**:\n${trend.join(" | ")}\n\n` +
          `**Top Sales Staff**:\n${sellerLines.join("\n") || "No sales recorded."}\n\n` +
          `**Recent Stock Movements (${salesMovements.length} sale / ${returnMovements.length} return / ${state.movements.length} total)**:\n${moveLines.join("\n") || "No movements logged yet."}`,
      source: "offline-rules",
      toolsUsed: ["employee_sales", "stock_movements", "best_sellers"],
      proposedActions: [],
    };
  }

  // 6. Staff & Today's Attendance
  const isAttQ =
    q.includes("staff") ||
    q.includes("employee") ||
    q.includes("team") ||
    q.includes("attendance") ||
    q.includes("absent") ||
    q.includes("leave") ||
    q.includes("present") ||
    q.includes("half day") ||
    q.includes("who is") ||
    q.includes("কর্মচারী") ||
    q.includes("উপস্থিত") ||
    q.includes("অনুপস্থিত") ||
    q.includes("হাজিরা") ||
    q.includes("ছুটি");

  if (isAttQ || matchedStaff.length > 0) {
    const list = matchedStaff.length > 0 ? matchedStaff : state.employees;
    const present = list.filter((e) => e.attendanceToday === "Present");
    const half = list.filter((e) => e.attendanceToday === "Half Day");
    const absent = list.filter((e) => e.attendanceToday === "Absent");
    const onLeave = list.filter((e) => e.attendanceToday === "Leave");

    // If explicitly asking who is absent or on leave
    const askingAbsentOnly =
      (q.includes("absent") || q.includes("leave") || q.includes("অনুপস্থিত") || q.includes("ছুটি")) &&
      !q.includes("all") &&
      !q.includes("সকল");

    const awayCombined = [...absent, ...onLeave];
    if (askingAbsentOnly) {
      if (awayCombined.length === 0) {
        return {
          text: bn
            ? `✅ আজকে কোনো কর্মচারী অনুপস্থিত বা ছুটিতে নেই। (${present.length} জন উপস্থিত, ${half.length} জন অর্ধদিবস)`
            : `✅ No employees are Absent or on Leave today (${present.length} Present, ${half.length} Half Day).`,
          source: "offline-rules",
          toolsUsed: ["employees_attendance"],
          proposedActions: [],
        };
      }
      const awayLines = awayCombined.map((e) =>
        bn
          ? `• **${e.name}** (${e.code} · ${e.role}, ${e.department}) — অবস্থা: **${e.attendanceToday === "Absent" ? "অনুপস্থিত" : "ছুটি"}** · ফোন: ${e.phone}`
          : `• **${e.name}** (${e.code} · ${e.role}, ${e.department}) — Status: **${e.attendanceToday}** · Phone: ${e.phone}`
      );
      return {
        text: bn
          ? `👥 আজকে মোট **${awayCombined.length} জন** কর্মচারী অনুপস্থিত/ছুটিতে আছেন (অনুপস্থিত: ${absent.length}, ছুটি: ${onLeave.length}):\n\n${awayLines.join("\n")}`
          : `👥 **${awayCombined.length} employee(s)** are Absent or on Leave today (Absent: ${absent.length}, Leave: ${onLeave.length}):\n\n${awayLines.join("\n")}`,
        source: "offline-rules",
        toolsUsed: ["employees_attendance"],
        proposedActions: [],
      };
    }

    const lines = list.map((e) => {
      const payLabel =
        e.payType === "hourly"
          ? `${formatCurrency(e.baseRate, c)}/${bn ? "ঘণ্টা" : "hr"}`
          : `${formatCurrency(e.baseRate, c)}/${bn ? "মাস" : "mo"}`;
      return bn
        ? `• **${e.name}** (${e.code} · ${e.role}) — আজ: **${e.attendanceToday}** · কাজ: ${e.daysWorkedMonth} দিন (${e.hoursWorkedMonth} ঘঃ) · বেতন হার: ${payLabel}`
        : `• **${e.name}** (${e.code} · ${e.role}, ${e.department}) — Today: **${e.attendanceToday}** · MTD: ${e.daysWorkedMonth}d / ${e.hoursWorkedMonth}h · Rate: ${payLabel}`;
    });

    return {
      text: bn
        ? `👥 **কর্মচারী ও হাজিরা (${list.length} জন)**\nউপস্থিত: ${present.length} · অর্ধদিবস: ${half.length} · ছুটি: ${onLeave.length} · অনুপস্থিত: ${absent.length}\n\n${lines.join("\n")}`
        : `👥 **Staff & Attendance (${list.length})**\nPresent: ${present.length} · Half Day: ${half.length} · Leave: ${onLeave.length} · Absent: ${absent.length}\n\n${lines.join("\n")}`,
      source: "offline-rules",
      toolsUsed: ["employees_attendance"],
      proposedActions: [],
    };
  }

  // 6b. Customers / sales / orders (real local records when present)
  const isCustomerQ =
    q.includes("customer") ||
    q.includes("clients") ||
    q.includes("গ্রাহক") ||
    q.includes("কাস্টমার");
  const isOrderQ =
    q.includes("order") ||
    q.includes("অর্ডার");
  const isEcomOrderQ =
    q.includes("e-commerce") ||
    q.includes("ecommerce") ||
    q.includes("online order") ||
    q.includes("অনলাইন অর্ডার") ||
    q.includes("website order");
  const isSupplierOrPoQEarly = q.includes("supplier") || q.includes("vendor") || q.includes("purchase order") || /\bpo\b/.test(q) || q.includes("সাপ্লায়ার") || q.includes("ক্রয় আদেশ") || q.includes("ক্রয় অর্ডার");
  if (isCustomerQ || isEcomOrderQ || (isOrderQ && !isSupplierOrPoQEarly)) {
    const customers = state.customers || [];
    const sales = state.sales || [];
    const orders = state.orders || [];
    const completed = sales.filter((sr) => sr.status === "Completed");
    const salesTotal = completed.reduce((sum, r) => sum + (r.total || 0), 0);
    const pendingOrders = orders.filter((o) => o.status === "Pending" || o.status === "Processing" || o.status === "Ready");
    const lines = [
      bn ? `গ্রাহক (লোকাল): ${customers.length}` : `Customers (local): ${customers.length}`,
      bn ? `বিক্রয় ইনভয়েস: ${sales.length} (সম্পন্ন ${completed.length}, মোট ${formatCurrency(salesTotal, c)})` : `Sales invoices: ${sales.length} (completed ${completed.length}, total ${formatCurrency(salesTotal, c)})`,
      bn ? `অর্ডার: ${orders.length} (অপেক্ষমান/সক্রিয় ${pendingOrders.length})` : `Orders: ${orders.length} (pending/active ${pendingOrders.length})`,
    ];
    const recentSales = sales.slice(0,5).map(sr => `• ${sr.invoiceNumber} — ${sr.customerName} — ${formatCurrency(sr.total, c)} — ${sr.status}`).join("\n");
    return {
      text: (bn
        ? `📒 **গ্রাহক/বিক্রয়/অর্ডার (লোকাল রেকর্ড; কোনো অনলাইন পেমেন্ট গেটওয়ে/একাউন্ট সিঙ্ক নেই)**\n${lines.join("\n")}\n\nসাম্প্রতিক বিক্রয়:\n${recentSales || "• নেই"}`
        : `📒 **Customers/Sales/Orders (local records only; no online payment gateway/account sync)**\n${lines.join("\n")}\n\nRecent sales:\n${recentSales || "• None"}`),
      source: "offline-rules",
      toolsUsed: ["customers", "sales", "orders"],
      proposedActions: [],
    };
  }
  // 7. Suppliers & Purchase Orders
  const isSupplierOrPoQ =
    q.includes("supplier") ||
    q.includes("vendor") ||
    q.includes("purchase order") ||
    /\bpo\b/.test(q) ||
    q.includes("order") ||
    q.includes("সাপ্লায়ার") ||
    q.includes("মহাজন") ||
    q.includes("ক্রয় অর্ডার") ||
    q.includes("অর্ডার");

  if (isSupplierOrPoQ) {
    const supLines = state.suppliers.map(
      (s) =>
        `• **${s.name}** (${s.city}) — ${bn ? "যোগাযোগ" : "Contact"}: ${s.contact} (${s.phone}) · ${bn ? "ডেলিভারি" : "Lead"}: ${s.leadTimeDays}d · [${s.categories.join(", ")}]`
    );
    const poLines = state.purchaseOrders.map(
      (po) =>
        `• **${po.poNumber}** [${po.status}] — ${po.supplierName}: ${po.quantity} × ${po.sku} ${po.garmentName} (${po.size}) = ${formatCurrency(po.totalCost, c)}`
    );
    const openCost = state.purchaseOrders
      .filter((po) => po.status !== "Received")
      .reduce((s, po) => s + po.totalCost, 0);

    return {
      text: bn
        ? `📦 **সাপ্লায়ার (${state.suppliers.length} জন) ও ক্রয় অর্ডার (${state.purchaseOrders.length}টি)**\nচলমান অর্ডারের মোট মূল্য: ${formatCurrency(openCost, c)}\n\n` +
          `**সাপ্লায়ার তালিকা**:\n${supLines.join("\n")}\n\n` +
          `**ক্রয় অর্ডার**:\n${poLines.join("\n") || "কোনো ক্রয় অর্ডার নেই।"}`
        : `📦 **Suppliers (${state.suppliers.length}) & Purchase Orders (${state.purchaseOrders.length})**\nOpen PO Value: ${formatCurrency(openCost, c)}\n\n` +
          `**Suppliers**:\n${supLines.join("\n")}\n\n` +
          `**Purchase Orders**:\n${poLines.join("\n") || "No purchase orders created yet."}`,
      source: "offline-rules",
      toolsUsed: ["suppliers", "purchase_orders"],
      proposedActions: [],
    };
  }

  // 7b. Profit / Margin / Purchase cost summary (real data only)
  const isProfitQ =
    q.includes("profit") ||
    q.includes("margin") ||
    q.includes("loss") ||
    q.includes("লাভ") ||
    q.includes("মার্জিন") ||
    q.includes("ক্ষতি");
  const isPurchaseCostQ =
    q.includes("purchase cost") ||
    q.includes("purchase spend") ||
    q.includes("spent on purchase") ||
    q.includes("buying cost") ||
    q.includes("ক্রয় খরচ") ||
    q.includes("ক্রয় মূল্য মোট") ||
    (q.includes("purchase") && (q.includes("cost") || q.includes("spend") || q.includes("total")));

  if (isProfitQ || isPurchaseCostQ) {
    const totalUnits = state.inventory.reduce((s, g) => s + getGarmentTotalUnits(g), 0);
    const costVal = state.inventory.reduce((s, g) => s + getGarmentTotalUnits(g) * g.costPrice, 0);
    const retailVal = state.inventory.reduce((s, g) => s + getGarmentTotalUnits(g) * g.retailPrice, 0);
    const potentialMargin = retailVal - costVal;
    const marginPct = retailVal > 0 ? ((potentialMargin / retailVal) * 100).toFixed(1) : "0";
    const openPOs = state.purchaseOrders.filter((po) => po.status !== "Received");
    const receivedPOs = state.purchaseOrders.filter((po) => po.status === "Received");
    const openPOVal = openPOs.reduce((s, po) => s + (po.totalCost || 0), 0);
    const receivedPOVal = receivedPOs.reduce((s, po) => s + (po.totalCost || 0), 0);
    const totalAttrSales = state.employees.reduce((s, e) => s + (e.monthlySales || 0), 0);
    const periodPay = state.payroll.filter((p) => p.period === state.currentPeriod).reduce((s, p) => s + p.netPay, 0);
    const saleMoves = state.movements.filter((m) => m.type === "Sale");
    let estSoldRetail = 0;
    let estSoldCost = 0;
    for (const m of saleMoves) {
      const g = state.inventory.find((x) => x.id === m.garmentId);
      if (!g) continue;
      const units = Math.abs(m.delta || 0);
      estSoldRetail += units * g.retailPrice;
      estSoldCost += units * g.costPrice;
    }
    const estSoldMargin = estSoldRetail - estSoldCost;

    return {
      text: bn
        ? `💹 **লাভ/মার্জিন ও ক্রয় খরচ (রেকর্ডকৃত ডাটা)**\n\n` +
          `**ইনভেন্টরি (ক্যাটালগ মূল্য, বাস্তব স্টক)**:\n` +
          `• বিক্রয়মূল্য: ${formatCurrency(retailVal, c)} | ক্রয়মূল্য: ${formatCurrency(costVal, c)} | সম্ভাব্য গ্রস মার্জিন: **${formatCurrency(potentialMargin, c)}** (${marginPct}%)\n` +
          `• মোট স্টক: ${totalUnits} ইউনিট (${state.inventory.length} SKU)\n\n` +
          `**বিক্রয় মুভমেন্ট (ক্যাটালগ মূল্য অনুমান, ডিসকাউন্ট রেকর্ড নেই)**:\n` +
          `• বিক্রিত ইউনিট: ${saleMoves.reduce((s, m) => s + Math.abs(m.delta || 0), 0)} | আনুমানিক বিক্রয় মূল্য: ${formatCurrency(estSoldRetail, c)} | আনুমানিক ক্রয় মূল্য: ${formatCurrency(estSoldCost, c)} | আনুমানিক গ্রস মার্জিন: ${formatCurrency(estSoldMargin, c)}\n\n` +
          `**ক্রয় অর্ডার (রেকর্ডকৃত)**:\n` +
          `• গৃহীত PO: ${receivedPOs.length}টি (${formatCurrency(receivedPOVal, c)}) | খোলা PO: ${openPOs.length}টি (${formatCurrency(openPOVal, c)})\n\n` +
          `**অন্যান্য রেকর্ডকৃত সংখ্যা**:\n` +
          `• আরোপিত ফ্লোর বিক্রয়: ${formatCurrency(totalAttrSales, c)} | বেতন দায় (${state.currentPeriod}): ${formatCurrency(periodPay, c)}\n\n` +
          `ℹ️ নোট: সিস্টেমে অন্য খরচ (ভাড়া/ইউটিলিটি ইত্যাদি) রেকর্ড নেই, তাই নেট লাভ নির্ণয় করা হয়নি।`
        : `💹 **Profit/Margin & Purchase Costs (recorded data only)**\n\n` +
          `**Inventory (catalog prices, current stock)**:\n` +
          `• Retail value: ${formatCurrency(retailVal, c)} | Cost value: ${formatCurrency(costVal, c)} | Potential gross margin: **${formatCurrency(potentialMargin, c)}** (${marginPct}%)\n` +
          `• Stock: ${totalUnits} units (${state.inventory.length} SKUs)\n\n` +
          `**Sold movements (estimated at catalog prices; discounts not recorded)**:\n` +
          `• Sold units: ${saleMoves.reduce((s, m) => s + Math.abs(m.delta || 0), 0)} | Est. revenue: ${formatCurrency(estSoldRetail, c)} | Est. cost: ${formatCurrency(estSoldCost, c)} | Est. gross margin: ${formatCurrency(estSoldMargin, c)}\n\n` +
          `**Purchase orders (recorded)**:\n` +
          `• Received POs: ${receivedPOs.length} (${formatCurrency(receivedPOVal, c)}) | Open POs: ${openPOs.length} (${formatCurrency(openPOVal, c)})\n\n` +
          `**Other recorded figures**:\n` +
          `• Attributed floor sales: ${formatCurrency(totalAttrSales, c)} | Payroll obligation (${state.currentPeriod}): ${formatCurrency(periodPay, c)}\n\n` +
          `ℹ️ Note: No other expense records (rent/utilities/etc.) are stored, so net profit is not fabricated.`,
      source: "offline-rules",
      toolsUsed: ["inventory_valuation", "purchase_orders", "stock_movements", "payroll_ledger"],
      proposedActions: [],
    };
  }

  // 8. Product Search or Inventory Valuation by Category
  const matchedGarments = state.inventory.filter((g) =>
    `${g.sku} ${g.name} ${g.fabric} ${g.color} ${g.category} ${g.subType} ${g.rackLocation}`
      .toLowerCase()
      .includes(q)
  );

  const isInventoryOverviewQ =
    q.includes("inventory") ||
    q.includes("stock") ||
    q.includes("garment") ||
    q.includes("product") ||
    q.includes("category") ||
    q.includes("valuation") ||
    q.includes("value") ||
    q.includes("স্টক") ||
    q.includes("মজুদ") ||
    q.includes("পোশাক") ||
    q.includes("মাল") ||
    q.includes("ক্যাটাগরি");

  if (matchedGarments.length > 0 && !isInventoryOverviewQ) {
    const lines = matchedGarments.slice(0, 10).map((g) => {
      const sizeStr = Object.entries(g.sizes)
        .map(([sz, qty]) => `${sz}:${qty}`)
        .join(" ");
      return `• **${g.sku}** — ${g.name} (${g.fabric}, ${g.color}, ${bn ? "র‍্যাক" : "Rack"} ${g.rackLocation})\n  ${bn ? "মোট" : "Total"}: **${getGarmentTotalUnits(g)}** · ${bn ? "ক্রয়" : "Cost"}: ${formatCurrency(g.costPrice, c)} / ${bn ? "বিক্রয়" : "Retail"}: ${formatCurrency(g.retailPrice, c)} · [${sizeStr}]`;
    });
    return {
      text: bn
        ? `👕 **পণ্য অনুসন্ধান (${matchedGarments.length}টি মিলেছে)**:\n\n${lines.join("\n")}`
        : `👕 **Product Search (${matchedGarments.length} matching SKU(s))**:\n\n${lines.join("\n")}`,
      source: "offline-rules",
      toolsUsed: ["inventory_search"],
      proposedActions: [],
    };
  }

  if (isInventoryOverviewQ || matchedGarments.length > 0) {
    const map: Record<string, { skus: number; units: number; cost: number; retail: number }> = {};
    let totalUnits = 0;
    let totalCost = 0;
    let totalRetail = 0;

    for (const g of state.inventory) {
      if (!map[g.category]) map[g.category] = { skus: 0, units: 0, cost: 0, retail: 0 };
      const u = getGarmentTotalUnits(g);
      totalUnits += u;
      totalCost += u * g.costPrice;
      totalRetail += u * g.retailPrice;
      map[g.category].skus += 1;
      map[g.category].units += u;
      map[g.category].cost += u * g.costPrice;
      map[g.category].retail += u * g.retailPrice;
    }

    const marginPct =
      totalRetail > 0 ? (((totalRetail - totalCost) / totalRetail) * 100).toFixed(1) : "0";

    const catLines = Object.entries(map).map(([cat, v]) =>
      bn
        ? `• **${cat}**: ${v.skus}টি SKU · ${v.units} পিস (বিক্রয়মূল্য ${formatCurrency(v.retail, c)}, ক্রয়মূল্য ${formatCurrency(v.cost, c)})`
        : `• **${cat}**: ${v.skus} SKUs · ${v.units} units (Retail ${formatCurrency(v.retail, c)}, Cost ${formatCurrency(v.cost, c)})`
    );

    return {
      text: bn
        ? `👕 **পোশাক মজুদ সারসংক্ষেপ (${state.inventory.length}টি SKU · ${totalUnits} পিস)**\nমোট বিক্রয়মূল্য: **${formatCurrency(totalRetail, c)}** | ক্রয়মূল্য: ${formatCurrency(totalCost, c)} (গড় মার্জিন: ${marginPct}%)\n\n${catLines.join("\n")}`
        : `👕 **Garment Inventory Summary (${state.inventory.length} SKUs · ${totalUnits} units)**\nTotal Retail Value: **${formatCurrency(totalRetail, c)}** | Cost Value: ${formatCurrency(totalCost, c)} (Est. Margin: ${marginPct}%)\n\n${catLines.join("\n")}`,
      source: "offline-rules",
      toolsUsed: ["inventory_valuation"],
      proposedActions: [],
    };
  }

  // Fallback honest store overview when query doesn't match specific keywords
  const present = state.employees.filter((e) => e.attendanceToday === "Present").length;
  const totalUnits = state.inventory.reduce((s, g) => s + getGarmentTotalUnits(g), 0);
  const lowCount = state.inventory.filter(
    (g) => isLowStockGarment(g) || getZeroStockSizes(g).length > 0
  ).length;

  return {
    text: bn
      ? `আপনার প্রশ্নটি নির্দিষ্ট ক্যাটাগরিতে মেলানো যায়নি। (অফলাইন নিয়ম-ভিত্তিক মোড চালু আছে)\n\n**${state.shopName} সংক্ষিপ্ত চিত্র**:\n• কর্মচারী: ${state.employees.length} জন (আজ উপস্থিত: ${present} জন)\n• মজুদ পোশাক: ${totalUnits} পিস (${lowCount}টি কম স্টক)\n• চলতি মাস: ${state.currentPeriod}\n\nসঠিক উত্তরের জন্য জিজ্ঞাসা করুন: *"কম স্টক দেখাও"*, *"আজকে কারা অনুপস্থিত?"*, *"বেতন হিসাব"*, *"বিক্রয় রিপোর্ট"*, *"সাপ্লায়ার তালিকা"* অথবা পণ্যের SKU/নাম লিখুন।`
      : `I could not match a specific rule for "${rawQuery}" in offline rule-based mode.\n\n**${state.shopName} Live Snapshot**:\n• Staff: ${state.employees.length} (${present} Present today)\n• Inventory: ${totalUnits} units across ${state.inventory.length} SKUs (${lowCount} low-stock alerts)\n• Period: ${state.currentPeriod}\n\nTry asking about: *"low stock"*, *"who is absent today"*, *"payroll summary"*, *"sales report"*, *"suppliers & POs"*, or enter a garment name, SKU, or employee name.`,
    source: "offline-rules",
    toolsUsed: ["store_snapshot"],
    proposedActions: [],
  };
}

export async function testOllamaConnection(ollamaUrl: string): Promise<OllamaConnectionResult> {
  const cleanUrl = ollamaUrl.trim().replace(/\/+$/, "");
  if (!cleanUrl) {
    return { ok: false, models: [], error: "Ollama URL is empty." };
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(`${cleanUrl}/api/tags`, {
      method: "GET",
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, models: [], error: `HTTP ${res.status} from ${cleanUrl}` };
    }
    const data = (await res.json()) as { models?: Array<{ name?: string }> };
    const models = Array.isArray(data.models)
      ? data.models.map((m) => String(m.name || "")).filter(Boolean)
      : [];
    return { ok: true, models };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === "AbortError"
        ? "Connection timed out after 4.5s."
        : "Unable to reach Ollama locally (ensure Ollama is running and OLLAMA_ORIGINS allows this origin).";
    return { ok: false, models: [], error: msg };
  } finally {
    window.clearTimeout(timer);
  }
}

function buildCompactShopContext(state: ShopState): string {
  const empLines = state.employees.map(
    (e) =>
      `${e.code} | ${e.name} | ${e.role} (${e.department}) | Status:${e.status} | Today:${e.attendanceToday} | Days:${e.daysWorkedMonth} Hrs:${e.hoursWorkedMonth} | Sales:${e.monthlySales} | Rate:${e.baseRate}/${e.payType} (${e.commissionRate}% comm)`
  );
  const invLines = state.inventory.map(
    (g) =>
      `${g.sku} | ${g.name} | Cat:${g.category} | Cost:${g.costPrice} Retail:${g.retailPrice} Reorder<=${g.reorderLevel} | Total:${getGarmentTotalUnits(g)} | Sizes:${JSON.stringify(g.sizes)}`
  );
  const payLines = state.payroll
    .filter((p) => p.period === state.currentPeriod)
    .map(
      (p) =>
        `${p.employeeName} | Base:${p.basePay} OT:${p.overtimePay} Comm:${p.commission} Bonus:${p.bonus} Ded:${p.deductions} Net:${p.netPay} | ${p.status}`
    );
  const supLines = state.suppliers.map(
    (s) => `${s.id} | ${s.name} | Contact:${s.contact} (${s.phone}) | Lead:${s.leadTimeDays}d`
  );
  const poLines = state.purchaseOrders.map(
    (po) =>
      `${po.poNumber} | ${po.supplierName} | ${po.sku} (${po.size}) x${po.quantity} = ${po.totalCost} | ${po.status}`
  );

  return [
    `SHOP: ${state.shopName} | CURRENCY: ${state.currency} | ACTIVE PERIOD: ${state.currentPeriod}`,
    `EMPLOYEES (${empLines.length}):\n${empLines.join("\n")}`,
    `PAYROLL (${state.currentPeriod}):\n${payLines.join("\n")}`,
    `INVENTORY (${invLines.length} SKUs):\n${invLines.join("\n")}`,
    `SUPPLIERS (${supLines.length}):\n${supLines.join("\n")}`,
    `PURCHASE ORDERS (${poLines.length}):\n${poLines.join("\n")}`,
  ].join("\n\n");
}

export async function askBusinessAssistant(
  rawQuery: string,
  state: ShopState,
  history: ChatMessage[],
  lang: Language,
  settings: AssistantSettings
): Promise<AssistantResponse> {
  // Always compute rule-based response & confirmation proposals first
  const ruleResult = runRuleBasedAssistant(rawQuery, state, lang);

  if (!settings.ollamaEnabled) {
    return ruleResult;
  }

  const cleanUrl = (settings.ollamaUrl || "http://localhost:11434").trim().replace(/\/+$/, "");
  const model = (settings.ollamaModel || "llama3.2").trim();
  const isBn = lang === "bn" || /[\u0980-\u09FF]/.test(rawQuery);

  const systemPrompt = [
    `You are the local offline business assistant for ${state.shopName}, a garment shop.`,
    isBn
      ? "Respond clearly in natural Bengali (বাংলা). Keep garment SKUs and size labels exact."
      : "Respond clearly and concisely in English.",
    "STRICT RULE: Only state facts, SKUs, employee names, and numbers present in the provided shop records. Never fabricate data or claim to have modified records (user confirmation is always required in the UI).",
    "\nLIVE SHOP RECORDS:\n" + buildCompactShopContext(state),
  ].join("\n");

  const recentMsgs = history.slice(-4).map((m) => ({
    role: m.role,
    content: m.text,
  }));

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 14000);

  try {
    const res = await fetch(`${cleanUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        stream: false,
        messages: [
          { role: "system", content: systemPrompt },
          ...recentMsgs,
          { role: "user", content: rawQuery.trim() },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = (await res.json()) as {
      message?: { content?: string };
      response?: string;
    };
    const content = data?.message?.content?.trim() || data?.response?.trim();
    if (!content) {
      throw new Error("Empty response from Ollama");
    }

    return {
      text: content,
      source: "ollama",
      toolsUsed: [`ollama:${model}`, ...ruleResult.toolsUsed],
      proposedActions: ruleResult.proposedActions,
    };
  } catch {
    // Automatic fallback to deterministic offline rule-based intelligence
    const fallbackNotice = isBn
      ? "_(লোকাল Ollama পাওয়া যায়নি — অফলাইন নিয়ম-ভিত্তিক উত্তর দেখানো হচ্ছে)_\n\n"
      : "_(Local Ollama unreachable — answered via offline rule-based engine)_\n\n";
    return {
      text: fallbackNotice + ruleResult.text,
      source: "ollama-fallback",
      toolsUsed: ["offline_fallback", ...ruleResult.toolsUsed],
      proposedActions: ruleResult.proposedActions,
    };
  } finally {
    window.clearTimeout(timer);
  }
}


