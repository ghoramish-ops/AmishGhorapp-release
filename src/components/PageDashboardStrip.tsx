import React from "react";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Package,
  Receipt,
  ShoppingBag,
  Users,
} from "lucide-react";
import { AppView, ShopState } from "../types";
import { useI18n } from "../i18n/translations";
import {
  formatCurrency,
  getGarmentTotalUnits,
  getZeroStockSizes,
  isLowStockGarment,
} from "../utils/storage";

interface PageDashboardStripProps {
  state: ShopState;
  activeView: AppView;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onNavigate: (view: AppView) => void;
}

export function PageDashboardStrip({
  state,
  activeView,
  collapsed,
  onToggleCollapse,
  onNavigate,
}: PageDashboardStripProps) {
  const { lang } = useI18n();
  const bn = lang === "bn";

  const activeEmployees = state.employees.filter((e) => e.status === "Active");
  const presentToday = state.employees.filter((e) => e.attendanceToday === "Present").length;
  const awayToday = state.employees.filter(
    (e) => e.attendanceToday === "Leave" || e.attendanceToday === "Absent"
  ).length;
  const attendancePct =
    activeEmployees.length > 0
      ? Math.min(100, Math.round((presentToday / activeEmployees.length) * 100))
      : 0;

  const completedSales = (state.sales || []).filter((s) => s.status === "Completed");
  const salesTotal = completedSales.reduce((sum, s) => sum + (s.total || 0), 0);
  const avgTicket = completedSales.length > 0 ? salesTotal / completedSales.length : 0;
  const activeOrders = (state.orders || []).filter(
    (o) => o.status === "Pending" || o.status === "Processing" || o.status === "Ready"
  ).length;

  const totalUnits = state.inventory.reduce((sum, g) => sum + getGarmentTotalUnits(g), 0);
  const lowStockCount = state.inventory.filter(
    (g) => isLowStockGarment(g) || getZeroStockSizes(g).length > 0
  ).length;
  const healthyStockPct =
    state.inventory.length > 0
      ? Math.max(0, Math.round(((state.inventory.length - lowStockCount) / state.inventory.length) * 100))
      : 100;

  const periodPayroll = state.payroll.filter((p) => p.period === state.currentPeriod);
  const payrollNet = periodPayroll.reduce((sum, p) => sum + (p.netPay || 0), 0);
  const expenses = state.expenses || [];
  const expensesTotal = expenses.reduce((sum, e) => sum + (e.amount || 0), 0);
  const totalOutflow = payrollNet + expensesTotal;
  const payrollSharePct =
    totalOutflow > 0 ? Math.round((payrollNet / totalOutflow) * 100) : 100;

  const tiles: Array<{
    id: AppView;
    label: string;
    value: string;
    sub: string;
    badge: string;
    progressPct: number;
    barColor: string;
    icon: React.ComponentType<{ className?: string }>;
    accentClass: string;
    iconBgClass: string;
  }> = [
    {
      id: "employees",
      label: bn ? "আজকের টিম" : "Team On Floor",
      value: `${presentToday} / ${activeEmployees.length}`,
      sub: bn
        ? `${awayToday} ছুটিতে/অনুপস্থিত · মোট ${state.employees.length}`
        : `${awayToday} away · ${state.employees.length} total`,
      badge: `${attendancePct}%`,
      progressPct: attendancePct,
      barColor: "bg-emerald-600",
      icon: Users,
      accentClass: "text-slate-900",
      iconBgClass: "bg-emerald-50 text-emerald-700",
    },
    {
      id: "sales",
      label: bn ? "POS বিক্রয়" : "POS Revenue",
      value: formatCurrency(salesTotal, state.currency),
      sub: bn
        ? `${completedSales.length} ইনভয়েস · ${activeOrders} অর্ডার`
        : `${completedSales.length} invoices · ${activeOrders} open orders`,
      badge: completedSales.length > 0 ? `${bn ? "গড়" : "Avg"} ${formatCurrency(avgTicket, state.currency)}` : `${activeOrders} ${bn ? "অর্ডার" : "ord"}`,
      progressPct: Math.min(100, Math.max(completedSales.length > 0 ? 18 : 0, Math.round((completedSales.length / 8) * 100))),
      barColor: "bg-[#1E3A5F]",
      icon: ShoppingBag,
      accentClass: "text-emerald-700",
      iconBgClass: "bg-slate-100 text-[#1E3A5F]",
    },
    {
      id: "inventory",
      label: bn ? "মজুদ পণ্য" : "Stock On Hand",
      value: `${totalUnits.toLocaleString()} ${bn ? "পিস" : "pcs"}`,
      sub: bn
        ? `${state.inventory.length} SKU · ${lowStockCount} সতর্কতা`
        : `${state.inventory.length} SKUs · ${lowStockCount} alerts`,
      badge: `${healthyStockPct}% ${bn ? "সঠিক" : "OK"}`,
      progressPct: healthyStockPct,
      barColor: lowStockCount > 0 ? "bg-amber-500" : "bg-emerald-600",
      icon: Package,
      accentClass: lowStockCount > 0 ? "text-amber-700" : "text-slate-900",
      iconBgClass: lowStockCount > 0 ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-700",
    },
    {
      id: "expenses",
      label: bn ? "মাসিক ব্যয় ও বেতন" : "Monthly Outflow",
      value: formatCurrency(totalOutflow, state.currency),
      sub: bn
        ? `বেতন ${formatCurrency(payrollNet, state.currency)} + খরচ ${formatCurrency(expensesTotal, state.currency)}`
        : `Pay ${formatCurrency(payrollNet, state.currency)} · Exp ${formatCurrency(expensesTotal, state.currency)}`,
      badge: `${expenses.length} ${bn ? "ভাউচার" : "exp"}`,
      progressPct: payrollSharePct,
      barColor: "bg-slate-700",
      icon: Receipt,
      accentClass: "text-slate-900",
      iconBgClass: "bg-slate-100 text-slate-700",
    },
  ];

  return (
    <section
      aria-label={bn ? "লাইভ শপ ড্যাশবোর্ড" : "Live shop dashboard"}
      className="no-print apple-surface rounded-2xl overflow-hidden"
    >
      <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/75">
        <div className="flex items-center gap-2 min-w-0 text-xs">
          <span className="font-semibold text-slate-800 whitespace-nowrap">
            {bn ? "লাইভ ড্যাশবোর্ড" : "Live Dashboard"}
          </span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="text-slate-500 truncate">
            {collapsed
              ? `${presentToday}/${activeEmployees.length} ${bn ? "উপস্থিত" : "in"} · ${formatCurrency(salesTotal, state.currency)} POS · ${totalUnits} ${bn ? "পিস" : "pcs"}`
              : `${state.shopName} · ${state.currentPeriod}`}
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg apple-press whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>{collapsed ? (bn ? "দেখান" : "Expand") : (bn ? "সংকুচিত" : "Collapse")}</span>
          {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>
      </div>

      {!collapsed && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-100">
          {tiles.map((tile) => {
            const Icon = tile.icon;
            const isCurrent = activeView === tile.id;
            return (
              <button
                key={tile.id}
                type="button"
                onClick={() => onNavigate(tile.id)}
                className={`group relative text-left px-3.5 sm:px-4 py-3.5 transition-colors apple-press cursor-pointer min-w-0 flex flex-col justify-between ${
                  isCurrent
                    ? "bg-slate-50/90 ring-1 ring-inset ring-[#1E3A5F]/15"
                    : "bg-white hover:bg-slate-50/85"
                }`}
              >
                {isCurrent && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-0.5 bg-[#1E3A5F]"
                  />
                )}
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${tile.iconBgClass}`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                      <span className="text-[11px] font-medium text-slate-600 truncate">
                        {tile.label}
                      </span>
                    </div>
                    <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-slate-500 transition-colors shrink-0" />
                  </div>
                  <div className={`mt-2 text-base sm:text-lg font-semibold font-mono tabular-nums tracking-tight truncate ${tile.accentClass}`}>
                    {tile.value}
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-1.5 text-[11px] text-slate-500 tabular-nums">
                    <span className="truncate">{tile.sub}</span>
                    <span className="font-mono text-[10px] text-slate-400 shrink-0 hidden sm:inline">
                      {tile.badge}
                    </span>
                  </div>
                </div>

                <div className="mt-2.5 h-1 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${tile.barColor}`}
                    style={{ width: `${tile.progressPct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
