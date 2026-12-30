import { ArrowRight, ArrowUpRight, PackagePlus, ShoppingBag } from "lucide-react";
import { AppView, GarmentCategory, GarmentItem, ShopState } from "../types";
import { HERO_BANNER_IMAGE } from "../data/seed";
import { translateCategory, useI18n } from "../i18n/translations";
import {
  formatCurrency,
  getGarmentTotalUnits,
  getZeroStockSizes,
  isLowStockGarment,
} from "../utils/storage";

interface OverviewViewProps {
  state: ShopState;
  assistantEnabled?: boolean;
  onNavigate: (view: AppView) => void;
  onQuickRestock: (item: GarmentItem) => void;
  onOpenQuickSale: () => void;
}

const CATEGORIES: GarmentCategory[] = [
  "Men's",
  "Women's",
  "Ethnic & Formal",
  "Outerwear",
  "Kids",
  "Accessories",
];

export function OverviewView({
  state,
  assistantEnabled = true,
  onNavigate,
  onQuickRestock,
  onOpenQuickSale,
}: OverviewViewProps) {
  const { lang, t } = useI18n();

  const activeEmployees = state.employees.filter((e) => e.status === "Active");
  const presentToday = state.employees.filter((e) => e.attendanceToday === "Present").length;
  const halfDayToday = state.employees.filter((e) => e.attendanceToday === "Half Day").length;
  const leaveToday = state.employees.filter(
    (e) => e.attendanceToday === "Leave" || e.attendanceToday === "Absent"
  ).length;

  const periodPayroll = state.payroll.filter((p) => p.period === state.currentPeriod);
  const totalPayrollNet = periodPayroll.reduce((sum, p) => sum + p.netPay, 0);
  const paidCount = periodPayroll.filter((p) => p.status === "Paid").length;
  const approvedCount = periodPayroll.filter((p) => p.status === "Approved").length;
  const draftCount = periodPayroll.filter((p) => p.status === "Draft").length;
  const totalPayrollCommission = periodPayroll.reduce((s, p) => s + (p.commission || 0), 0);

  const totalUnits = state.inventory.reduce((sum, g) => sum + getGarmentTotalUnits(g), 0);
  const totalCostValue = state.inventory.reduce(
    (sum, g) => sum + getGarmentTotalUnits(g) * g.costPrice,
    0
  );
  const totalRetailValue = state.inventory.reduce(
    (sum, g) => sum + getGarmentTotalUnits(g) * g.retailPrice,
    0
  );
  const potentialMargin = totalRetailValue - totalCostValue;
  const marginPct = totalRetailValue > 0 ? (potentialMargin / totalRetailValue) * 100 : 0;

  const lowStockItems = state.inventory
    .filter((g) => isLowStockGarment(g) || getZeroStockSizes(g).length > 0)
    .sort((a, b) => getGarmentTotalUnits(a) - getGarmentTotalUnits(b));

  const attendancePct =
    activeEmployees.length > 0
      ? Math.min(100, Math.round((presentToday / activeEmployees.length) * 100))
      : 0;
  const payrollPaidPct =
    periodPayroll.length > 0
      ? Math.round((paidCount / periodPayroll.length) * 100)
      : 0;
  const healthyCatalogPct =
    state.inventory.length > 0
      ? Math.max(0, Math.round(((state.inventory.length - lowStockItems.length) / state.inventory.length) * 100))
      : 100;

  const openPOs = state.purchaseOrders.filter((po) => po.status !== "Received");
  const receivedPOs = state.purchaseOrders.filter((po) => po.status === "Received");
  const openPOValue = openPOs.reduce((s, po) => s + (po.totalCost || 0), 0);
  const receivedPOValue = receivedPOs.reduce((s, po) => s + (po.totalCost || 0), 0);

  const categoryStats = CATEGORIES.map((cat) => {
    const items = state.inventory.filter((g) => g.category === cat);
    const units = items.reduce((s, g) => s + getGarmentTotalUnits(g), 0);
    const retailValue = items.reduce((s, g) => s + getGarmentTotalUnits(g) * g.retailPrice, 0);
    const costValue = items.reduce((s, g) => s + getGarmentTotalUnits(g) * g.costPrice, 0);
    return { category: cat, skus: items.length, units, retailValue, costValue };
  });
  const maxRetail = Math.max(1, ...categoryStats.map((c) => c.retailValue));

  const topSellers = [...state.employees]
    .filter((e) => e.monthlySales > 0)
    .sort((a, b) => b.monthlySales - a.monthlySales)
    .slice(0, 4);
  const totalAttributedSales = state.employees.reduce((s, e) => s + (e.monthlySales || 0), 0);
  const recordedSales = (state.sales || []).filter((s) => s.status === "Completed");
  const recordedSalesTotal = recordedSales.reduce((s, r) => s + (r.total || 0), 0);
  const recordedSalesDiscount = recordedSales.reduce((s, r) => s + (r.discountAmount || 0), 0);
  const recordedOrders = state.orders || [];
  const pendingOrders = recordedOrders.filter((o) => o.status === "Pending" || o.status === "Processing" || o.status === "Ready");
  const expenses = state.expenses || [];
  const totalExpenses = expenses.reduce((s, e) => s + (e.amount || 0), 0);
  const paidPayrollNet = periodPayroll
    .filter((p) => p.status === "Paid")
    .reduce((s, p) => s + (p.netPay || 0), 0);
  const netCashflow = recordedSalesTotal - totalExpenses - paidPayrollNet;

  const paymentChannels = new Map<string, { count: number; total: number }>();
  for (const s of recordedSales) {
    const method = s.paymentMethod || "Cash";
    const cur = paymentChannels.get(method) || { count: 0, total: 0 };
    cur.count += 1;
    cur.total += s.total || 0;
    paymentChannels.set(method, cur);
  }
  const channelList = [...paymentChannels.entries()].sort((a, b) => b[1].total - a[1].total);
  const maxChannelTotal = Math.max(1, ...channelList.map(([, v]) => v.total));

  // Real sales signals from recorded stock movements (no fabricated prices)
  const saleMovements = state.movements.filter((m) => m.type === "Sale");
  const returnMovements = state.movements.filter((m) => m.type === "Return");
  const grossSoldUnits = saleMovements.reduce((s, m) => s + Math.abs(m.delta || 0), 0);
  const returnedUnits = returnMovements.reduce((s, m) => s + Math.abs(m.delta || 0), 0);
  const soldUnits = Math.max(0, grossSoldUnits - returnedUnits);
  const soldBySku = new Map<string, { sku: string; name: string; units: number }>();
  for (const m of saleMovements) {
    const key = m.garmentId || m.sku;
    const prev = soldBySku.get(key) || { sku: m.sku, name: m.garmentName, units: 0 };
    prev.units += Math.abs(m.delta || 0);
    soldBySku.set(key, prev);
  }
  for (const m of returnMovements) {
    const key = m.garmentId || m.sku;
    const prev = soldBySku.get(key);
    if (!prev) continue;
    prev.units = Math.max(0, prev.units - Math.abs(m.delta || 0));
    soldBySku.set(key, prev);
  }
  const bestSellers = [...soldBySku.values()].filter((x) => x.units > 0).sort((a, b) => b.units - a.units).slice(0, 5);

  // Estimated catalog-value of sold units (labeled as estimate; uses recorded catalog prices only)
  let estSoldRetail = 0;
  let estSoldCost = 0;
  for (const m of saleMovements) {
    const g = state.inventory.find((x) => x.id === m.garmentId);
    if (!g) continue;
    const units = Math.abs(m.delta || 0);
    estSoldRetail += units * g.retailPrice;
    estSoldCost += units * g.costPrice;
  }
  for (const m of returnMovements) {
    const g = state.inventory.find((x) => x.id === m.garmentId);
    if (!g) continue;
    const units = Math.abs(m.delta || 0);
    estSoldRetail = Math.max(0, estSoldRetail - units * g.retailPrice);
    estSoldCost = Math.max(0, estSoldCost - units * g.costPrice);
  }
  const estSoldMargin = estSoldRetail - estSoldCost;

  // Last 7 days sold-units trend (from movement timestamps; returns netted on return date)
  const dayMap = new Map<string, number>();
  for (const m of saleMovements) {
    const d = new Date(m.createdAt);
    if (Number.isNaN(d.getTime())) continue;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    dayMap.set(key, (dayMap.get(key) || 0) + Math.abs(m.delta || 0));
  }
  for (const m of returnMovements) {
    const d = new Date(m.createdAt);
    if (Number.isNaN(d.getTime())) continue;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    dayMap.set(key, (dayMap.get(key) || 0) - Math.abs(m.delta || 0));
  }
  const trendDays: { key: string; label: string; units: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const label = d.toLocaleDateString(lang === "bn" ? "bn-BD" : "en-GB", { day: "2-digit", month: "short" });
    trendDays.push({ key, label, units: Math.max(0, dayMap.get(key) || 0) });
  }
  const maxTrend = Math.max(1, ...trendDays.map((d) => d.units));

  const bn = lang === "bn";
  const L = (en: string, b: string) => (bn ? b : en);

  return (
    <div className="space-y-6">
      {/* Studio Overview Banner */}
      <div className="relative overflow-hidden rounded-2xl apple-surface">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 lg:p-8 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">
                {state.location} · {state.currentPeriod}
              </p>
              <h2 className="mt-2 text-2xl lg:text-3xl font-semibold tracking-tight text-slate-900 text-balance leading-snug">
                {t.overview.heroHeadline}
              </h2>
              <p className="mt-2.5 text-sm text-slate-600 max-w-xl leading-relaxed">
                {t.overview.heroSubtext}
              </p>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {assistantEnabled && (
                <button
                  type="button"
                  onClick={() => onNavigate("agent")}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1E3A5F] rounded-xl hover:bg-[#162C49] transition-colors apple-press whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.overview.openAgentBtn}
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onOpenQuickSale}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#1E3A5F] bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors apple-press whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                {t.overview.quickSaleBtn}
              </button>
              <button
                type="button"
                onClick={() => onNavigate("payroll")}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors apple-press whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.overview.reviewPayrollBtn}
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[200px] lg:min-h-[230px] bg-slate-100">
            <img
              src={HERO_BANNER_IMAGE}
              alt="Garment boutique racks displaying tailored wool coats, cotton shirts, and folded knitwear"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/35 via-transparent to-transparent pointer-events-none" />
          </div>
        </div>
      </div>

      {/* 4-Column Flat KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 apple-surface rounded-2xl gap-px bg-slate-200/70 overflow-hidden">
        <button
          type="button"
          onClick={() => onNavigate("employees")}
          className="group relative text-left p-5 bg-white hover:bg-slate-50/90 transition-colors apple-press cursor-pointer flex flex-col justify-between"
        >
          <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-[#1E3A5F] transition-colors absolute top-4 right-4" />
          <div>
            <div className="text-xs font-medium text-slate-500 pr-5">{t.overview.kpiActiveStaff}</div>
            <div className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums tracking-tight">
              {activeEmployees.length}
              <span className="text-sm font-normal text-slate-400"> / {state.employees.length}</span>
            </div>
            <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
              {presentToday} {t.overview.kpiPresent} · {halfDayToday} {t.overview.kpiHalfDay} · {leaveToday} {t.overview.kpiAway}
            </div>
          </div>
          <div className="mt-3.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-600 rounded-full transition-all duration-300"
              style={{ width: `${attendancePct}%` }}
            />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("payroll")}
          className="group relative text-left p-5 bg-white hover:bg-slate-50/90 transition-colors apple-press cursor-pointer flex flex-col justify-between"
        >
          <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-[#1E3A5F] transition-colors absolute top-4 right-4" />
          <div>
            <div className="text-xs font-medium text-slate-500 pr-5">
              {t.overview.kpiPayroll} ({state.currentPeriod})
            </div>
            <div className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums tracking-tight">
              {formatCurrency(totalPayrollNet, state.currency)}
            </div>
            <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
              {paidCount} {t.overview.kpiPaid} · {approvedCount} {t.overview.kpiApproved} · {draftCount} {t.overview.kpiDraft}
            </div>
          </div>
          <div className="mt-3.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#1E3A5F] rounded-full transition-all duration-300"
              style={{ width: `${payrollPaidPct}%` }}
            />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("inventory")}
          className="group relative text-left p-5 bg-white hover:bg-slate-50/90 transition-colors apple-press cursor-pointer flex flex-col justify-between"
        >
          <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-[#1E3A5F] transition-colors absolute top-4 right-4" />
          <div>
            <div className="text-xs font-medium text-slate-500 pr-5">{t.overview.kpiRetailVal}</div>
            <div className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums tracking-tight">
              {formatCurrency(totalRetailValue, state.currency)}
            </div>
            <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
              {totalUnits} {t.overview.kpiUnits} · {t.overview.kpiCost} {formatCurrency(totalCostValue, state.currency)}
            </div>
          </div>
          <div className="mt-3.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-600 rounded-full transition-all duration-300"
              style={{ width: `${Math.min(100, Math.round(marginPct))}%` }}
            />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("inventory")}
          className="group relative text-left p-5 bg-white hover:bg-slate-50/90 transition-colors apple-press cursor-pointer flex flex-col justify-between"
        >
          <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-amber-700 transition-colors absolute top-4 right-4" />
          <div>
            <div className="text-xs font-medium text-slate-500 pr-5">{t.overview.kpiAlerts}</div>
            <div className={`mt-1.5 text-2xl font-semibold font-mono tabular-nums tracking-tight ${lowStockItems.length > 0 ? "text-amber-700" : "text-slate-900"}`}>
              {lowStockItems.length}
              <span className="text-sm font-normal text-slate-400"> {t.overview.kpiSkus}</span>
            </div>
            <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
              {openPOs.length} {t.overview.kpiOpenPOs}
            </div>
          </div>
          <div className="mt-3.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${lowStockItems.length > 0 ? "bg-amber-500" : "bg-emerald-600"}`}
              style={{ width: `${healthyCatalogPct}%` }}
            />
          </div>
        </button>
      </div>

      {/* Recorded business metrics (real data only) */}
      <section className="apple-surface rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">
            {L("Business snapshot (recorded data)", "ব্যবসার সারসংক্ষেপ (রেকর্ডকৃত তথ্য)")}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {L(
              "Calculated from actual inventory, payroll, movements, and purchase records. No fabricated metrics.",
              "ইনভেন্টরি, বেতন, মুভমেন্ট ও ক্রয় রেকর্ড থেকে হিসাব করা। কোনো কাল্পনিক তথ্য নেই।"
            )}
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-5">
            <div className="text-xs font-medium text-slate-500">{L("Attributed floor sales (recorded)", "রেকর্ডকৃত ফ্লোর বিক্রয় (আরোপিত)")}</div>
            <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono tabular-nums">
              {formatCurrency(totalAttributedSales, state.currency)}
            </div>
            <div className="mt-1.5 text-xs text-slate-600">
              {L("Sum of employee monthly sales fields", "কর্মচারীদের মাসিক বিক্রয় ফিল্ডের যোগফল")} · {L("Commission", "কমিশন")} {formatCurrency(totalPayrollCommission, state.currency)}
            </div>
          </div>
          <div className="p-5">
            <div className="text-xs font-medium text-slate-500">{L("Inventory potential margin (catalog)", "ইনভেন্টরি সম্ভাব্য মার্জিন (ক্যাটালগ)")}</div>
            <div className="mt-1.5 text-xl font-semibold text-emerald-700 font-mono tabular-nums">
              {formatCurrency(potentialMargin, state.currency)}
            </div>
            <div className="mt-1.5 text-xs text-slate-600">
              {L("Retail", "বিক্রয়")} {formatCurrency(totalRetailValue, state.currency)} − {L("Cost", "ক্রয়")} {formatCurrency(totalCostValue, state.currency)} ({marginPct.toFixed(1)}%)
            </div>
          </div>
          <div className="p-5">
            <div className="text-xs font-medium text-slate-500">{L("Purchase orders (recorded)", "ক্রয় অর্ডার (রেকর্ডকৃত)")}</div>
            <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono tabular-nums">
              {formatCurrency(openPOValue + receivedPOValue, state.currency)}
            </div>
            <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
              {L("Open", "খোলা")} {openPOs.length} ({formatCurrency(openPOValue, state.currency)}) · {L("Received", "গৃহীত")} {receivedPOs.length} ({formatCurrency(receivedPOValue, state.currency)})
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-t border-slate-200">
          <div className="p-5">
            <div className="text-xs font-medium text-slate-500">{L("Net sold units (movements)", "নেট বিক্রিত ইউনিট (মুভমেন্ট)")}</div>
            <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono tabular-nums">{soldUnits}</div>
            <div className="mt-1.5 text-xs text-slate-600">
              {L("Gross sales", "মোট বিক্রি")} {grossSoldUnits} − {L("Returns", "ফেরত")} {returnedUnits} ({saleMovements.length}/{returnMovements.length} {L("records", "রেকর্ড")})
            </div>
          </div>
          <div className="p-5">
            <div className="text-xs font-medium text-slate-500">{L("Est. net sold value (catalog prices)", "আনুমানিক নেট বিক্রয় মূল্য (ক্যাটালগ)")}</div>
            <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono tabular-nums">
              {formatCurrency(estSoldRetail, state.currency)}
            </div>
            <div className="mt-1.5 text-xs text-slate-600">
              {L("Est. gross margin", "আনুমানিক গ্রস মার্জিন")} {formatCurrency(estSoldMargin, state.currency)} • {L("catalog prices only; returns netted; discounts not recorded", "শুধু ক্যাটালগ মূল্য; ফেরত নেট; ডিসকাউন্ট রেকর্ড নয়")}
            </div>
          </div>
          <div className="p-5">
            <div className="text-xs font-medium text-slate-500">{L("Payroll obligation (period)", "বেতন দায় (পিরিয়ড)")}</div>
            <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono tabular-nums">
              {formatCurrency(totalPayrollNet, state.currency)}
            </div>
            <div className="mt-1.5 text-xs text-slate-600">
              {expenses.length > 0
                ? L(
                    `Recorded expenses: ${formatCurrency(totalExpenses, state.currency)} (${expenses.length})`,
                    `রেকর্ডকৃত খরচ: ${formatCurrency(totalExpenses, state.currency)} (${expenses.length})`
                  )
                : L("No other expense records in system", "সিস্টেমে অন্য কোনো খরচের রেকর্ড নেই")} · {state.currentPeriod}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-t border-slate-200">
          <div className="p-5">
            <div className="text-xs font-medium text-slate-500">{L("Recorded sales invoices", "রেকর্ডকৃত বিক্রয় ইনভয়েস")}</div>
            <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono tabular-nums">{formatCurrency(recordedSalesTotal, state.currency)}</div>
            <div className="mt-1.5 text-xs text-slate-600">{recordedSales.length} completed · {L("Discount", "ডিসকাউন্ট")} {formatCurrency(recordedSalesDiscount, state.currency)}</div>
          </div>
          <div className="p-5">
            <div className="text-xs font-medium text-slate-500">{L("Orders (local records)", "অর্ডার (লোকাল রেকর্ড)")}</div>
            <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono tabular-nums">{recordedOrders.length}</div>
            <div className="mt-1.5 text-xs text-slate-600">{L("Pending/active", "অপেক্ষমান/সক্রিয়")} {pendingOrders.length} · {L("Delivered/closed tracked by status", "স্ট্যাটাস দ্বারা ট্র্যাক করা")}</div>
          </div>
          <div className="p-5">
            <div className="text-xs font-medium text-slate-500">{L("Recorded customers", "রেকর্ডকৃত গ্রাহক")}</div>
            <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono tabular-nums">{(state.customers || []).length}</div>
            <div className="mt-1.5 text-xs text-slate-600">{L("Local records only (no online accounts)", "শুধু লোকাল রেকর্ড (অনলাইন অ্যাকাউন্ট নেই)")}</div>
          </div>
        </div>
      </section>

      {/* Main Two-Column Operational Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Low-Stock & Sold-Out Sizes Table */}
        <section className="lg:col-span-7 apple-surface rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200/80 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                {t.overview.reorderQueueTitle}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">{t.overview.reorderQueueSub}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("inventory")}
              className="text-xs font-medium text-[#1E3A5F] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.overview.viewAllInventory}
            </button>
          </div>

          {lowStockItems.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {t.overview.allStockHealthy}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                    <th className="text-left px-5 py-3">{t.overview.colGarment}</th>
                    <th className="text-left px-3 py-3">{t.overview.colZeroSizes}</th>
                    <th className="text-right px-3 py-3">{t.overview.colUnits}</th>
                    <th className="text-right px-5 py-3">{t.overview.colAction}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lowStockItems.map((item) => {
                    const units = getGarmentTotalUnits(item);
                    const zeroSizes = getZeroStockSizes(item);
                    const belowMin = units <= item.reorderLevel;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-5 py-3.5">
                          <div className="font-medium text-slate-900">{item.name}</div>
                          <div className="text-xs text-slate-500 font-mono">
                            {item.sku} · {translateCategory(item.category, lang)} · {t.overview.rack} {item.rackLocation}
                          </div>
                        </td>
                        <td className="px-3 py-3.5 text-xs">
                          {zeroSizes.length > 0 ? (
                            <span className="font-medium text-red-700 font-mono">
                              {zeroSizes.join(", ")} {t.overview.outSuffix}
                            </span>
                          ) : (
                            <span className="text-slate-400">{t.overview.allSizesAvail}</span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums">
                          <span className={belowMin ? "font-semibold text-amber-700" : "text-slate-800"}>
                            {units}
                          </span>
                          <span className="text-xs text-slate-400"> / {item.reorderLevel}</span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => onQuickRestock(item)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1E3A5F] bg-slate-100 hover:bg-slate-200 rounded-lg apple-press transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <PackagePlus className="w-3.5 h-3.5" />
                            {t.overview.restock}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right Column: Category Value Breakdown + Top Sales Staff */}
        <div className="lg:col-span-5 space-y-6">
          <section className="apple-surface rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {t.overview.stockByCatTitle}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{t.overview.stockByCatSub}</p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {state.inventory.length} {t.overview.kpiSkus}
              </span>
            </div>

            <div className="space-y-3.5">
              {categoryStats.map((cat) => {
                const widthPct = Math.round((cat.retailValue / maxRetail) * 100);
                return (
                  <div key={cat.category}>
                    <div className="flex items-baseline justify-between text-xs mb-1">
                      <span className="font-medium text-slate-800">
                        {translateCategory(cat.category, lang)}
                        <span className="text-slate-400 font-normal"> · {cat.units} {t.overview.kpiUnits}</span>
                      </span>
                      <span className="font-mono tabular-nums text-slate-700">
                        {formatCurrency(cat.retailValue, state.currency)}
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#1E3A5F] rounded-full transition-all duration-300"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                      {L("Cost", "ক্রয়")} {formatCurrency(cat.costValue, state.currency)} · {L("Margin", "মার্জিন")} {formatCurrency(cat.retailValue - cat.costValue, state.currency)}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="apple-surface rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200/80 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">{t.overview.topSalesTitle}</h3>
              <button
                type="button"
                onClick={() => onNavigate("employees")}
                className="text-xs font-medium text-[#1E3A5F] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.overview.staffDirectoryLink}
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {topSellers.length === 0 ? (
                <div className="px-5 py-6 text-sm text-slate-500">{L("No sales attributed to staff yet.", "এখনো কর্মচারীদের কোনো বিক্রয় আরোপিত হয়নি।")}</div>
              ) : (
                topSellers.map((emp) => {
                  const estComm = (emp.monthlySales * emp.commissionRate) / 100;
                  return (
                    <div key={emp.id} className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors">
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarCircle name={emp.name} url={emp.avatarUrl} />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 truncate">{emp.name}</div>
                          <div className="text-xs text-slate-500 truncate">
                            {emp.role} · {emp.commissionRate}% {t.overview.commShort}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-mono tabular-nums font-medium text-slate-900">
                          {formatCurrency(emp.monthlySales, state.currency)}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-emerald-700">
                          +{formatCurrency(estComm, state.currency)}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Sales trend + best sellers + pending purchases */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-5 apple-surface rounded-2xl p-5">
          <h3 className="text-base font-semibold text-slate-900">{L("Net sold units trend (last 7 days)", "নেট বিক্রিত ইউনিট প্রবণতা (গত ৭ দিন)")}</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            {L("Based on Sale/Return stock movements (netted by day). Units only.", "সেল/রিটার্ন স্টক মুভমেন্টের ভিত্তিতে (দিন অনুযায়ী নেট)। শুধু ইউনিট।")}
          </p>
          <div className="space-y-2.5">
            {trendDays.map((d) => (
              <div key={d.key} className="flex items-center gap-3">
                <div className="w-16 text-[11px] text-slate-500 font-mono shrink-0">{d.label}</div>
                <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-[#1E3A5F] rounded-full transition-all duration-300" style={{ width: `${Math.round((d.units / maxTrend) * 100)}%` }} />
                </div>
                <div className="w-10 text-right text-xs font-mono tabular-nums text-slate-700">{d.units}</div>
              </div>
            ))}
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600 flex items-center justify-between">
            <span>{L("Total net sold units (all recorded)", "মোট নেট বিক্রিত ইউনিট (সব রেকর্ড)")}</span>
            <span className="font-mono font-medium text-slate-900">{soldUnits}</span>
          </div>
        </section>

        <section className="lg:col-span-4 apple-surface rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200/80">
            <h3 className="text-base font-semibold text-slate-900">{L("Best-selling items (recorded)", "সেরা বিক্রিত পণ্য (রেকর্ডকৃত)")}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{L("Ranked by net units sold (sales minus returns).", "নেট বিক্রিত ইউনিট (বিক্রি বিয়োগ ফেরত) অনুসারে র‍্যাঙ্কিং।")}</p>
          </div>
          {bestSellers.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">{L("No net sale movements recorded yet.", "এখনো কোনো নেট সেল মুভমেন্ট রেকর্ডকৃত হয়নি।")}</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {bestSellers.map((item, idx) => (
                <div key={item.sku + idx} className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">{item.name}</div>
                    <div className="text-xs text-slate-500 font-mono">{item.sku}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-mono font-semibold text-slate-900 tabular-nums">{item.units}</div>
                    <div className="text-[11px] text-slate-500">{L("units sold", "ইউনিট বিক্রি")}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-3 apple-surface rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200/80 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">{L("Pending purchases", "অপেক্ষমাণ ক্রয়")}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{L("Open purchase orders.", "খোলা ক্রয় অর্ডার।")}</p>
            </div>
            <span className="text-xs font-mono text-slate-500">{openPOs.length}</span>
          </div>
          {openPOs.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">{L("No open purchase orders.", "কোনো খোলা ক্রয় অর্ডার নেই।")}</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {openPOs.slice(0, 5).map((po) => (
                <div key={po.id} className="px-5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-medium text-slate-900 font-mono">{po.poNumber}</div>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">{po.status}</span>
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5 truncate">{po.supplierName} · {po.sku} ×{po.quantity}</div>
                  <div className="text-xs font-mono text-slate-700 mt-1">{formatCurrency(po.totalCost, state.currency)}</div>
                </div>
              ))}
            </div>
          )}
          <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/60 text-xs text-slate-600 flex items-center justify-between">
            <span>{L("Open PO value", "খোলা PO মূল্য")}</span>
            <span className="font-mono font-medium text-slate-900">{formatCurrency(openPOValue, state.currency)}</span>
          </div>
        </section>
      </div>

      {/* Net Cashflow & Payment Channels */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 apple-surface rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                {L("Cashflow & Operating Expenses", "ক্যাশফ্লো ও পরিচালন ব্যয়")}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {L(
                  "Completed POS revenue minus recorded shop expenses and paid payroll.",
                  "সম্পন্ন POS বিক্রয় থেকে রেকর্ডকৃত খরচ এবং পরিশোধিত বেতন বাদ দিয়ে নেট ব্যালেন্স।"
                )}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate("expenses")}
                className="px-3 py-1.5 text-xs font-medium text-[#1E3A5F] bg-slate-100 hover:bg-slate-200 rounded-lg apple-press cursor-pointer"
              >
                {L("Manage Expenses", "খরচ দেখুন")}
              </button>
              <button
                type="button"
                onClick={() => onNavigate("customers")}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg apple-press cursor-pointer"
              >
                {L("Tailor Fit CRM", "গ্রাহক ও মাপ")}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/70">
              <div className="text-[11px] font-medium text-slate-500">
                {L("POS Sales Inflow", "বিক্রয় আয়")}
              </div>
              <div className="mt-1 text-base font-semibold font-mono tabular-nums text-emerald-700">
                {formatCurrency(recordedSalesTotal, state.currency)}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/70">
              <div className="text-[11px] font-medium text-slate-500">
                {L("Shop Expenses", "দোকান খরচ")}
              </div>
              <div className="mt-1 text-base font-semibold font-mono tabular-nums text-slate-900">
                {formatCurrency(totalExpenses, state.currency)}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/70">
              <div className="text-[11px] font-medium text-slate-500">
                {L("Paid Payroll", "পরিশোধিত বেতন")}
              </div>
              <div className="mt-1 text-base font-semibold font-mono tabular-nums text-slate-900">
                {formatCurrency(paidPayrollNet, state.currency)}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/70">
              <div className="text-[11px] font-medium text-slate-500">
                {L("Net Cashflow", "নেট ক্যাশফ্লো")}
              </div>
              <div
                className={`mt-1 text-base font-semibold font-mono tabular-nums ${
                  netCashflow >= 0 ? "text-emerald-700" : "text-red-700"
                }`}
              >
                {formatCurrency(netCashflow, state.currency)}
              </div>
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 apple-surface rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                {L("Payment Channels (POS)", "পেমেন্ট মাধ্যম (POS)")}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {L("Breakdown across completed invoices", "সম্পন্ন ইনভয়েসের পেমেন্ট বিভাজন")}
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {recordedSales.length} {L("tx", "লেনদেন")}
            </span>
          </div>

          {channelList.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">
              {L("No completed POS sales recorded yet.", "এখনো কোনো POS বিক্রয় রেকর্ড নেই।")}
            </p>
          ) : (
            <div className="space-y-2.5">
              {channelList.map(([method, stat]) => {
                const pct = Math.round((stat.total / maxChannelTotal) * 100);
                return (
                  <div key={method}>
                    <div className="flex items-baseline justify-between text-xs mb-1">
                      <span className="font-medium text-slate-800">
                        {method}{" "}
                        <span className="text-slate-400 font-normal">· {stat.count}</span>
                      </span>
                      <span className="font-mono tabular-nums text-slate-700">
                        {formatCurrency(stat.total, state.currency)}
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#1E3A5F] rounded-full transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export function AvatarCircle({
  name,
  url,
  size = "md",
}: {
  name: string;
  url?: string;
  size?: "sm" | "md" | "lg";
}) {
  const initials = name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const sizeClass =
    size === "sm" ? "w-8 h-8 text-xs" : size === "lg" ? "w-11 h-11 text-sm" : "w-9 h-9 text-xs";

  if (url) {
    return (
      <img
        src={url}
        alt={name}
        referrerPolicy="no-referrer"
        className={`${sizeClass} rounded-full object-cover object-top border border-slate-200 shrink-0 bg-slate-100`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full bg-slate-200 text-slate-700 font-semibold flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
}
