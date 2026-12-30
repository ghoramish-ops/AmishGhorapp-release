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

export type POStatus = "Draft" | "Ordered" | "Partially Received" | "Received";

export type PaymentMethod = "Cash" | "bKash" | "Nagad" | "Rocket" | "Bank Transfer" | "Card" | "Other";
export type SaleStatus = "Completed" | "Returned" | "Cancelled";
export type OrderStatus = "Pending" | "Processing" | "Ready" | "Delivered" | "Cancelled";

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
  leaveBalanceDays?: number;
  leaveTakenDays?: number;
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
  receivedQuantity?: number;
}

export interface CustomerMeasurements {
  chest?: number;
  waist?: number;
  sleeve?: number;
  length?: number;
  shoulders?: number;
  collar?: number;
  hip?: number;
  fitPreference?: "Slim" | "Regular" | "Relaxed";
  notes?: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  notes?: string;
  createdAt: string;
  measurements?: CustomerMeasurements;
}

export type ExpenseCategory =
  | "Rent"
  | "Utilities"
  | "Supplier"
  | "Tea & Refreshment"
  | "Packaging & Bags"
  | "Transport"
  | "Maintenance"
  | "Other";

export interface ExpenseRecord {
  id: string;
  date: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  paidBy: string;
  paymentMethod: PaymentMethod;
  notes?: string;
}

export interface SaleLine {
  garmentId: string;
  sku: string;
  garmentName: string;
  size: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface SaleRecord {
  id: string;
  invoiceNumber: string;
  createdAt: string;
  customerId?: string;
  customerName: string;
  paymentMethod: PaymentMethod;
  status: SaleStatus;
  items: SaleLine[];
  subtotal: number;
  discountAmount: number;
  total: number;
  note?: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  createdAt: string;
  customerId?: string;
  customerName: string;
  channel: "In-Store" | "Online";
  status: OrderStatus;
  items: SaleLine[];
  total: number;
  note?: string;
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
  customers?: Customer[];
  sales?: SaleRecord[];
  orders?: OrderRecord[];
  expenses?: ExpenseRecord[];
}

export type AppView =
  | "overview"
  | "employees"
  | "payroll"
  | "inventory"
  | "agent"
  | "sales"
  | "expenses"
  | "customers";
