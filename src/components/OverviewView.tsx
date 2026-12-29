import { ArrowRight, PackagePlus, ShoppingBag } from "lucide-react";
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

  const totalUnits = state.inventory.reduce((sum, g) => sum + getGarmentTotalUnits(g), 0);
  const totalCostValue = state.inventory.reduce(
    (sum, g) => sum + getGarmentTotalUnits(g) * g.costPrice,
    0
  );
  const totalRetailValue = state.inventory.reduce(
    (sum, g) => sum + getGarmentTotalUnits(g) * g.retailPrice,
    0
  );

  const lowStockItems = state.inventory
    .filter((g) => isLowStockGarment(g) || getZeroStockSizes(g).length > 0)
    .sort((a, b) => getGarmentTotalUnits(a) - getGarmentTotalUnits(b));

  const openPOs = state.purchaseOrders.filter((po) => po.status !== "Received");

  const categoryStats = CATEGORIES.map((cat) => {
    const items = state.inventory.filter((g) => g.category === cat);
    const units = items.reduce((s, g) => s + getGarmentTotalUnits(g), 0);
    const retailValue = items.reduce((s, g) => s + getGarmentTotalUnits(g) * g.retailPrice, 0);
    return { category: cat, skus: items.length, units, retailValue };
  });
  const maxRetail = Math.max(1, ...categoryStats.map((c) => c.retailValue));

  const topSellers = [...state.employees]
    .filter((e) => e.monthlySales > 0)
    .sort((a, b) => b.monthlySales - a.monthlySales)
    .slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Studio Overview Banner */}
      <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-white">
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
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.overview.openAgentBtn}
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onOpenQuickSale}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#1E3A5F] bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                {t.overview.quickSaleBtn}
              </button>
              <button
                type="button"
                onClick={() => onNavigate("payroll")}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 overflow-hidden">
        <button
          type="button"
          onClick={() => onNavigate("employees")}
          className="text-left p-5 hover:bg-slate-50/80 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-slate-500">{t.overview.kpiActiveStaff}</div>
          <div className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {activeEmployees.length}
            <span className="text-sm font-normal text-slate-400"> / {state.employees.length}</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {presentToday} {t.overview.kpiPresent} · {halfDayToday} {t.overview.kpiHalfDay} ·{" "}
            {leaveToday} {t.overview.kpiAway}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("payroll")}
          className="text-left p-5 hover:bg-slate-50/80 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-slate-500">
            {t.overview.kpiPayroll} ({state.currentPeriod})
          </div>
          <div className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {formatCurrency(totalPayrollNet, state.currency)}
          </div>
          <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {paidCount} {t.overview.kpiPaid} · {approvedCount} {t.overview.kpiApproved} ·{" "}
            {draftCount} {t.overview.kpiDraft}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("inventory")}
          className="text-left p-5 hover:bg-slate-50/80 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-slate-500">{t.overview.kpiRetailVal}</div>
          <div className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {formatCurrency(totalRetailValue, state.currency)}
          </div>
          <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {totalUnits} {t.overview.kpiUnits} · {t.overview.kpiCost}{" "}
            {formatCurrency(totalCostValue, state.currency)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("inventory")}
          className="text-left p-5 hover:bg-slate-50/80 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-slate-500">{t.overview.kpiAlerts}</div>
          <div className="mt-1.5 text-2xl font-semibold text-amber-700 font-mono tabular-nums">
            {lowStockItems.length}
            <span className="text-sm font-normal text-slate-400"> {t.overview.kpiSkus}</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {openPOs.length} {t.overview.kpiOpenPOs}
          </div>
        </button>
      </div>

      {/* Main Two-Column Operational Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Low-Stock & Sold-Out Sizes Table */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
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
                            {item.sku} · {translateCategory(item.category, lang)} · {t.overview.rack}{" "}
                            {item.rackLocation}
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
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1E3A5F] bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
          <section className="bg-white border border-slate-200 rounded-xl p-5">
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
                        <span className="text-slate-400 font-normal">
                          {" "}
                          · {cat.units} {t.overview.kpiUnits}
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-slate-700">
                        {formatCurrency(cat.retailValue, state.currency)}
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-sm overflow-hidden">
                      <div
                        className="h-full bg-[#1E3A5F] rounded-sm transition-all duration-300"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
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
              {topSellers.map((emp) => {
                const estComm = (emp.monthlySales * emp.commissionRate) / 100;
                return (
                  <div
                    key={emp.id}
                    className="px-5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <AvatarCircle name={emp.name} url={emp.avatarUrl} />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 truncate">
                          {emp.name}
                        </div>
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
              })}
            </div>
          </section>
        </div>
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
