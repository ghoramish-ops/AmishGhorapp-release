import { AssistantSettings, ChatMessage, Employee, GarmentItem, PayrollRecord, ShopState } from "../types";
import { SEED_SHOP_STATE } from "../data/seed";

const STORAGE_KEY = "amishghor_shop_state_v1";
const LEGACY_STORAGE_KEY = "loomledger_shop_state_v1";
const LANG_STORAGE_KEY = "amishghor_lang_v1";
const LEGACY_LANG_KEY = "loomledger_lang_v1";
const CHAT_HISTORY_KEY = "amishghor_chat_history_v1";
const ASSISTANT_SETTINGS_KEY = "amishghor_assistant_settings_v1";

export const DEFAULT_ASSISTANT_SETTINGS: AssistantSettings = {
  enabled: true,
  ollamaEnabled: false,
  ollamaUrl: "http://localhost:11434",
  ollamaModel: "llama3.2",
};

export function loadAssistantSettings(): AssistantSettings {
  try {
    const raw = localStorage.getItem(ASSISTANT_SETTINGS_KEY);
    if (!raw) return DEFAULT_ASSISTANT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AssistantSettings>;
    return {
      enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : true,
      ollamaEnabled: typeof parsed.ollamaEnabled === "boolean" ? parsed.ollamaEnabled : false,
      ollamaUrl:
        typeof parsed.ollamaUrl === "string" && parsed.ollamaUrl.trim()
          ? parsed.ollamaUrl.trim().replace(/\/+$/, "")
          : DEFAULT_ASSISTANT_SETTINGS.ollamaUrl,
      ollamaModel:
        typeof parsed.ollamaModel === "string" && parsed.ollamaModel.trim()
          ? parsed.ollamaModel.trim()
          : DEFAULT_ASSISTANT_SETTINGS.ollamaModel,
    };
  } catch {
    return DEFAULT_ASSISTANT_SETTINGS;
  }
}

export function saveAssistantSettings(settings: AssistantSettings): void {
  try {
    localStorage.setItem(ASSISTANT_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadChatHistory(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(CHAT_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveChatHistory(messages: ChatMessage[]): void {
  try {
    localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(messages.slice(-100)));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearChatHistoryStorage(): void {
  try {
    localStorage.removeItem(CHAT_HISTORY_KEY);
  } catch {
    // Ignore
  }
}

export function loadLanguage(): "en" | "bn" {
  try {
    const val = localStorage.getItem(LANG_STORAGE_KEY) ?? localStorage.getItem(LEGACY_LANG_KEY);
    return val === "bn" ? "bn" : "en";
  } catch {
    return "en";
  }
}

export function saveLanguage(lang: "en" | "bn"): void {
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage quota errors
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseShopStateBackup(raw: string): ShopState | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed)) return null;
    if (!Array.isArray(parsed.employees) || !Array.isArray(parsed.inventory)) return null;
    if (!Array.isArray(parsed.payroll) || !Array.isArray(parsed.movements)) return null;
    if (!Array.isArray(parsed.suppliers) || !Array.isArray(parsed.purchaseOrders)) return null;
    if (typeof parsed.shopName !== "string" || typeof parsed.currency !== "string") return null;
    if (typeof parsed.location !== "string" || typeof parsed.currentPeriod !== "string") return null;

    const shopName =
      parsed.shopName === "LoomLedger Atelier" || !parsed.shopName
        ? "AmishGhor IT"
        : parsed.shopName;

    return {
      shopName,
      location: parsed.location || SEED_SHOP_STATE.location,
      currency: parsed.currency || SEED_SHOP_STATE.currency,
      currentPeriod: parsed.currentPeriod || SEED_SHOP_STATE.currentPeriod,
      employees: parsed.employees as ShopState["employees"],
      payroll: parsed.payroll as ShopState["payroll"],
      inventory: parsed.inventory as ShopState["inventory"],
      movements: parsed.movements as ShopState["movements"],
      suppliers: parsed.suppliers as ShopState["suppliers"],
      purchaseOrders: parsed.purchaseOrders as ShopState["purchaseOrders"],
      customers: Array.isArray(parsed.customers) ? (parsed.customers as ShopState["customers"]) : [],
      sales: Array.isArray(parsed.sales) ? (parsed.sales as ShopState["sales"]) : [],
      orders: Array.isArray(parsed.orders) ? (parsed.orders as ShopState["orders"]) : [],
      expenses: Array.isArray(parsed.expenses) ? (parsed.expenses as ShopState["expenses"]) : [],
    };
  } catch {
    return null;
  }
}

export function loadShopState(): ShopState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return SEED_SHOP_STATE;
    return parseShopStateBackup(raw) ?? SEED_SHOP_STATE;
  } catch {
    return SEED_SHOP_STATE;
  }
}

export function saveShopState(state: ShopState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function resetShopState(): ShopState {
  saveShopState(SEED_SHOP_STATE);
  return SEED_SHOP_STATE;
}

export function formatCurrency(amount: number, currency = "BDT"): string {
  if (currency === "BDT") {
    const formatted = new Intl.NumberFormat("en-BD", {
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount);
    return `৳${formatted}`;
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDateTime(
  value: string,
  locale = "en-GB",
  options?: Intl.DateTimeFormatOptions
): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Dhaka",
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...options,
  }).format(date);
}

export function getGarmentTotalUnits(item: GarmentItem): number {
  return Object.values(item.sizes).reduce((sum, qty) => sum + (Number(qty) || 0), 0);
}

export function getZeroStockSizes(item: GarmentItem): string[] {
  return Object.entries(item.sizes)
    .filter(([, qty]) => Number(qty) <= 0)
    .map(([size]) => size);
}

export function isLowStockGarment(item: GarmentItem): boolean {
  return getGarmentTotalUnits(item) <= item.reorderLevel;
}

export function getMarginPercent(costPrice: number, retailPrice: number): number {
  if (retailPrice <= 0) return 0;
  return Number((((retailPrice - costPrice) / retailPrice) * 100).toFixed(1));
}

export function computePayrollEntry(
  employee: Employee,
  period: string,
  existing?: PayrollRecord
): PayrollRecord {
  const standardDays = 25;
  const hourlyEquivalent =
    employee.payType === "hourly" ? employee.baseRate : employee.baseRate / (standardDays * 8);

  const basePay =
    employee.payType === "hourly"
      ? Number((employee.baseRate * employee.hoursWorkedMonth).toFixed(2))
      : Number(
          (
            employee.baseRate *
            Math.min(1, Math.max(0, employee.daysWorkedMonth / standardDays))
          ).toFixed(2)
        );

  const overtimeHours = existing ? existing.overtimeHours : 0;
  const overtimePay = Number((overtimeHours * hourlyEquivalent * 1.5).toFixed(2));
  const commission = Number(((employee.monthlySales * employee.commissionRate) / 100).toFixed(2));
  const bonus = existing ? existing.bonus : 0;
  const deductions = existing
    ? existing.deductions
    : Number(((basePay + commission) * 0.1).toFixed(2));
  const netPay = Number((basePay + overtimePay + commission + bonus - deductions).toFixed(2));

  return {
    id: existing?.id || `pay-${period.toLowerCase().replace(/\s+/g, "-")}-${employee.id}`,
    employeeId: employee.id,
    employeeName: employee.name,
    role: employee.role,
    department: employee.department,
    period,
    basePay,
    overtimeHours,
    overtimePay,
    commission,
    bonus,
    deductions,
    netPay,
    status: existing?.status || "Draft",
    paidAt: existing?.paidAt,
  };
}

export function exportToCsv(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? "");
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [
    headers.map(escapeCell).join(","),
    ...rows.map((row) => row.map(escapeCell).join(",")),
  ].join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadTextFile(filename: string, content: string, mimeType = "text/plain;charset=utf-8"): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
