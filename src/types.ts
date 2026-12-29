export type Department =
  | "Sales Floor"
  | "Tailoring & Alterations"
  | "Warehouse & Stock"
  | "Management";

export type EmploymentStatus = "Active" | "On Leave" | "Inactive";

export type AttendanceStatus = "Present" | "Half Day" | "Absent" | "Leave";

export type PayType = "monthly" | "hourly";

export type PayrollStatus = "Draft" | "Approved" | "Paid";

export type GarmentCategory =
  | "Men's"
  | "Women's"
  | "Kids"
  | "Ethnic & Formal"
  | "Outerwear"
  | "Accessories";

export type StockMovementType = "Restock" | "Sale" | "Damaged" | "Return" | "Adjustment";

export type POStatus = "Draft" | "Ordered" | "Received";

export interface Employee {
  id: string;
  code: string;
  name: string;
  role: string;
  department: Department;
  payType: PayType;
  baseRate: number; // Monthly salary or hourly wage
  commissionRate: number; // Percentage, e.g., 2.5 means 2.5%
  phone: string;
  email: string;
  joinDate: string;
  status: EmploymentStatus;
  attendanceToday: AttendanceStatus;
  daysWorkedMonth: number;
  hoursWorkedMonth: number;
  monthlySales: number;
  avatarUrl?: string;
}

export interface PayrollRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  role: string;
  department: Department;
  period: string;
  basePay: number;
  overtimeHours: number;
  overtimePay: number;
  commission: number;
  bonus: number;
  deductions: number;
  netPay: number;
  status: PayrollStatus;
  paidAt?: string;
}

export interface GarmentItem {
  id: string;
  sku: string;
  name: string;
  category: GarmentCategory;
  subType: string;
  fabric: string;
  color: string;
  season: string;
  supplierId: string;
  costPrice: number;
  retailPrice: number;
  reorderLevel: number;
  rackLocation: string;
  sizes: Record<string, number>;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  garmentId: string;
  sku: string;
  garmentName: string;
  size: string;
  type: StockMovementType;
  delta: number;
  balanceAfter: number;
  note: string;
  createdAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  contact: string;
  email: string;
  phone: string;
  city: string;
  leadTimeDays: number;
  categories: GarmentCategory[];
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  garmentId: string;
  sku: string;
  garmentName: string;
  size: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  status: POStatus;
  notes: string;
  createdAt: string;
  receivedAt?: string;
}

export interface AssistantSettings {
  enabled: boolean;
  ollamaEnabled: boolean;
  ollamaUrl: string;
  ollamaModel: string;
}

export interface ProposedAgentAction {
  id: string;
  type: "adjust_stock" | "create_purchase_order" | "apply_payroll_bonus" | "update_attendance";
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  applied?: boolean;
  dismissed?: boolean;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: string;
  source?: "offline-rules" | "ollama" | "ollama-fallback";
  toolsUsed?: string[];
  proposedActions?: ProposedAgentAction[];
  error?: boolean;
}

export interface ShopState {
  shopName: string;
  location: string;
  currency: string;
  currentPeriod: string;
  employees: Employee[];
  payroll: PayrollRecord[];
  inventory: GarmentItem[];
  movements: StockMovement[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
}

export type AppView = "overview" | "employees" | "payroll" | "inventory" | "agent";
