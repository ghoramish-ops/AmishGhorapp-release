/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from "react";
import {
  Bot,
  DatabaseBackup,
  LayoutDashboard,
  Menu,
  Package,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Upload,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  AppView,
  AssistantSettings,
  AttendanceStatus,
  ChatMessage,
  Employee,
  GarmentItem,
  PayrollRecord,
  PayrollStatus,
  ProposedAgentAction,
  PurchaseOrder,
  ShopState,
  StockMovementType,
  Supplier,
} from "./types";
import { I18nContext, Language, TRANSLATIONS } from "./i18n/translations";
import {
  clearChatHistoryStorage,
  computePayrollEntry,
  downloadTextFile,
  formatCurrency,
  loadAssistantSettings,
  loadChatHistory,
  loadLanguage,
  loadShopState,
  resetShopState,
  saveAssistantSettings,
  saveChatHistory,
  saveLanguage,
  saveShopState,
} from "./utils/storage";
import { buildStandaloneAssistantHtml } from "./utils/exportStandaloneHtml";
import { OllamaConnectionResult, testOllamaConnection } from "./utils/assistantEngine";

import { OverviewView } from "./components/OverviewView";
import { EmployeesView } from "./components/EmployeesView";
import { PayrollView } from "./components/PayrollView";
import { InventoryView } from "./components/InventoryView";
import { AgentView } from "./components/AgentView";

export default function App() {
  const [state, setState] = useState<ShopState>(() => loadShopState());
  const [lang, setLangState] = useState<Language>(() => loadLanguage());
  const [activeView, setActiveView] = useState<AppView>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [showAddEmployee, setShowAddEmployee] = useState(false);
  const [showAddGarment, setShowAddGarment] = useState(false);
  const [adjustingGarment, setAdjustingGarment] = useState<GarmentItem | null>(null);
  const [showQuickSale, setShowQuickSale] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>(() => loadChatHistory());
  const [assistantSettings, setAssistantSettings] = useState<AssistantSettings>(() =>
    loadAssistantSettings()
  );
  const [toast, setToast] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const t = TRANSLATIONS[lang];

  const setLang = (next: Language) => {
    setLangState(next);
    saveLanguage(next);
    document.documentElement.lang = next;
  };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    saveShopState(state);
  }, [state]);

  useEffect(() => {
    saveChatHistory(messages);
  }, [messages]);

  useEffect(() => {
    saveAssistantSettings(assistantSettings);
  }, [assistantSettings]);

  const showToast = (text: string) => {
    setToast(text);
    window.setTimeout(() => {
      setToast((curr) => (curr === text ? null : curr));
    }, 3000);
  };

  const navItems: Array<{
    id: AppView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "overview", label: t.nav.overview, icon: LayoutDashboard },
    { id: "employees", label: t.nav.employees, icon: Users },
    { id: "payroll", label: t.nav.payroll, icon: Wallet },
    { id: "inventory", label: t.nav.inventory, icon: Package },
    ...(assistantSettings.enabled
      ? [{ id: "agent" as AppView, label: t.nav.agent, icon: Bot }]
      : []),
  ];

  // Employee Handlers
  const handleSaveEmployee = (emp: Employee, isNew: boolean) => {
    setState((prev) => {
      const employees = isNew
        ? [...prev.employees, emp]
        : prev.employees.map((e) => (e.id === emp.id ? emp : e));

      const periodId = `pay-${prev.currentPeriod.toLowerCase().replace(/\s+/g, "-")}-${emp.id}`;
      const existingPay = prev.payroll.find(
        (p) => p.employeeId === emp.id && p.period === prev.currentPeriod
      );
      let payroll = prev.payroll;
      if (isNew) {
        payroll = [...prev.payroll, computePayrollEntry(emp, prev.currentPeriod)];
      } else if (existingPay && existingPay.status !== "Paid") {
        payroll = prev.payroll.map((p) =>
          p.id === existingPay.id ? computePayrollEntry(emp, prev.currentPeriod, p) : p
        );
      } else if (!existingPay) {
        payroll = [
          ...prev.payroll,
          { ...computePayrollEntry(emp, prev.currentPeriod), id: periodId },
        ];
      }
      return { ...prev, employees, payroll };
    });
    showToast(isNew ? `${t.toasts.addedEmp}: ${emp.name}` : `${t.toasts.updatedEmp}: ${emp.name}`);
  };

  const handleDeleteEmployee = (id: string) => {
    const target = state.employees.find((e) => e.id === id);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      employees: prev.employees.filter((e) => e.id !== id),
    }));
    showToast(`${t.toasts.removedEmp}: ${target.name}`);
  };

  const handleUpdateAttendance = (id: string, status: AttendanceStatus) => {
    setState((prev) => ({
      ...prev,
      employees: prev.employees.map((e) =>
        e.id === id ? { ...e, attendanceToday: status } : e
      ),
    }));
  };

  const handleMarkAllPresent = () => {
    setState((prev) => ({
      ...prev,
      employees: prev.employees.map((e) =>
        e.status === "Active" ? { ...e, attendanceToday: "Present" } : e
      ),
    }));
    showToast(t.toasts.markedPresent);
  };

  const handleUpdateWorkStats = (id: string, days: number, hours: number, sales: number) => {
    setState((prev) => ({
      ...prev,
      employees: prev.employees.map((e) =>
        e.id === id
          ? { ...e, daysWorkedMonth: days, hoursWorkedMonth: hours, monthlySales: sales }
          : e
      ),
    }));
  };

  // Payroll Handlers
  const handleRecalculatePeriod = (period: string) => {
    setState((prev) => {
      const updated = [...prev.payroll];
      for (const emp of prev.employees) {
        const idx = updated.findIndex(
          (p) => p.employeeId === emp.id && p.period === period
        );
        if (idx >= 0) {
          if (updated[idx].status !== "Paid") {
            updated[idx] = computePayrollEntry(emp, period, updated[idx]);
          }
        } else {
          updated.push(computePayrollEntry(emp, period));
        }
      }
      return { ...prev, payroll: updated };
    });
    showToast(t.toasts.syncedPayroll);
  };

  const handleUpdatePayrollRecord = (
    id: string,
    updates: Partial<Pick<PayrollRecord, "overtimeHours" | "bonus" | "deductions" | "status">>
  ) => {
    setState((prev) => ({
      ...prev,
      payroll: prev.payroll.map((rec) => {
        if (rec.id !== id) return rec;
        const emp = prev.employees.find((e) => e.id === rec.employeeId);
        const overtimeHours =
          updates.overtimeHours !== undefined ? updates.overtimeHours : rec.overtimeHours;
        const hourlyEq = emp
          ? emp.payType === "hourly"
            ? emp.baseRate
            : emp.baseRate / 200
          : 20;
        const overtimePay = Number((overtimeHours * hourlyEq * 1.5).toFixed(2));
        const bonus = updates.bonus !== undefined ? updates.bonus : rec.bonus;
        const deductions =
          updates.deductions !== undefined ? updates.deductions : rec.deductions;
        const status = updates.status || rec.status;
        const netPay = Number(
          (rec.basePay + overtimePay + rec.commission + bonus - deductions).toFixed(2)
        );
        return {
          ...rec,
          overtimeHours,
          overtimePay,
          bonus,
          deductions,
          netPay,
          status,
          paidAt:
            status === "Paid"
              ? rec.paidAt || new Date().toISOString().slice(0, 10)
              : undefined,
        };
      }),
    }));
  };

  const handleBulkPayrollStatus = (period: string, status: PayrollStatus) => {
    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      payroll: prev.payroll.map((rec) => {
        if (rec.period !== period) return rec;
        if (status === "Approved" && rec.status === "Paid") return rec;
        return {
          ...rec,
          status,
          paidAt: status === "Paid" ? rec.paidAt || today : rec.paidAt,
        };
      }),
    }));
    showToast(t.toasts.markedPayroll);
  };

  // Inventory & PO Handlers
  const handleSaveGarment = (item: GarmentItem, isNew: boolean) => {
    setState((prev) => ({
      ...prev,
      inventory: isNew
        ? [item, ...prev.inventory]
        : prev.inventory.map((g) => (g.id === item.id ? item : g)),
    }));
    showToast(isNew ? `${t.toasts.addedGarment}: ${item.sku}` : `${t.toasts.updatedGarment}: ${item.sku}`);
  };

  const handleDeleteGarment = (id: string) => {
    const target = state.inventory.find((g) => g.id === id);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      inventory: prev.inventory.filter((g) => g.id !== id),
    }));
    showToast(`${t.toasts.deletedGarment}: ${target.sku}`);
  };

  const handleAdjustStock = (
    garmentId: string,
    size: string,
    delta: number,
    type: StockMovementType,
    note: string
  ) => {
    setState((prev) => {
      const target = prev.inventory.find((g) => g.id === garmentId);
      if (!target) return prev;
      const current = target.sizes[size] ?? 0;
      const nextQty = Math.max(0, current + delta);
      const actualDelta = nextQty - current;

      const inventory = prev.inventory.map((g) =>
        g.id === garmentId
          ? {
              ...g,
              sizes: { ...g.sizes, [size]: nextQty },
              updatedAt: new Date().toISOString(),
            }
          : g
      );

      const movement = {
        id: `mov-${Date.now()}`,
        garmentId,
        sku: target.sku,
        garmentName: target.name,
        size,
        type,
        delta: actualDelta,
        balanceAfter: nextQty,
        note,
        createdAt: new Date().toISOString(),
      };

      return { ...prev, inventory, movements: [movement, ...prev.movements] };
    });
    showToast(type === "Sale" ? t.toasts.saleRecorded : `${t.toasts.stockUpdated} (${size})`);
  };

  const handleCreatePO = (po: Omit<PurchaseOrder, "id" | "poNumber" | "createdAt">) => {
    const num = 120 + state.purchaseOrders.length;
    const newPO: PurchaseOrder = {
      ...po,
      id: `po-${Date.now()}`,
      poNumber: `PO-2026-${num}`,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      purchaseOrders: [newPO, ...prev.purchaseOrders],
    }));
    showToast(`${t.toasts.poCreated}: ${newPO.poNumber}`);
  };

  const handleReceivePO = (poId: string) => {
    const po = state.purchaseOrders.find((p) => p.id === poId);
    if (!po || po.status === "Received") return;
    setState((prev) => {
      const target = prev.inventory.find((g) => g.id === po.garmentId);
      const current = target?.sizes[po.size] ?? 0;
      const nextQty = current + po.quantity;
      return {
        ...prev,
        purchaseOrders: prev.purchaseOrders.map((p) =>
          p.id === poId
            ? { ...p, status: "Received", receivedAt: new Date().toISOString() }
            : p
        ),
        inventory: prev.inventory.map((g) =>
          g.id === po.garmentId
            ? {
                ...g,
                sizes: { ...g.sizes, [po.size]: nextQty },
                updatedAt: new Date().toISOString(),
              }
            : g
        ),
        movements: target
          ? [
              {
                id: `mov-${Date.now()}`,
                garmentId: target.id,
                sku: target.sku,
                garmentName: target.name,
                size: po.size,
                type: "Restock",
                delta: po.quantity,
                balanceAfter: nextQty,
                note: `Received ${po.poNumber} from ${po.supplierName}`,
                createdAt: new Date().toISOString(),
              },
              ...prev.movements,
            ]
          : prev.movements,
      };
    });
    showToast(`${t.toasts.poReceived} (${po.poNumber})`);
  };

  const handleDeletePO = (poId: string) => {
    setState((prev) => ({
      ...prev,
      purchaseOrders: prev.purchaseOrders.filter((p) => p.id !== poId),
    }));
    showToast(t.toasts.poRemoved);
  };

  const handleSaveSupplier = (supplier: Supplier) => {
    setState((prev) => ({
      ...prev,
      suppliers: [supplier, ...prev.suppliers],
    }));
    showToast(lang === "bn" ? `সাপ্লায়ার যুক্ত হয়েছে: ${supplier.name}` : `Added supplier: ${supplier.name}`);
  };

  // Assistant Action Execution (Confirmation Required)
  const handleApplyAgentAction = (messageId: string, action: ProposedAgentAction) => {
    if (action.applied || action.dismissed) return;
    const p = action.payload;

    if (action.type === "adjust_stock") {
      const delta = Number(p.delta) || 0;
      handleAdjustStock(
        String(p.garmentId || ""),
        String(p.size || "Free"),
        delta,
        delta >= 0 ? "Restock" : "Sale",
        String(p.reason || "Applied via Offline Business Assistant")
      );
    } else if (action.type === "create_purchase_order") {
      const qty = Math.max(1, Math.round(Number(p.quantity) || 10));
      const unitCost = Math.max(0, Number(p.unitCost) || 0);
      handleCreatePO({
        supplierId: String(p.supplierId || ""),
        supplierName: String(p.supplierName || ""),
        garmentId: String(p.garmentId || ""),
        sku: String(p.sku || ""),
        garmentName: String(p.garmentName || ""),
        size: String(p.size || "Free"),
        quantity: qty,
        unitCost,
        totalCost: Number((qty * unitCost).toFixed(2)),
        status: "Draft",
        notes: String(p.notes || "Drafted by Offline Business Assistant"),
      });
    } else if (action.type === "apply_payroll_bonus") {
      const empId = String(p.employeeId || "");
      const period = String(p.period || state.currentPeriod);
      const bonusDelta = Number(p.bonusDelta) || 0;
      const deductionDelta = Number(p.deductionDelta) || 0;
      const existing = state.payroll.find(
        (r) => r.employeeId === empId && r.period === period
      );
      if (existing) {
        handleUpdatePayrollRecord(existing.id, {
          bonus: Math.max(0, existing.bonus + bonusDelta),
          deductions: Math.max(0, existing.deductions + deductionDelta),
        });
        showToast(`${t.toasts.markedPayroll}: ${existing.employeeName}`);
      }
    } else if (action.type === "update_attendance") {
      const empId = String(p.employeeId || "");
      const status = (p.status as AttendanceStatus) || "Present";
      if (empId) {
        handleUpdateAttendance(empId, status);
        showToast(`${t.employees.colTodayAtt}: ${String(p.employeeName || "")} (${status})`);
      }
    }

    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? {
              ...m,
              proposedActions: m.proposedActions?.map((a) =>
                a.id === action.id ? { ...a, applied: true } : a
              ),
            }
          : m
      )
    );
  };

  const handleDismissAgentAction = (messageId: string, actionId: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? {
              ...m,
              proposedActions: m.proposedActions?.map((a) =>
                a.id === actionId ? { ...a, dismissed: true } : a
              ),
            }
          : m
      )
    );
  };

  const handleDownloadStandaloneHtml = () => {
    const html = buildStandaloneAssistantHtml(state, lang, assistantSettings);
    downloadTextFile(
      `amishghor-offline-assistant-${new Date().toISOString().slice(0, 10)}.html`,
      html,
      "text/html;charset=utf-8"
    );
    showToast(t.toasts.exportedHtml);
  };

  // Backup / Export / Reset
  const handleBackupJson = () => {
    downloadTextFile(
      `amishghor-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(state, null, 2),
      "application/json"
    );
    showToast(t.toasts.savedBackup);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "")) as ShopState;
        if (Array.isArray(parsed.employees) && Array.isArray(parsed.inventory)) {
          setState(parsed);
          showToast(t.toasts.restoredBackup);
        }
      } catch {
        showToast(t.toasts.invalidBackup);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleConfirmResetDemo = () => {
    const fresh = resetShopState();
    setState(fresh);
    setMessages([]);
    clearChatHistoryStorage();
    setShowResetConfirm(false);
    showToast(t.toasts.resetSample);
  };

  const currentNavLabel = navItems.find((n) => n.id === activeView)?.label || t.nav.overview;

  const renderPrimaryHeaderAction = () => {
    if (activeView === "employees") {
      return (
        <button
          type="button"
          onClick={() => setShowAddEmployee(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          {t.header.addEmployee}
        </button>
      );
    }
    if (activeView === "inventory") {
      return (
        <button
          type="button"
          onClick={() => setShowAddGarment(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          {t.header.addGarment}
        </button>
      );
    }
    if (activeView === "payroll") {
      return (
        <button
          type="button"
          onClick={() => handleRecalculatePeriod(state.currentPeriod)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {t.header.runPayrollSync}
        </button>
      );
    }
    return null;
  };

  return (
    <I18nContext.Provider value={{ lang, setLang, t }}>
      <div className="min-h-screen bg-[#F6F7F9] flex text-slate-900">
        {/* Mobile Sidebar Backdrop */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-30 bg-slate-900/35 lg:hidden no-print"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        {/* Left Workspace Sidebar */}
        <aside
          className={`no-print fixed lg:sticky top-0 left-0 z-40 h-screen w-60 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-200 ${
            mobileMenuOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
          }`}
        >
          <div>
            <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setActiveView("overview");
                  setMobileMenuOpen(false);
                }}
                className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.brandName}
              </button>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label={t.sidebar.closeNav}
                className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <nav className="p-3 space-y-1" aria-label="Primary navigation">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveView(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? "bg-[#1E3A5F] text-white"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Shop Settings & Local Storage Backup Controls */}
          <div className="p-4 border-t border-slate-200 space-y-2.5">
            <button
              type="button"
              onClick={() => {
                setShowSettings(true);
                setMobileMenuOpen(false);
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {t.sidebar.shopSettings}
            </button>

            <div className="text-[11px] font-medium text-slate-400 px-1 pt-1">
              {t.sidebar.backupHeading}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleBackupJson}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
              >
                <DatabaseBackup className="w-3.5 h-3.5" />
                {t.sidebar.save}
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                {t.sidebar.load}
              </button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportJson}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => setShowResetConfirm(true)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-500 hover:text-slate-800 hover:bg-slate-50 rounded-md cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              {t.sidebar.resetSample}
            </button>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 flex flex-col">
          <header className="no-print sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label={t.sidebar.openNav}
                className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="text-slate-400 hidden sm:inline truncate">
                  {state.shopName}
                </span>
                <span className="text-slate-300 hidden sm:inline">/</span>
                <h1 className="font-semibold text-slate-900 whitespace-nowrap shrink-0">
                  {currentNavLabel}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={lang === "bn"}
                  onChange={(e) => setLang(e.target.checked ? "bn" : "en")}
                  className="w-3.5 h-3.5 accent-[#1E3A5F] rounded cursor-pointer"
                />
                <span>বাংলা</span>
              </label>

              {renderPrimaryHeaderAction()}
            </div>
          </header>

          <main className="flex-1 p-4 lg:p-8 max-w-[1360px] w-full mx-auto">
            {activeView === "overview" && (
              <OverviewView
                state={state}
                assistantEnabled={assistantSettings.enabled}
                onNavigate={setActiveView}
                onOpenQuickSale={() => setShowQuickSale(true)}
                onQuickRestock={(item) => {
                  setAdjustingGarment(item);
                  setActiveView("inventory");
                }}
              />
            )}

            {activeView === "employees" && (
              <EmployeesView
                employees={state.employees}
                currency={state.currency}
                showAddModal={showAddEmployee}
                onCloseAddModal={() => setShowAddEmployee(false)}
                onOpenAddModal={() => setShowAddEmployee(true)}
                onSaveEmployee={handleSaveEmployee}
                onDeleteEmployee={handleDeleteEmployee}
                onUpdateAttendance={handleUpdateAttendance}
                onMarkAllPresent={handleMarkAllPresent}
                onUpdateWorkStats={handleUpdateWorkStats}
              />
            )}

            {activeView === "payroll" && (
              <PayrollView
                shopName={state.shopName}
                location={state.location}
                currency={state.currency}
                currentPeriod={state.currentPeriod}
                employees={state.employees}
                payroll={state.payroll}
                onChangePeriod={(period) =>
                  setState((prev) => ({ ...prev, currentPeriod: period }))
                }
                onRecalculatePeriod={handleRecalculatePeriod}
                onUpdateRecord={handleUpdatePayrollRecord}
                onBulkStatus={handleBulkPayrollStatus}
              />
            )}

            {activeView === "inventory" && (
              <InventoryView
                currency={state.currency}
                inventory={state.inventory}
                movements={state.movements}
                suppliers={state.suppliers}
                purchaseOrders={state.purchaseOrders}
                showAddModal={showAddGarment}
                adjustingTarget={adjustingGarment}
                onOpenAddModal={() => setShowAddGarment(true)}
                onCloseAddModal={() => setShowAddGarment(false)}
                onSetAdjustingTarget={setAdjustingGarment}
                onSaveGarment={handleSaveGarment}
                onDeleteGarment={handleDeleteGarment}
                onAdjustStock={handleAdjustStock}
                onCreatePO={handleCreatePO}
                onReceivePO={handleReceivePO}
                onDeletePO={handleDeletePO}
                onSaveSupplier={handleSaveSupplier}
              />
            )}

            {activeView === "agent" && (
              <AgentView
                state={state}
                messages={messages}
                assistantSettings={assistantSettings}
                onUpdateAssistantSettings={(next) => {
                  setAssistantSettings(next);
                  showToast(t.toasts.savedSettings);
                }}
                onAddMessage={(msg) => setMessages((prev) => [...prev, msg])}
                onApplyAction={handleApplyAgentAction}
                onDismissAction={handleDismissAgentAction}
                onClearChat={() => {
                  setMessages([]);
                  clearChatHistoryStorage();
                }}
                onDownloadStandaloneHtml={handleDownloadStandaloneHtml}
              />
            )}
          </main>
        </div>

        {/* Quick Floor Sale Modal */}
        {showQuickSale && (
          <QuickSaleModal
            inventory={state.inventory}
            currency={state.currency}
            onClose={() => setShowQuickSale(false)}
            onSubmit={(garmentId, size, qty, note) => {
              handleAdjustStock(garmentId, size, -qty, "Sale", note);
              setShowQuickSale(false);
            }}
          />
        )}

        {/* Shop Settings Modal */}
        {showSettings && (
          <ShopSettingsModal
            state={state}
            assistantSettings={assistantSettings}
            onClose={() => setShowSettings(false)}
            onSave={(updates, nextAssistant) => {
              setState((prev) => ({ ...prev, ...updates }));
              setAssistantSettings(nextAssistant);
              if (!nextAssistant.enabled && activeView === "agent") {
                setActiveView("overview");
              }
              setShowSettings(false);
              showToast(t.toasts.savedSettings);
            }}
          />
        )}

        {/* Safe Reset Confirmation Modal */}
        {showResetConfirm && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-xl w-full max-w-sm p-6 shadow-xl space-y-4">
              <h3 className="text-base font-semibold text-slate-900">
                {t.settings.resetConfirmTitle}
              </h3>
              <p className="text-sm text-slate-600">{t.settings.resetConfirmBody}</p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowResetConfirm(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  {t.employees.cancel}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmResetDemo}
                  className="px-4 py-2 text-xs font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 cursor-pointer"
                >
                  {t.settings.resetConfirmBtn}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Subtle Transient Toast */}
        {toast && (
          <div
            role="status"
            className="no-print fixed bottom-5 right-5 z-50 px-4 py-2.5 text-xs font-medium text-white bg-slate-900 rounded-lg shadow-lg"
          >
            {toast}
          </div>
        )}
      </div>
    </I18nContext.Provider>
  );
}

function QuickSaleModal({
  inventory,
  currency,
  onClose,
  onSubmit,
}: {
  inventory: GarmentItem[];
  currency: string;
  onClose: () => void;
  onSubmit: (garmentId: string, size: string, qty: number, note: string) => void;
}) {
  const t = TRANSLATIONS[loadLanguage()];
  const [garmentId, setGarmentId] = useState(inventory[0]?.id || "");
  const garment = inventory.find((g) => g.id === garmentId) || inventory[0];
  const [size, setSize] = useState(Object.keys(garment?.sizes || { Free: 0 })[0] || "Free");
  const [qty, setQty] = useState("1");
  const [note, setNote] = useState("");

  const handleGarmentChange = (id: string) => {
    setGarmentId(id);
    const next = inventory.find((g) => g.id === id);
    if (next) {
      setSize(Object.keys(next.sizes)[0] || "Free");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!garment) return;
    const count = Math.max(1, Math.round(Number(qty) || 1));
    onSubmit(garment.id, size, count, note.trim() || "Counter floor sale");
  };

  const avail = garment?.sizes[size] ?? 0;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              {t.inventory.quickSaleTitle}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">{t.inventory.quickSaleSub}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.payroll.close}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.inventory.garmentSkuLabel}
            </label>
            <select
              value={garmentId}
              onChange={(e) => handleGarmentChange(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
            >
              {inventory.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.sku} — {g.name} ({formatCurrency(g.retailPrice, currency)})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.inventory.sizeLabel}
              </label>
              <select
                value={size}
                onChange={(e) => setSize(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              >
                {Object.keys(garment?.sizes || { Free: 0 }).map((s) => (
                  <option key={s} value={s}>
                    {s} ({garment?.sizes[s] ?? 0})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.inventory.quantityLabel}
              </label>
              <input
                type="number"
                min={1}
                max={Math.max(1, avail)}
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.inventory.noteLabel}
            </label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.inventory.notePlaceholder}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
            />
          </div>

          <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              {t.employees.cancel}
            </button>
            <button
              type="submit"
              disabled={avail <= 0}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] disabled:opacity-50 cursor-pointer"
            >
              {t.inventory.confirmSale}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ShopSettingsModal({
  state,
  assistantSettings,
  onClose,
  onSave,
}: {
  state: ShopState;
  assistantSettings: AssistantSettings;
  onClose: () => void;
  onSave: (updates: Partial<ShopState>, nextAssistant: AssistantSettings) => void;
}) {
  const t = TRANSLATIONS[loadLanguage()];
  const [shopName, setShopName] = useState(state.shopName);
  const [location, setLocation] = useState(state.location);
  const [currency, setCurrency] = useState(state.currency);
  const [currentPeriod, setCurrentPeriod] = useState(state.currentPeriod);

  const [enabled, setEnabled] = useState(assistantSettings.enabled);
  const [ollamaEnabled, setOllamaEnabled] = useState(assistantSettings.ollamaEnabled);
  const [ollamaUrl, setOllamaUrl] = useState(assistantSettings.ollamaUrl);
  const [ollamaModel, setOllamaModel] = useState(assistantSettings.ollamaModel);
  const [testingOllama, setTestingOllama] = useState(false);
  const [ollamaResult, setOllamaResult] = useState<OllamaConnectionResult | null>(null);

  const handleTest = async () => {
    setTestingOllama(true);
    setOllamaResult(null);
    const res = await testOllamaConnection(ollamaUrl);
    setOllamaResult(res);
    setTestingOllama(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(
      {
        shopName: shopName.trim() || state.shopName,
        location: location.trim() || state.location,
        currency,
        currentPeriod: currentPeriod.trim() || state.currentPeriod,
      },
      {
        enabled,
        ollamaEnabled,
        ollamaUrl: ollamaUrl.trim().replace(/\/+$/, "") || "http://localhost:11434",
        ollamaModel: ollamaModel.trim() || "llama3.2",
      }
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">{t.settings.title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.payroll.close}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.settings.shopName}
            </label>
            <input
              required
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.settings.location}
            </label>
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.settings.currency}
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              >
                <option value="USD">USD ($)</option>
                <option value="BDT">BDT (৳)</option>
                <option value="INR">INR (₹)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.settings.period}
              </label>
              <input
                value={currentPeriod}
                onChange={(e) => setCurrentPeriod(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-3">
            <h4 className="text-xs font-semibold text-slate-800">
              {t.settings.assistantSectionTitle}
            </h4>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#1E3A5F] rounded cursor-pointer"
              />
              <span>{t.settings.assistantEnabled}</span>
            </label>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={ollamaEnabled}
                onChange={(e) => setOllamaEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#1E3A5F] rounded cursor-pointer"
              />
              <span>{t.settings.ollamaEnabled}</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {t.settings.ollamaUrl}
                </label>
                <input
                  value={ollamaUrl}
                  onChange={(e) => setOllamaUrl(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {t.settings.ollamaModel}
                </label>
                <input
                  value={ollamaModel}
                  onChange={(e) => setOllamaModel(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={testingOllama}
                onClick={() => void handleTest()}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md cursor-pointer disabled:opacity-60"
              >
                {testingOllama ? t.settings.testingConnection : t.settings.testConnection}
              </button>
              {ollamaResult && (
                <span
                  className={`text-xs font-medium ${
                    ollamaResult.ok ? "text-emerald-700" : "text-amber-700"
                  }`}
                >
                  {ollamaResult.ok
                    ? `${t.settings.ollamaConnected}: ${
                        ollamaResult.models.slice(0, 3).join(", ") || "0 models"
                      }`
                    : ollamaResult.error || t.settings.ollamaFailed}
                </span>
              )}
            </div>
          </div>

          <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              {t.employees.cancel}
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] cursor-pointer"
            >
              {t.settings.saveSettings}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
