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
  Receipt,
  RotateCcw,
  Ruler,
  Search,
  ShoppingCart,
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
  Customer,
  Employee,
  ExpenseRecord,
  GarmentItem,
  PayrollRecord,
  PayrollStatus,
  ProposedAgentAction,
  PurchaseOrder,
  ShopState,
  StockMovementType,
  Supplier,
} from "./types";
import { I18nContext, Language, TRANSLATIONS, useI18n } from "./i18n/translations";
import {
  clearChatHistoryStorage,
  computePayrollEntry,
  downloadTextFile,
  formatCurrency,
  loadAssistantSettings,
  loadChatHistory,
  loadLanguage,
  loadShopState,
  parseShopStateBackup,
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
import { SalesView } from "./components/SalesView";
import { ExpensesView } from "./components/ExpensesView";
import { CustomersView } from "./components/CustomersView";
import { PageDashboardStrip } from "./components/PageDashboardStrip";
import { CommandPalette } from "./components/CommandPalette";

export default function App() {
  const [state, setState] = useState<ShopState>(() => loadShopState());
  const [lang, setLangState] = useState<Language>(() => loadLanguage());
  const [activeView, setActiveView] = useState<AppView>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; }, [state]);

  const [showAddEmployee, setShowAddEmployee] = useState(false);
  const [showAddGarment, setShowAddGarment] = useState(false);
  const [adjustingGarment, setAdjustingGarment] = useState<GarmentItem | null>(null);
  const [showQuickSale, setShowQuickSale] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [dashboardCollapsed, setDashboardCollapsed] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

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
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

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
    { id: "sales", label: t.nav.sales, icon: ShoppingCart },
    { id: "expenses", label: t.nav.expenses, icon: Receipt },
    { id: "customers", label: t.nav.customers, icon: Ruler },
    ...(assistantSettings.enabled
      ? [{ id: "agent" as AppView, label: t.nav.agent, icon: Bot }]
      : []),
  ];

  // Employee Handlers
  const handleSaveEmployee = (emp: Employee, isNew: boolean): boolean => {
    const normalized: Employee = {
      ...emp,
      code: emp.code.trim(),
      name: emp.name.trim(),
      role: emp.role.trim() || emp.role,
      daysWorkedMonth: Math.max(0, Math.min(31, Math.round(Number(emp.daysWorkedMonth) || 0))),
      hoursWorkedMonth: Math.max(0, Math.min(400, Math.round(Number(emp.hoursWorkedMonth) || 0))),
      monthlySales: Math.max(0, Number(emp.monthlySales) || 0),
      baseRate: Math.max(0, Number(emp.baseRate) || 0),
      commissionRate: Math.max(0, Math.min(100, Number(emp.commissionRate) || 0)),
      leaveBalanceDays: Math.max(0, Math.min(365, Math.round(Number(emp.leaveBalanceDays ?? 0) || 0))),
      leaveTakenDays: Math.max(0, Math.min(365, Math.round(Number(emp.leaveTakenDays ?? 0) || 0))),
      attendanceToday:
        emp.status === "On Leave"
          ? "Leave"
          : emp.status === "Inactive" && (emp.attendanceToday === "Present" || emp.attendanceToday === "Half Day")
            ? "Absent"
            : emp.attendanceToday,
    };

    const duplicateCode = state.employees.some(
      (e) => e.id !== normalized.id && e.code.trim().toLowerCase() === normalized.code.toLowerCase()
    );
    if (duplicateCode) {
      showToast(lang === "bn" ? "কর্মচারী কোড আগে থেকেই আছে" : "Employee code already exists");
      return false;
    }

    setState((prev) => {
      const duplicateCodeInPrev = prev.employees.some(
        (e) => e.id !== normalized.id && e.code.trim().toLowerCase() === normalized.code.toLowerCase()
      );
      if (duplicateCodeInPrev) return prev;
      const duplicateId = isNew && prev.employees.some((e) => e.id === normalized.id);
      const safeEmp = duplicateId ? { ...normalized, id: `emp-${Date.now()}` } : normalized;

      const employees = isNew
        ? [...prev.employees, safeEmp]
        : prev.employees.map((e) => (e.id === safeEmp.id ? safeEmp : e));

      const periodId = `pay-${prev.currentPeriod.toLowerCase().replace(/\s+/g, "-")}-${safeEmp.id}`;
      const existingPay = prev.payroll.find(
        (p) => p.employeeId === safeEmp.id && p.period === prev.currentPeriod
      );
      let payroll = prev.payroll;
      if (isNew) {
        payroll = [...prev.payroll, computePayrollEntry(safeEmp, prev.currentPeriod)];
      } else if (existingPay && existingPay.status !== "Paid") {
        payroll = prev.payroll.map((p) =>
          p.id === existingPay.id ? computePayrollEntry(safeEmp, prev.currentPeriod, p) : p
        );
      } else if (existingPay && existingPay.status === "Paid") {
        // Preserve historical paid amounts/payment status; keep identity fields in sync.
        payroll = prev.payroll.map((p) =>
          p.employeeId === safeEmp.id
            ? { ...p, employeeName: safeEmp.name, role: safeEmp.role, department: safeEmp.department }
            : p
        );
      } else if (!existingPay) {
        payroll = [
          ...prev.payroll,
          { ...computePayrollEntry(safeEmp, prev.currentPeriod), id: periodId },
        ];
      }
      return { ...prev, employees, payroll };
    });
    showToast(isNew ? `${t.toasts.addedEmp}: ${normalized.name}` : `${t.toasts.updatedEmp}: ${normalized.name}`);
    return true;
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
      employees: prev.employees.map((e) => {
        if (e.id !== id) return e;
        if (e.status === "Inactive") return { ...e, attendanceToday: "Absent" };
        if (e.status === "On Leave") return { ...e, attendanceToday: "Leave" };
        return { ...e, attendanceToday: status };
      }),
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
    const safeDays = Math.max(0, Math.min(31, Math.round(Number(days) || 0)));
    const safeHours = Math.max(0, Math.min(400, Math.round(Number(hours) || 0)));
    const safeSales = Math.max(0, Number(sales) || 0);
    setState((prev) => ({
      ...prev,
      employees: prev.employees.map((e) =>
        e.id === id
          ? { ...e, daysWorkedMonth: safeDays, hoursWorkedMonth: safeHours, monthlySales: safeSales }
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
        const overtimeHours = Math.max(0, Math.min(200,
          updates.overtimeHours !== undefined ? Number(updates.overtimeHours) || 0 : rec.overtimeHours));
        const hourlyEq = emp
          ? emp.payType === "hourly"
            ? emp.baseRate
            : emp.baseRate / 200
          : 20;
        const overtimePay = Number((overtimeHours * hourlyEq * 1.5).toFixed(2));
        const bonus = Math.max(0, updates.bonus !== undefined ? Number(updates.bonus) || 0 : rec.bonus);
        const deductions = Math.max(0, updates.deductions !== undefined ? Number(updates.deductions) || 0 : rec.deductions);
        const status = updates.status || rec.status;
        const netPay = Number(
          Math.max(0, rec.basePay + overtimePay + rec.commission + bonus - deductions).toFixed(2)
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

  const handleReceivePO = (poId: string, qty?: number) => {
    const sourcePo = state.purchaseOrders.find((p) => p.id === poId);
    if (!sourcePo) return;
    if (sourcePo.status === "Received") return;
    const sourceRemaining = Math.max(0, sourcePo.quantity - (sourcePo.receivedQuantity || 0));
    if (sourceRemaining <= 0) {
      // Bad/inconsistent data: normalize status without adding stock.
      setState((prev) => ({
        ...prev,
        purchaseOrders: prev.purchaseOrders.map((p) =>
          p.id === poId && p.status !== "Received"
            ? { ...p, status: "Received", receivedQuantity: p.quantity, receivedAt: p.receivedAt || new Date().toISOString() }
            : p
        ),
      }));
      showToast(`${t.toasts.poReceived} (${sourcePo.poNumber})`);
      return;
    }
    const requested = Math.round(Number(qty ?? sourceRemaining));
    if (!Number.isFinite(requested) || requested <= 0) {
      showToast(lang === "bn" ? "গ্রহণের পরিমাণ সঠিক নয়" : "Invalid receive quantity");
      return;
    }
    if (requested > sourceRemaining) {
      showToast(lang === "bn" ? "অবশিষ্ট পরিমাণের বেশি গ্রহণ করা যাবে না" : "Cannot receive more than outstanding quantity");
      return;
    }
    const targetExists = state.inventory.some((g) => g.id === sourcePo.garmentId);
    if (!targetExists) {
      showToast(lang === "bn" ? "PO পণ্যের SKU ইনভেন্টরিতে নেই; গ্রহণ করা হয়নি" : "PO garment SKU not found in inventory; receipt not applied.");
      return;
    }

    setState((prev) => {
      const po = prev.purchaseOrders.find((p) => p.id === poId);
      if (!po || po.status === "Received") return prev;
      const remaining = Math.max(0, po.quantity - (po.receivedQuantity || 0));
      if (remaining <= 0) {
        return {
          ...prev,
          purchaseOrders: prev.purchaseOrders.map((p) =>
            p.id === poId ? { ...p, status: "Received", receivedQuantity: p.quantity, receivedAt: p.receivedAt || new Date().toISOString() } : p
          ),
        };
      }
      if (requested > remaining) return prev;
      const receiveQty = requested;
      const target = prev.inventory.find((g) => g.id === po.garmentId);
      if (!target) return prev; // avoid recording receipt with no stock target
      const current = target.sizes[po.size] ?? 0;
      const nextQty = current + receiveQty;
      const prevReceived = po.receivedQuantity || 0;
      const newReceived = Math.min(po.quantity, prevReceived + receiveQty);
      const fullyReceived = newReceived >= po.quantity;
      const now = new Date().toISOString();
      return {
        ...prev,
        purchaseOrders: prev.purchaseOrders.map((p) =>
          p.id === poId
            ? { ...p, status: fullyReceived ? "Received" : "Partially Received", receivedQuantity: newReceived, receivedAt: fullyReceived ? (p.receivedAt || now) : p.receivedAt }
            : p
        ),
        inventory: prev.inventory.map((g) =>
          g.id === po.garmentId
            ? {
                ...g,
                sizes: { ...g.sizes, [po.size]: nextQty },
                updatedAt: now,
              }
            : g
        ),
        movements: [
          {
            id: `mov-${Date.now()}`,
            garmentId: target.id,
            sku: target.sku,
            garmentName: target.name,
            size: po.size,
            type: "Restock",
            delta: receiveQty,
            balanceAfter: nextQty,
            note: `Received ${receiveQty}/${po.quantity} for ${po.poNumber} from ${po.supplierName}`,
            createdAt: now,
          },
          ...prev.movements,
        ],
      };
    });
    showToast(`${t.toasts.poReceived} (${sourcePo.poNumber})`);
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

  const handleRecordSale = (saleInput: { customerId?: string; customerName: string; paymentMethod: any; items: any[]; subtotal: number; discountAmount: number; total: number; note?: string; status?: any }): boolean => {
    if (!saleInput.items || saleInput.items.length === 0) return false;
    const now = new Date().toISOString();
    // Deterministic pre-check against latest known state; mutation below also validates against prev.
    const latest = stateRef.current;
    const canSell = saleInput.items.every((line) => {
      const target = latest.inventory.find((g) => g.id === line.garmentId);
      if (!target) return false;
      const requestedQty = Math.max(1, Math.round(Number(line.quantity) || 0));
      return (target.sizes[line.size] ?? 0) >= requestedQty;
    });
    if (!canSell) {
      showToast(lang === "bn" ? "পর্যাপ্ত স্টক নেই, বিক্রি হয়নি" : "Insufficient stock; sale not recorded");
      return false;
    }

    setState((prev) => {
      const invoiceNumber = `INV-${now.slice(0, 10).replace(/-/g, "")}-${String((prev.sales?.length || 0) + 1).padStart(4, "0")}`;
      let inventory = prev.inventory;
      const movements: any[] = [];
      const soldItems: any[] = [];
      // All-or-nothing: do not partially record a multi-item sale.
      const allSatisfied = saleInput.items.every((line) => {
        const target = inventory.find((g) => g.id === line.garmentId);
        if (!target) return false;
        const requestedQty = Math.max(1, Math.round(Number(line.quantity) || 0));
        return (target.sizes[line.size] ?? 0) >= requestedQty;
      });
      if (!allSatisfied) return prev;

      for (const line of saleInput.items) {
        const target = inventory.find((g) => g.id === line.garmentId);
        if (!target) return prev;
        const requestedQty = Math.max(1, Math.round(Number(line.quantity) || 0));
        const current = target.sizes[line.size] ?? 0;
        const soldQty = Math.min(current, requestedQty);
        if (soldQty !== requestedQty || soldQty <= 0) return prev;
        const nextQty = current - soldQty;
        inventory = inventory.map((g) =>
          g.id === line.garmentId
            ? { ...g, sizes: { ...g.sizes, [line.size]: nextQty }, updatedAt: now }
            : g
        );
        const unitPrice = Math.max(0, Number(line.unitPrice) || 0);
        soldItems.push({ ...line, quantity: soldQty, unitPrice, lineTotal: Number((soldQty * unitPrice).toFixed(2)) });
        movements.push({
          id: `mov-${Date.now()}-${line.sku}-${line.size}-${movements.length}`,
          garmentId: line.garmentId,
          sku: line.sku,
          garmentName: line.garmentName,
          size: line.size,
          type: "Sale",
          delta: -soldQty,
          balanceAfter: nextQty,
          note: `Sale ${invoiceNumber}${saleInput.note ? ` - ${saleInput.note}` : ""}`,
          createdAt: now,
        });
      }
      if (soldItems.length === 0 || soldItems.length !== saleInput.items.length) return prev;
      const subtotal = Number(soldItems.reduce((s, l) => s + l.lineTotal, 0).toFixed(2));
      const discountAmount = Math.max(0, Math.min(subtotal, Number(saleInput.discountAmount) || 0));
      const total = Number((subtotal - discountAmount).toFixed(2));
      const sale = { id: `sale-${Date.now()}`, invoiceNumber, createdAt: now, customerId: saleInput.customerId, customerName: saleInput.customerName, paymentMethod: saleInput.paymentMethod, status: "Completed" as const, items: soldItems, subtotal, discountAmount, total, note: saleInput.note };
      return { ...prev, inventory, movements: [...movements.reverse(), ...prev.movements], sales: [sale, ...(prev.sales || [])] };
    });
    showToast(lang === "bn" ? "বিক্রয় সম্পন্ন হয়েছে" : "Sale recorded");
    return true;
  };

  const handleReturnSale = (saleId: string) => {
    const targetSale = (state.sales || []).find((s) => s.id === saleId);
    if (!targetSale) return;
    if (targetSale.status !== "Completed") {
      showToast(lang === "bn" ? "এই বিক্রয় ইতোমধ্যে রিটার্ন/বাতিল হয়েছে" : "This sale is already returned/cancelled");
      return;
    }
    setState((prev) => {
      const sale = (prev.sales || []).find((s) => s.id === saleId);
      if (!sale || sale.status !== "Completed") return prev;
      const now = new Date().toISOString();
      let inventory = prev.inventory;
      const movements = [...prev.movements];
      for (const line of sale.items) {
        const target = inventory.find((g) => g.id === line.garmentId);
        const qty = Math.max(0, Math.round(Number(line.quantity) || 0));
        if (!target || qty <= 0) continue;
        const current = target.sizes[line.size] ?? 0;
        const nextQty = current + qty;
        inventory = inventory.map((g) => g.id === line.garmentId ? { ...g, sizes: { ...g.sizes, [line.size]: nextQty }, updatedAt: now } : g);
        movements.unshift({ id: `mov-${Date.now()}-ret-${line.sku}-${line.size}-${movements.length}`, garmentId: line.garmentId, sku: line.sku, garmentName: line.garmentName, size: line.size, type: "Return", delta: qty, balanceAfter: nextQty, note: `Return for ${sale.invoiceNumber}`, createdAt: now });
      }
      return { ...prev, inventory, movements, sales: (prev.sales || []).map((s) => s.id === saleId ? { ...s, status: "Returned" as const } : s) };
    });
    showToast(lang === "bn" ? "বিক্রয় রিটার্ন হয়েছে এবং স্টক ফেরত যোগ হয়েছে" : "Sale returned and stock restored");
  };

  const handleSaveCustomer = (input: Omit<Customer, "id" | "createdAt"> & { id?: string }) => {
    const now = new Date().toISOString();
    setState((prev) => {
      const customers = prev.customers || [];
      if (input.id) {
        return {
          ...prev,
          customers: customers.map((c) => (c.id === input.id ? { ...c, ...input } : c)),
        };
      }
      const nextCustomer: Customer = {
        id: `cust-${Date.now()}`,
        createdAt: now,
        name: input.name,
        phone: input.phone,
        email: input.email,
        address: input.address,
        notes: input.notes,
        measurements: input.measurements,
      };
      return { ...prev, customers: [nextCustomer, ...customers] };
    });
    showToast(lang === "bn" ? "গ্রাহক সংরক্ষিত" : "Customer saved");
  };

  const handleDeleteCustomer = (id: string) => {
    const target = (state.customers || []).find((c) => c.id === id);
    setState((prev) => ({
      ...prev,
      customers: (prev.customers || []).filter((c) => c.id !== id),
    }));
    if (target) {
      showToast(
        lang === "bn"
          ? `গ্রাহক মুছে ফেলা হয়েছে: ${target.name}`
          : `Removed customer: ${target.name}`
      );
    }
  };

  const handleSaveExpense = (expense: ExpenseRecord, isNew: boolean) => {
    setState((prev) => {
      const existing = prev.expenses || [];
      const next = isNew
        ? [expense, ...existing]
        : existing.map((e) => (e.id === expense.id ? expense : e));
      return { ...prev, expenses: next };
    });
    showToast(lang === "bn" ? "খরচের হিসাব সংরক্ষিত" : "Expense saved");
  };

  const handleDeleteExpense = (id: string) => {
    setState((prev) => ({
      ...prev,
      expenses: (prev.expenses || []).filter((e) => e.id !== id),
    }));
    showToast(lang === "bn" ? "খরচ মুছে ফেলা হয়েছে" : "Expense deleted");
  };

  const handleSaveOrder = (input: { customerId?: string; customerName: string; channel: "In-Store" | "Online"; status: any; items: any[]; total: number; note?: string }) => {
    const now = new Date().toISOString();
    setState((prev) => {
      const orderNumber = `ORD-${now.slice(0,10).replace(/-/g,"")}-${String((prev.orders?.length || 0) + 1).padStart(4,"0")}`;
      const order = { id: `ord-${Date.now()}`, orderNumber, createdAt: now, ...input };
      return { ...prev, orders: [order as any, ...(prev.orders || [])] };
    });
    showToast(lang === "bn" ? "অর্ডার সংরক্ষিত" : "Order saved");
  };

  const handleUpdateOrderStatus = (orderId: string, status: any) => {
    setState((prev) => ({ ...prev, orders: (prev.orders || []).map(o => o.id === orderId ? { ...o, status } : o) }));
  };

  // Assistant Action Execution (Confirmation Required)
  const handleApplyAgentAction = (messageId: string, action: ProposedAgentAction) => {
    if (action.applied || action.dismissed) return;
    const p = action.payload;
    let applied = false;

    if (action.type === "adjust_stock") {
      const delta = Number(p.delta) || 0;
      handleAdjustStock(
        String(p.garmentId || ""),
        String(p.size || "Free"),
        delta,
        delta >= 0 ? "Restock" : "Sale",
        String(p.reason || "Applied via Offline Business Assistant")
      );
      applied = true;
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
      applied = true;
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
        applied = true;
      } else {
        showToast(lang === "bn" ? "বেতন রেকর্ড পাওয়া যায়নি; কোনো পরিবর্তন হয়নি।" : "Payroll record not found; no changes applied.");
      }
    } else if (action.type === "update_attendance") {
      const empId = String(p.employeeId || "");
      const status = (p.status as AttendanceStatus) || "Present";
      if (empId) {
        handleUpdateAttendance(empId, status);
        showToast(`${t.employees.colTodayAtt}: ${String(p.employeeName || "")} (${status})`);
        applied = true;
      } else {
        showToast(lang === "bn" ? "কর্মচারী পাওয়া যায়নি; কোনো পরিবর্তন হয়নি।" : "Employee not found; no changes applied.");
      }
    }

    if (!applied) return;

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
      const parsed = parseShopStateBackup(String(reader.result || ""));
      if (parsed) {
        setState(parsed);
        showToast(t.toasts.restoredBackup);
      } else {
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
          aria-label={t.header.addEmployee}
          onClick={() => setShowAddEmployee(true)}
          className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs font-medium text-white bg-[#1E3A5F] rounded-xl hover:bg-[#162C49] apple-press whitespace-nowrap shrink-0 cursor-pointer max-w-[44px] sm:max-w-none"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline truncate">{t.header.addEmployee}</span>
        </button>
      );
    }
    if (activeView === "inventory") {
      return (
        <button
          type="button"
          aria-label={t.header.addGarment}
          onClick={() => setShowAddGarment(true)}
          className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs font-medium text-white bg-[#1E3A5F] rounded-xl hover:bg-[#162C49] apple-press whitespace-nowrap shrink-0 cursor-pointer max-w-[44px] sm:max-w-none"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline truncate">{t.header.addGarment}</span>
        </button>
      );
    }
    if (activeView === "payroll") {
      return (
        <button
          type="button"
          aria-label={t.header.runPayrollSync}
          onClick={() => handleRecalculatePeriod(state.currentPeriod)}
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs font-medium text-white bg-[#1E3A5F] rounded-xl hover:bg-[#162C49] apple-press whitespace-nowrap shrink-0 cursor-pointer max-w-[44px] sm:max-w-none"
        >
          <span className="hidden sm:inline truncate">{t.header.runPayrollSync}</span>
        </button>
      );
    }
    return null;
  };

  return (
    <I18nContext.Provider value={{ lang, setLang, t }}>
      <div className="min-h-screen bg-[#F4F6F9] flex text-slate-900">
        {/* Mobile Sidebar Backdrop */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-30 bg-slate-900/35 backdrop-blur-xs lg:hidden no-print animate-backdrop-fade"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        {/* Left Workspace Sidebar */}
        <aside
          className={`no-print fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-white/95 backdrop-blur-xl border-r border-slate-200/80 flex flex-col justify-between transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            mobileMenuOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
          }`}
        >
          <div>
            <div className="h-14 lg:h-[76px] px-5 border-b border-slate-200/80 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setActiveView("overview");
                  setMobileMenuOpen(false);
                }}
                className="text-[19px] font-extrabold tracking-[-0.045em] text-[#17263C] whitespace-nowrap shrink-0 cursor-pointer apple-press"
              >
                {t.brandName}
              </button>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label={t.sidebar.closeNav}
                className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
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
                    aria-current={active ? "page" : undefined}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-[13px] font-semibold rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer apple-press ${
                      active
                        ? "bg-[#244B70] text-white shadow-[0_5px_14px_rgba(36,75,112,0.18)]"
                        : "text-slate-600 hover:bg-[#EDF3F8] hover:text-[#17263C]"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Shop Settings & Local Storage Backup Controls */}
          <div className="p-4 border-t border-slate-200/80 space-y-2.5">
            <button
              type="button"
              onClick={() => {
                setShowSettings(true);
                setMobileMenuOpen(false);
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-xl transition-colors apple-press cursor-pointer"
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
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg apple-press cursor-pointer"
              >
                <DatabaseBackup className="w-3.5 h-3.5" />
                {t.sidebar.save}
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg apple-press cursor-pointer"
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
              className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-500 hover:text-slate-800 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              {t.sidebar.resetSample}
            </button>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 flex flex-col">
          <header className="no-print sticky top-0 z-20 h-14 lg:h-[76px] bg-white/90 backdrop-blur-xl border-b border-slate-200/80 px-3 sm:px-5 lg:px-9 flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex flex-1 items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label={t.sidebar.openNav}
                className="lg:hidden p-1.5 -ml-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg apple-press shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="text-slate-400 hidden sm:inline truncate">
                  {state.shopName}
                </span>
                <span className="text-slate-300 hidden sm:inline">/</span>
                <h1 className="font-semibold text-slate-900 truncate min-w-[4rem]">
                  {currentNavLabel}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setCommandPaletteOpen(true)}
                aria-label={lang === "bn" ? "দ্রুত অনুসন্ধান" : "Quick search"}
                className="inline-flex items-center gap-2 p-2 sm:px-3 sm:py-1.5 text-xs text-slate-600 bg-slate-100/80 hover:bg-slate-200/70 border border-slate-200/80 rounded-xl transition-colors apple-press cursor-pointer shrink-0"
              >
                <Search className="w-3.5 h-3.5 text-slate-500" />
                <span className="hidden md:inline text-slate-500">
                  {lang === "bn" ? "খুঁজুন" : "Quick search"}
                </span>
                <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[10px] font-mono bg-white border border-slate-200 rounded text-slate-500">
                  ⌘K
                </kbd>
              </button>

              {/* Apple-style Segmented Bangla / English Toggle preserving checkbox semantics */}
              <label
                className="relative inline-grid grid-cols-2 items-center p-0.5 bg-slate-200/75 rounded-xl border border-slate-200/60 cursor-pointer select-none shrink-0"
                title={lang === "bn" ? "Switch to English" : "বাংলা ভাষায় পরিবর্তন করুন"}
              >
                <input
                  type="checkbox"
                  checked={lang === "bn"}
                  onChange={(e) => setLang(e.target.checked ? "bn" : "en")}
                  aria-label="বাংলা"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20"
                />
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] bg-white rounded-[10px] shadow-xs transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                    lang === "bn" ? "translate-x-full" : "translate-x-0"
                  }`}
                />
                <span
                  className={`relative z-10 px-2 sm:px-2.5 py-1 text-[11px] font-semibold text-center transition-colors ${
                    lang === "en" ? "text-slate-900" : "text-slate-500"
                  }`}
                >
                  EN
                </span>
                <span
                  className={`relative z-10 px-2 sm:px-2.5 py-1 text-[11px] font-semibold text-center transition-colors ${
                    lang === "bn" ? "text-slate-900" : "text-slate-500"
                  }`}
                >
                  বাংলা
                </span>
              </label>

              {renderPrimaryHeaderAction()}
            </div>
          </header>

          <main className="flex-1 p-3 sm:p-5 lg:p-8 xl:p-9 max-w-[1500px] w-full mx-auto space-y-5 lg:space-y-6">
            <PageDashboardStrip
              state={state}
              activeView={activeView}
              collapsed={dashboardCollapsed}
              onToggleCollapse={() => setDashboardCollapsed((v) => !v)}
              onNavigate={setActiveView}
            />

            <div key={activeView} className="animate-view-enter">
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
                  shopName={state.shopName}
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

              {activeView === "sales" && (
                <SalesView
                  currency={state.currency}
                  inventory={state.inventory}
                  customers={state.customers || []}
                  sales={state.sales || []}
                  orders={state.orders || []}
                  onRecordSale={handleRecordSale}
                  onReturnSale={handleReturnSale}
                  onSaveCustomer={handleSaveCustomer}
                  onSaveOrder={handleSaveOrder}
                  onUpdateOrderStatus={handleUpdateOrderStatus}
                />
              )}

              {activeView === "expenses" && (
                <ExpensesView
                  currency={state.currency}
                  expenses={state.expenses || []}
                  onSaveExpense={handleSaveExpense}
                  onDeleteExpense={handleDeleteExpense}
                />
              )}

              {activeView === "customers" && (
                <CustomersView
                  shopName={state.shopName}
                  currency={state.currency}
                  customers={state.customers || []}
                  sales={state.sales || []}
                  orders={state.orders || []}
                  onSaveCustomer={handleSaveCustomer}
                  onDeleteCustomer={handleDeleteCustomer}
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
            </div>
          </main>
        </div>

        {/* Apple Spotlight-style Command Palette */}
        <CommandPalette
          open={commandPaletteOpen}
          state={state}
          assistantEnabled={assistantSettings.enabled}
          onClose={() => setCommandPaletteOpen(false)}
          onNavigate={setActiveView}
          onToggleLanguage={setLang}
          onOpenQuickSale={() => setShowQuickSale(true)}
          onOpenAddEmployee={() => setShowAddEmployee(true)}
          onOpenAddGarment={() => setShowAddGarment(true)}
          onExportBackup={handleBackupJson}
        />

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
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade">
            <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-sm p-6 shadow-2xl space-y-4 animate-modal-enter">
              <h3 className="text-base font-semibold text-slate-900">
                {t.settings.resetConfirmTitle}
              </h3>
              <p className="text-sm text-slate-600">{t.settings.resetConfirmBody}</p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowResetConfirm(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
                >
                  {t.employees.cancel}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmResetDemo}
                  className="px-4 py-2 text-xs font-medium text-white bg-red-700 rounded-xl hover:bg-red-800 cursor-pointer"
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
            className="no-print fixed bottom-5 right-5 z-50 px-4 py-2.5 text-xs font-medium text-white bg-slate-900/95 backdrop-blur-md rounded-xl shadow-lg animate-toast-enter"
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
  const { t } = useI18n();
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
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-2xl animate-modal-enter">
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
  const { t } = useI18n();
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
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl animate-modal-enter">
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
                <option value="BDT">BDT (৳)</option>
                <option value="USD">USD ($)</option>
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
