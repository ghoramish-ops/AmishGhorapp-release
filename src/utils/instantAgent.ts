import { ShopState } from "../types";
import { Language } from "../i18n/translations";

export function getInstantLocalAnswer(rawQuery: string, state: ShopState, lang: Language): string {
  const q = rawQuery.toLowerCase().trim();
  const bn = lang === "bn" || /[\u0980-\u09FF]/.test(rawQuery);

  const units = (g: { sizes?: Record<string, number> }) =>
    Object.values(g.sizes || {}).reduce((s, q) => s + (Number(q) || 0), 0);

  const fmt = (n: number) => {
    const val = Number(n) || 0;
    if (state.currency === "BDT") return "৳" + new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(val);
    return new Intl.NumberFormat("en-US", { style: "currency", currency: state.currency || "USD", maximumFractionDigits: 2 }).format(val);
  };

  const isLowQ = q.includes("low") || q.includes("reorder") || q.includes("sold out") || q.includes("out of stock") || q.includes("কম স্টক") || q.includes("শেষ") || q.includes("পুনঃঅর্ডার");
  const isPayrollQ = q.includes("payroll") || q.includes("salary") || q.includes("pay") || q.includes("commission") || q.includes("bonus") || q.includes("বেতন") || q.includes("মজুরি") || q.includes("পাওনা");
  const isAttQ = q.includes("staff") || q.includes("employee") || q.includes("team") || q.includes("attendance") || q.includes("absent") || q.includes("leave") || q.includes("present") || q.includes("who") || q.includes("working") || q.includes("today") || q.includes("কর্মচারী") || q.includes("উপস্থিতি") || q.includes("হাজিরা") || q.includes("ছুটি") || q.includes("হাজির") || q.includes("কে") || q.includes("কারা") || q.includes("উপস্থিত") || q.includes("অনুপস্থিত");
  const isStockQ = q.includes("stock") || q.includes("inventory") || q.includes("মাল") || q.includes("পোশাক") || q.includes("কাপড়") || q.includes("ক্যাটাগরি");
  const isTopQ = q.includes("top") || q.includes("বিক্রি") || q.includes("সেরা");
  const isPoQ = q.includes("supplier") || q.includes("purchase order") || q.includes("po") || q.includes("সাপ্লায়ার") || q.includes("অর্ডার") || q.includes("চালান");

  if (isLowQ) {
    const flagged = (state.inventory || []).filter((g) => units(g) <= g.reorderLevel || Object.values(g.sizes || {}).some((v) => Number(v) <= 0));
    if (!flagged.length) {
      return bn ? "দোকানের সব পোশাক এবং সাইজের স্টক পর্যাপ্ত পরিমাণে আছে। কোনো মাল ঘাটতি নেই।" : "Inventory looks healthy — all SKUs are above reorder thresholds with full size availability.";
    }
    const headline = bn
      ? `দোকানে মোট ${flagged.length} টি পোশাকের স্টক কম বা কোনো সাইজ শেষ হয়ে গেছে:\n\n`
      : `Found ${flagged.length} garment SKUs with low stock or sold-out sizes:\n\n`;
    const list = flagged.map((g) => {
      const zeros = Object.entries(g.sizes || {}).filter(([, v]) => Number(v) <= 0).map(([k]) => k);
      return `• ${g.sku} (${g.name}): মোট ${units(g)} পিস আছে (পুনঃঅর্ডার সীমা ${g.reorderLevel})${zeros.length ? (bn ? ` [শেষ সাইজ: ${zeros.join(", ")}]` : ` [Out: ${zeros.join(", ")}]`) : ""}`;
    }).join("\n");
    return headline + list;
  }

  if (isPayrollQ) {
    const currentPayroll = (state.payroll || []).filter((p) => p.period === state.currentPeriod);
    const netPayroll = currentPayroll.reduce((s, p) => s + (Number(p.netPay) || 0), 0);
    const base = currentPayroll.reduce((s, p) => s + (Number(p.basePay) || 0), 0);
    const ot = currentPayroll.reduce((s, p) => s + (Number(p.overtimePay) || 0), 0);
    const comm = currentPayroll.reduce((s, p) => s + (Number(p.commission) || 0), 0);
    const bonus = currentPayroll.reduce((s, p) => s + (Number(p.bonus) || 0), 0);
    const ded = currentPayroll.reduce((s, p) => s + (Number(p.deductions) || 0), 0);

    const headline = bn
      ? `চলতি মাসে (${state.currentPeriod}) মোট ${currentPayroll.length} জন কর্মীর সর্বমোট নিট প্রদেয় বেতন ${fmt(netPayroll)}।\n\n`
      : `Current period (${state.currentPeriod}) total net payroll disbursement is ${fmt(netPayroll)} across ${currentPayroll.length} staff records.\n\n`;

    const lines = currentPayroll.map((p) => `• ${p.employeeName} (${p.status}): ${bn ? "নিট " : "Net "}${fmt(p.netPay)} [মূল: ${fmt(p.basePay)}, কমিশন: ${fmt(p.commission)}]`);
    return headline +
      (bn ? `সারসংক্ষেপ: মূল বেতন ${fmt(base)}, ওভারটাইম ${fmt(ot)}, কমিশন ${fmt(comm)}, বোনাস ${fmt(bonus)}, কর্তন -${fmt(ded)}\n\n` : "") +
      lines.join("\n");
  }

  if (isAttQ) {
    const att: Record<string, number> = {};
    (state.employees || []).forEach((e) => { att[e.attendanceToday] = (att[e.attendanceToday] || 0) + 1; });
    const presentCount = att["Present"] || 0;
    const leaveCount = (att["On Leave"] || 0) + (att["Absent"] || 0);

    const headline = bn
      ? `আজকে মোট ${(state.employees || []).length} জন কর্মীর মধ্যে ${presentCount} জন উপস্থিত আছেন এবং ${leaveCount} জন ছুটিতে/অনুপস্থিত আছেন。\n\n`
      : `Today, ${presentCount} of ${(state.employees || []).length} staff are Present, and ${leaveCount} are On Leave/Absent.\n\n`;

    const details = (state.employees || []).map((e) => `• ${e.name} (${e.role}, ${e.department}): ${e.attendanceToday} — মোট কাজ: ${e.daysWorkedMonth} দিন (${e.hoursWorkedMonth} ঘণ্টা)`).join("\n");
    return headline + details;
  }

  if (isStockQ) {
    const map: Record<string, { skus: number; units: number; cost: number; retail: number }> = {};
    let totalUnits = 0;
    let retailVal = 0;
    let totalCost = 0;
    (state.inventory || []).forEach((g) => {
      if (!map[g.category]) map[g.category] = { skus: 0, units: 0, cost: 0, retail: 0 };
      const u = units(g);
      totalUnits += u;
      retailVal += u * g.retailPrice;
      totalCost += u * g.costPrice;
      map[g.category].skus++;
      map[g.category].units += u;
      map[g.category].cost += u * g.costPrice;
      map[g.category].retail += u * g.retailPrice;
    });
    const headline = bn
      ? `দোকানে এখন মোট ${totalUnits} পিস পোশাকের স্টক রয়েছে। মোট বিক্রয়মূল্য ${fmt(retailVal)} (ক্রয়মূল্য ${fmt(totalCost)})。\n\n`
      : `Total store inventory is ${totalUnits} units with a retail valuation of ${fmt(retailVal)} (cost ${fmt(totalCost)}).\n\n`;
    const breakdown = Object.entries(map).map(([cat, v]) => `• ${cat}: ${v.skus} টি SKU, ${v.units} পিস (বিক্রয়মূল্য ${fmt(v.retail)})`).join("\n");
    return headline + breakdown;
  }

  if (isTopQ) {
    const ranked = [...(state.employees || [])].sort((a, b) => (b.monthlySales || 0) - (a.monthlySales || 0)).filter((e) => e.monthlySales > 0);
    if (!ranked.length) return bn ? "এখনো বিক্রয় হিসাব নথিভুক্ত হয়নি।" : "No sales records found.";
    return (bn ? "চলতি মাসের সেরা বিক্রয়কর্মীদের তালিকা:\n\n" : "Top sales contributors this month:\n\n") +
      ranked.map((e, i) => `${i + 1}. ${e.name} (${e.role}) — বিক্রয়: ${fmt(e.monthlySales)} (কমিশন ${e.commissionRate}%)`).join("\n");
  }

  if (isPoQ) {
    const pos = state.purchaseOrders || [];
    if (!pos.length) {
      return bn ? "বর্তমানে কোনো খোলা সাপ্লায়ার ক্রয় অর্ডার নেই।" : "No active purchase orders found.";
    }
    const open = pos.filter((p) => p.status === "Draft" || p.status === "Ordered");
    const headline = bn
      ? `মোট ${pos.length} টি ক্রয় অর্ডারের মধ্যে ${open.length} টি চলমান রয়েছে:\n\n`
      : `Total ${pos.length} purchase orders (${open.length} active):\n\n`;
    const list = pos.map((p) => `• ${p.poNumber} (${p.supplierName}): ${p.garmentName} (${p.size}) — ${p.quantity} পিস, খরচ ${fmt(p.totalCost)} [${p.status}]`).join("\n");
    return headline + list;
  }

  // General keyword search matching garments or employees
  const matchedGarments = (state.inventory || []).filter((g) =>
    `${g.sku} ${g.name} ${g.fabric} ${g.color} ${g.category} ${g.subType}`.toLowerCase().includes(q)
  );
  const matchedStaff = (state.employees || []).filter((e) =>
    `${e.name} ${e.role} ${e.department}`.toLowerCase().includes(q)
  );

  if (matchedGarments.length > 0 || matchedStaff.length > 0) {
    let res = "";
    if (matchedGarments.length > 0) {
      res += (bn ? "মিলে যাওয়া পোশাক:\n" : "Matching Garments:\n") +
        matchedGarments.slice(0, 8).map((g) => `• ${g.sku} — ${g.name} (${g.fabric}, ${g.color}): মোট ${units(g)} পিস @ ${fmt(g.retailPrice)}`).join("\n") + "\n\n";
    }
    if (matchedStaff.length > 0) {
      res += (bn ? "মিলে যাওয়া কর্মচারী:\n" : "Matching Employees:\n") +
        matchedStaff.slice(0, 8).map((e) => `• ${e.name} (${e.role}, ${e.department}) — ${e.attendanceToday}`).join("\n");
    }
    return res.trim();
  }

  // Default instant store overview so 100% of queries answer instantly in 0ms
  const totalStaff = (state.employees || []).length;
  const presentToday = (state.employees || []).filter((e) => e.attendanceToday === "Present").length;
  let totalUnits = 0;
  let retailVal = 0;
  (state.inventory || []).forEach((g) => { totalUnits += units(g); retailVal += units(g) * g.retailPrice; });

  return bn
    ? `(${state.shopName} শপ আপডেট):\n• সক্রিয় কর্মী: ${totalStaff} জন (আজ উপস্থিত ${presentToday} জন)\n• মোট পোশাক স্টক: ${totalUnits} পিস (বিক্রয়মূল্য ${fmt(retailVal)})\n• চলতি মাস: ${state.currentPeriod}\n\nআপনার যেকোনো প্রশ্ন বা হিসাবের জন্য উপরে এক-ক্লিক বাটনগুলোতে চাপুন অথবা নির্দিষ্ট বিষয় (স্টক, হাজিরা, বেতন) লিখে সার্চ করুন।`
    : `(${state.shopName} Store Overview):\n• Active Staff: ${totalStaff} (${presentToday} present today)\n• Total Garment Stock: ${totalUnits} units (${fmt(retailVal)})\n• Active Period: ${state.currentPeriod}\n\nTap any quick action card above or ask about stock, attendance, payroll, or staff.`;
}
