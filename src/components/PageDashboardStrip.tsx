import React from "react";
import {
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

  const completedSales = (state.sales || []).filter((s) => s.status === "Completed");
  const salesTotal = completedSales.reduce((sum, s) => sum + (s.total || 0), 0);
  const activeOrders = (state.orders || []).filter(
    (o) => o.status === "Pending" || o.status === "Processing" || o.status === "Ready"
  ).length;

  const totalUnits = state.inventory.reduce((sum, g) => sum + getGarmentTotalUnits(g), 0);
  const lowStockCount = state.inventory.filter(
    (g) => isLowStockGarment(g) || getZeroStockSizes(g).length > 0
  ).length;

  const periodPayroll = state.payroll.filter((p) => p.period === state.currentPeriod);
  const payrollNet = periodPayroll.reduce((sum, p) => sum + (p.netPay || 0), 0);
  const expenses = state.expenses || [];
  const expensesTotal = expenses.reduce((sum, e) => sum + (e.amount || 0), 0);
  const totalOutflow = payrollNet + expensesTotal;

  const tiles: Array<{
    id: AppView;
    label: string;
    value: string;
    sub: string;
    icon: React.ComponentType<{ className?: string }>;
    accentClass: string;
  }> = [
    {
      id: "employees",
      label: bn ? "আজকের টিম" : "Team On Floor",
      value: `${presentToday} / ${activeEmployees.length}`,
      sub: bn
        ? `${awayToday} ছুটিতে/অনুপস্থিত`
        : `${awayToday} away · ${state.employees.length} total`,
      icon: Users,
      accentClass: "text-slate-900",
    },
    {
      id: "sales",
      label: bn ? "POS বিক্রয়" : "POS Revenue",
      value: formatCurrency(salesTotal, state.currency),
      sub: bn
        ? `${completedSales.length} ইনভয়েস · ${activeOrders} অর্ডার`
        : `${completedSales.length} invoices · ${activeOrders} open orders`,
      icon: ShoppingBag,
      accentClass: "text-emerald-700",
    },
    {
      id: "inventory",
      label: bn ? "মজুদ পণ্য" : "Stock On Hand",
      value: `${totalUnits.toLocaleString()} ${bn ? "পিস" : "pcs"}`,
      sub: bn
        ? `${state.inventory.length} SKU · ${lowStockCount} সতর্কতা`
        : `${state.inventory.length} SKUs · ${lowStockCount} alerts`,
      icon: Package,
      accentClass: lowStockCount > 0 ? "text-amber-700" : "text-slate-900",
    },
    {
      id: "expenses",
      label: bn ? "মাসিক ব্যয় ও বেতন" : "Monthly Outflow",
      value: formatCurrency(totalOutflow, state.currency),
      sub: bn
        ? `বেতন ${formatCurrency(payrollNet, state.currency)} + খরচ ${formatCurrency(expensesTotal, state.currency)}`
        : `Pay ${formatCurrency(payrollNet, state.currency)} · Exp ${formatCurrency(expensesTotal, state.currency)}`,
      icon: Receipt,
      accentClass: "text-slate-900",
    },
  ];

  return (
    <section
      aria-label={bn ? "লাইভ শপ ড্যাশবোর্ড" : "Live shop dashboard"}
      className="no-print apple-surface rounded-2xl overflow-hidden"
    >
      <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/70">
        <div className="flex items-center gap-2 min-w-0 text-xs">
          <span className="font-semibold text-slate-800 whitespace-nowrap">
            {bn ? "লাইভ ড্যাশবোর্ড" : "Live Dashboard"}
          </span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="text-slate-500 truncate">
            {state.shopName} · {state.currentPeriod}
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
                className={`text-left px-3.5 sm:px-4 py-3.5 transition-colors apple-press cursor-pointer min-w-0 ${
                  isCurrent ? "bg-slate-50" : "bg-white hover:bg-slate-50/80"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-slate-500 truncate">
                    {tile.label}
                  </span>
                  <Icon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </div>
                <div className={`mt-1 text-base sm:text-lg font-semibold font-mono tabular-nums truncate ${tile.accentClass}`}>
                  {tile.value}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 truncate tabular-nums">
                  {tile.sub}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
