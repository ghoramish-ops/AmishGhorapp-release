import React, { useMemo, useState } from "react";
import { ArrowUpRight, Check, Clock, Download, Pencil, Plus, Search, SlidersHorizontal, Trash2, UserCheck, Users, X } from "lucide-react";
import {
  AttendanceStatus,
  Department,
  Employee,
  EmploymentStatus,
  PayType,
} from "../types";
import {
  translateAttendance,
  translateDepartment,
  translateEmpStatus,
  useI18n,
} from "../i18n/translations";
import { exportToCsv, formatCurrency } from "../utils/storage";
import { AvatarCircle } from "./OverviewView";

interface EmployeesViewProps {
  employees: Employee[];
  currency: string;
  showAddModal: boolean;
  onCloseAddModal: () => void;
  onOpenAddModal: () => void;
  onSaveEmployee: (emp: Employee, isNew: boolean) => boolean | void;
  onDeleteEmployee: (id: string) => void;
  onUpdateAttendance: (id: string, status: AttendanceStatus) => void;
  onMarkAllPresent: () => void;
  onUpdateWorkStats: (id: string, days: number, hours: number, sales: number) => void;
}

const DEPARTMENTS: Array<"All" | Department> = [
  "All",
  "Sales Floor",
  "Tailoring & Alterations",
  "Warehouse & Stock",
  "Management",
];

const ATTENDANCE_OPTIONS: AttendanceStatus[] = ["Present", "Half Day", "Absent", "Leave"];

export function EmployeesView({
  employees,
  currency,
  showAddModal,
  onCloseAddModal,
  onOpenAddModal,
  onSaveEmployee,
  onDeleteEmployee,
  onUpdateAttendance,
  onMarkAllPresent,
  onUpdateWorkStats,
}: EmployeesViewProps) {
  const { lang, t } = useI18n();
  const [subTab, setSubTab] = useState<"directory" | "attendance">("directory");
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState<"All" | Department>("All");
  const [statusFilter, setStatusFilter] = useState<"All" | EmploymentStatus>("All");
  const [editing, setEditing] = useState<Employee | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Employee | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((e) => {
      if (deptFilter !== "All" && e.department !== deptFilter) return false;
      if (statusFilter !== "All" && e.status !== statusFilter) return false;
      if (q) {
        const hay = `${e.code} ${e.name} ${e.role} ${e.department} ${e.email} ${e.phone} ${e.joinDate}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [employees, search, deptFilter, statusFilter]);

  const summary = useMemo(() => {
    const total = employees.length;
    const active = employees.filter((e) => e.status === "Active").length;
    const onLeave = employees.filter((e) => e.status === "On Leave").length;
    const inactive = employees.filter((e) => e.status === "Inactive").length;
    const present = employees.filter((e) => e.attendanceToday === "Present").length;
    const halfDay = employees.filter((e) => e.attendanceToday === "Half Day").length;
    const absent = employees.filter((e) => e.attendanceToday === "Absent").length;
    const leaveToday = employees.filter((e) => e.attendanceToday === "Leave").length;
    return { total, active, onLeave, inactive, present, halfDay, absent, leaveToday };
  }, [employees]);

  const getLeaveBalance = (emp: Employee): string => {
    const rec = emp as unknown as Record<string, unknown>;
    const balance =
      rec.leaveBalanceDays ?? rec.leaveBalance ?? rec.leaveRemaining ?? rec.annualLeaveBalance;
    const taken = rec.leaveTakenDays ?? rec.leaveTaken ?? rec.leaveUsed;
    const allowance = rec.annualLeave ?? rec.leaveAllowance;
    if (balance !== undefined && balance !== null && balance !== "") return String(balance);
    if (taken !== undefined && allowance !== undefined) {
      const nAllowance = Number(allowance);
      const nTaken = Number(taken);
      if (Number.isFinite(nAllowance) && Number.isFinite(nTaken)) return String(Math.max(0, nAllowance - nTaken));
    }
    return "—";
  };

  const hasLeaveFields = useMemo(
    () =>
      employees.some((e) => {
        const rec = e as unknown as Record<string, unknown>;
        return (
          rec.leaveBalanceDays !== undefined ||
          rec.leaveTakenDays !== undefined ||
          rec.leaveBalance !== undefined ||
          rec.leaveRemaining !== undefined ||
          rec.annualLeaveBalance !== undefined ||
          rec.leaveTaken !== undefined ||
          rec.leaveUsed !== undefined ||
          rec.annualLeave !== undefined ||
          rec.leaveAllowance !== undefined
        );
      }),
    [employees]
  );

  const handleExport = () => {
    const headers = [
      "Code",
      "Name",
      "Role",
      "Department",
      "Pay Type",
      "Base Rate",
      "Commission %",
      "Status",
      "Join Date",
      "Attendance Today",
      "Days Worked",
      "Hours Worked",
      "Monthly Sales",
      "Email",
      "Phone",
    ];
    if (hasLeaveFields) headers.push("Leave Balance");

    exportToCsv(
      "amishghor-employees.csv",
      headers,
      filtered.map((e) => {
        const row: Array<string | number> = [
          e.code,
          e.name,
          e.role,
          e.department,
          e.payType,
          e.baseRate,
          e.commissionRate,
          e.status,
          e.joinDate,
          e.attendanceToday,
          e.daysWorkedMonth,
          e.hoursWorkedMonth,
          e.monthlySales,
          e.email,
          e.phone,
        ];
        if (hasLeaveFields) row.push(getLeaveBalance(e));
        return row;
      })
    );
  };

  const statusColor = (status: EmploymentStatus) => {
    if (status === "Active") return "text-emerald-700";
    if (status === "On Leave") return "text-amber-700";
    return "text-slate-500";
  };

  const attButtonClass = (current: AttendanceStatus, option: AttendanceStatus) => {
    if (current !== option) {
      return "text-slate-600 hover:bg-slate-100 border-transparent";
    }
    if (option === "Present") return "bg-emerald-50 text-emerald-800 border-emerald-200 font-semibold";
    if (option === "Half Day") return "bg-amber-50 text-amber-800 border-amber-200 font-semibold";
    if (option === "Absent") return "bg-red-50 text-red-800 border-red-200 font-semibold";
    return "bg-slate-100 text-slate-800 border-slate-300 font-semibold";
  };

  return (
    <div className="space-y-5">
      {/* Summary */}
      {(() => {
        const activeBase = Math.max(1, summary.active || summary.total);
        const attPct = Math.min(100, Math.round((summary.present / activeBase) * 100));
        const activePct = summary.total > 0 ? Math.round((summary.active / summary.total) * 100) : 0;
        const awayCount = summary.absent + summary.leaveToday;
        const awayPct = summary.total > 0 ? Math.round((awayCount / summary.total) * 100) : 0;
        const filterPct = summary.total > 0 ? Math.round((filtered.length / summary.total) * 100) : 0;
        const isFiltered = deptFilter !== "All" || statusFilter !== "All" || search.trim() !== "";

        return (
          <div className="apple-surface rounded-2xl overflow-hidden grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200/70">
            <button
              type="button"
              onClick={() => {
                setDeptFilter("All");
                setStatusFilter("All");
                setSearch("");
                setSubTab("directory");
              }}
              className="group text-left bg-white p-4 hover:bg-slate-50/90 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">
                  {lang === "bn" ? "মোট কর্মচারী" : "Total Employees"}
                </span>
                <span className="p-1.5 rounded-lg bg-slate-100 text-[#1E3A5F] group-hover:bg-slate-200/70 transition-colors">
                  <Users className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <span className="text-xl font-semibold text-slate-900 font-mono tabular-nums">
                  {summary.total}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#1E3A5F] rounded-full transition-all duration-300"
                  style={{ width: `${activePct}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                {lang === "bn" ? "সক্রিয়" : "Active"}: {summary.active} · {lang === "bn" ? "নিষ্ক্রিয়" : "Inactive"}: {summary.inactive}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSubTab("attendance")}
              className={`group text-left p-4 transition-colors cursor-pointer ${
                subTab === "attendance"
                  ? "bg-emerald-50/50 ring-2 ring-inset ring-emerald-500/40"
                  : "bg-white hover:bg-emerald-50/35"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">
                  {lang === "bn" ? "আজ উপস্থিত" : "Present Today"}
                </span>
                <span className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700">
                  <UserCheck className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <span className="text-xl font-semibold text-emerald-700 font-mono tabular-nums">
                  {summary.present}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                  style={{ width: `${attPct}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                {attPct}% {lang === "bn" ? "উপস্থিতি" : "coverage"} · {lang === "bn" ? "অর্ধদিবস" : "Half day"}: {summary.halfDay}
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setSubTab("directory");
                setStatusFilter((curr) => (curr === "On Leave" ? "All" : "On Leave"));
              }}
              className={`group text-left p-4 transition-colors cursor-pointer ${
                statusFilter === "On Leave"
                  ? "bg-amber-50/60 ring-2 ring-inset ring-amber-400/60"
                  : "bg-white hover:bg-amber-50/35"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">
                  {lang === "bn" ? "আজ অনুপস্থিত/ছুটি" : "Away / On Leave Today"}
                </span>
                <span className="p-1.5 rounded-lg bg-amber-50 text-amber-700">
                  <Clock className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <span className="text-xl font-semibold text-amber-700 font-mono tabular-nums">
                  {awayCount}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-500 rounded-full transition-all duration-300"
                  style={{ width: `${awayPct}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                {lang === "bn" ? "অনুপস্থিত" : "Absent"}: {summary.absent} · {lang === "bn" ? "ছুটি" : "Leave"}: {summary.leaveToday}
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                if (isFiltered) {
                  setDeptFilter("All");
                  setStatusFilter("All");
                  setSearch("");
                }
                setSubTab("directory");
              }}
              className="group text-left bg-white p-4 hover:bg-slate-50/90 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">
                  {lang === "bn" ? "ফিল্টার ফলাফল" : "Filtered Results"}
                </span>
                <span className="p-1.5 rounded-lg bg-slate-100 text-slate-600">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <span className="text-xl font-semibold text-[#1E3A5F] font-mono tabular-nums">
                  {filtered.length}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-slate-500 rounded-full transition-all duration-300"
                  style={{ width: `${filterPct}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                {lang === "bn" ? "স্ট্যাটাস ছুটি" : "On leave status"}: {summary.onLeave}
              </div>
            </button>
          </div>
        );
      })()}

      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setSubTab("directory")}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === "directory"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.employees.tabDirectory} ({employees.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("attendance")}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === "attendance"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.employees.tabAttendance}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.employees.searchPlaceholder}
              className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg w-60 focus:outline-none focus:border-[#1E3A5F]"
            />
          </div>
          {subTab === "attendance" && (
            <button
              type="button"
              onClick={onMarkAllPresent}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              {t.employees.markAllPresent}
            </button>
          )}
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {t.employees.exportCsv}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-2 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-slate-500 mr-1">{lang === "bn" ? "বিভাগ:" : "Dept:"}</span>
          {DEPARTMENTS.map((dept) => {
            const active = deptFilter === dept;
            const label =
              dept === "All" ? t.employees.allDepts : translateDepartment(dept, lang);
            return (
              <button
                key={dept}
                type="button"
                onClick={() => setDeptFilter(dept)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-[#1E3A5F] text-white"
                    : "text-slate-600 hover:bg-slate-200/60 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-slate-500 mr-1">{lang === "bn" ? "স্ট্যাটাস:" : "Status:"}</span>
          {(["All", "Active", "On Leave", "Inactive"] as const).map((st) => {
            const active = statusFilter === st;
            const label = st === "All" ? t.payroll.allStatuses : translateEmpStatus(st, lang);
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-slate-800 text-white"
                    : "text-slate-600 hover:bg-slate-200/60 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Table */}
      <div className="apple-surface rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm text-slate-600">{t.employees.emptyText}</p>
            <button
              type="button"
              onClick={onOpenAddModal}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.employees.addEmployeeBtn}
            </button>
          </div>
        ) : subTab === "directory" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/60 text-xs font-medium text-slate-500">
                  <th className="text-left px-5 py-3.5">{t.employees.colEmployee}</th>
                  <th className="text-left px-3 py-3.5">{t.employees.colDepartment}</th>
                  <th className="text-left px-3 py-3.5">{t.employees.colStatus}</th>
                  <th className="text-right px-3 py-3.5">{t.employees.colCompensation}</th>
                  <th className="text-right px-3 py-3.5">{t.employees.colMonthlySales}</th>
                  <th className="text-left px-3 py-3.5">{t.employees.colToday}</th>
                  <th className="text-right px-5 py-3.5">{t.employees.colActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <AvatarCircle name={emp.name} url={emp.avatarUrl} />
                        <div>
                          <div className="font-medium text-slate-900">{emp.name}</div>
                          <div className="text-xs text-slate-500">
                            <span className="font-mono">{emp.code}</span> · {emp.role}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {lang === "bn" ? "যোগদান" : "Joined"}: {emp.joinDate || "—"}
                            {emp.phone ? ` · ${emp.phone}` : ""}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-slate-700 whitespace-nowrap">
                      <div>{translateDepartment(emp.department, lang)}</div>
                      <div className="text-[11px] text-slate-400">{emp.role}</div>
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <div className={`text-xs font-medium ${statusColor(emp.status)}`}>
                        {translateEmpStatus(emp.status, lang)}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {lang === "bn" ? "আজ" : "Today"}: {translateAttendance(emp.attendanceToday, lang)}
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="text-slate-900">
                        {formatCurrency(emp.baseRate, currency)}
                        <span className="text-xs text-slate-400">
                          /{emp.payType === "hourly" ? t.employees.perHr : t.employees.perMo}
                        </span>
                      </div>
                      {emp.commissionRate > 0 && (
                        <div className="text-xs text-slate-500">
                          +{emp.commissionRate}% {t.overview.commShort}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {emp.monthlySales > 0 ? formatCurrency(emp.monthlySales, currency) : "—"}
                    </td>
                    <td className="px-3 py-3.5 text-xs font-medium whitespace-nowrap text-slate-700">
                      {translateAttendance(emp.attendanceToday, lang)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditing(emp)}
                          aria-label={`Edit ${emp.name}`}
                          className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(emp)}
                          aria-label={`Delete ${emp.name}`}
                          className="p-2 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div>
            <div className="px-5 py-3 border-b border-slate-200 bg-slate-50/40 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
              <span className="font-medium text-slate-700">{lang === "bn" ? "আজকের উপস্থিতি সারাংশ:" : "Today's attendance summary:"}</span>
              <span>{lang === "bn" ? "উপস্থিত" : "Present"}: <span className="font-semibold text-emerald-700 tabular-nums">{summary.present}</span></span>
              <span>{lang === "bn" ? "অর্ধদিবস" : "Half Day"}: <span className="font-semibold text-amber-700 tabular-nums">{summary.halfDay}</span></span>
              <span>{lang === "bn" ? "অনুপস্থিত" : "Absent"}: <span className="font-semibold text-red-700 tabular-nums">{summary.absent}</span></span>
              <span>{lang === "bn" ? "ছুটি" : "Leave"}: <span className="font-semibold text-slate-800 tabular-nums">{summary.leaveToday}</span></span>
              <span className="text-slate-400">|</span>
              <span>{lang === "bn" ? "নোট: ছুটির ব্যালেন্স ফিল্ড থাকলে দেখানো হবে; নেই হলে “—”।" : "Note: Leave balance is shown when available on employee records; otherwise “—”."}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/60 text-xs font-medium text-slate-500">
                    <th className="text-left px-5 py-3.5">{t.employees.colEmployee}</th>
                    <th className="text-left px-3 py-3.5">{t.employees.colTodayAtt}</th>
                    <th className="text-right px-3 py-3.5">{lang === "bn" ? "ছুটির ব্যালেন্স" : "Leave Balance"}</th>
                    <th className="text-right px-3 py-3.5">{t.employees.colDaysMtd}</th>
                    <th className="text-right px-3 py-3.5">{t.employees.colHoursMtd}</th>
                    <th className="text-right px-5 py-3.5">{t.employees.colSalesAttr}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((emp) => (
                    <tr key={emp.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-slate-900">{emp.name}</div>
                        <div className="text-xs text-slate-500">
                          {emp.role} · {emp.payType === "hourly" ? t.employees.hourly : t.employees.salaried}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {translateEmpStatus(emp.status, lang)} · {lang === "bn" ? "যোগদান" : "Joined"} {emp.joinDate || "—"}
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="inline-flex items-center gap-1 flex-wrap">
                          {ATTENDANCE_OPTIONS.map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => onUpdateAttendance(emp.id, opt)}
                              className={`px-2.5 py-1.5 text-xs border rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${attButtonClass(
                                emp.attendanceToday,
                                opt
                              )}`}
                            >
                              {translateAttendance(opt, lang)}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-right">
                        <div className="text-xs font-mono tabular-nums text-slate-800">{getLeaveBalance(emp)}</div>
                        {!hasLeaveFields && (
                          <div className="text-[10px] text-slate-400">{lang === "bn" ? "ফিল্ড নেই" : "No field"}</div>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-right">
                        <input
                          type="number"
                          min={0}
                          max={31}
                          value={emp.daysWorkedMonth}
                          onChange={(e) =>
                            onUpdateWorkStats(
                              emp.id,
                              Math.min(31, Math.max(0, Number(e.target.value) || 0)),
                              emp.hoursWorkedMonth,
                              emp.monthlySales
                            )
                          }
                          className="w-16 text-right px-2 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:border-[#1E3A5F]"
                        />
                      </td>
                      <td className="px-3 py-3.5 text-right">
                        <input
                          type="number"
                          min={0}
                          max={320}
                          value={emp.hoursWorkedMonth}
                          onChange={(e) =>
                            onUpdateWorkStats(
                              emp.id,
                              emp.daysWorkedMonth,
                              Math.min(320, Math.max(0, Number(e.target.value) || 0)),
                              emp.monthlySales
                            )
                          }
                          className="w-20 text-right px-2 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:border-[#1E3A5F]"
                        />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <input
                          type="number"
                          min={0}
                          step={100}
                          value={emp.monthlySales}
                          onChange={(e) =>
                            onUpdateWorkStats(
                              emp.id,
                              emp.daysWorkedMonth,
                              emp.hoursWorkedMonth,
                              Math.max(0, Number(e.target.value) || 0)
                            )
                          }
                          className="w-28 text-right px-2 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:border-[#1E3A5F]"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Employee Modal */}
      {(showAddModal || editing) && (
        <EmployeeModal
          initial={editing}
          nextCode={(() => {
            const maxNum = employees.reduce((max, e) => {
              const match = String(e.code || "").match(/(\d+)/);
              const n = match ? Number(match[1]) : NaN;
              return Number.isFinite(n) ? Math.max(max, n) : max;
            }, 100);
            return `EMP-${maxNum + 1}`;
          })()}
          onClose={() => {
            setEditing(null);
            onCloseAddModal();
          }}
          onSubmit={(emp, isNew) => {
            const saved = onSaveEmployee(emp, isNew);
            if (saved === false) return;
            setEditing(null);
            onCloseAddModal();
          }}
        />
      )}

      {/* Safe Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-sm p-6 shadow-2xl space-y-4 animate-modal-enter">
            <h3 className="text-base font-semibold text-slate-900">
              {t.employees.confirmDeleteTitle}
            </h3>
            <p className="text-sm text-slate-600">
              {t.employees.confirmDeleteBody}{" "}
              <span className="font-semibold text-slate-900">({confirmDelete.name})</span>
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                {t.employees.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteEmployee(confirmDelete.id);
                  setConfirmDelete(null);
                }}
                className="px-4 py-2 text-xs font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 cursor-pointer"
              >
                {t.employees.confirmRemove}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function EmployeeModal({
  initial,
  nextCode,
  onClose,
  onSubmit,
}: {
  initial: Employee | null;
  nextCode: string;
  onClose: () => void;
  onSubmit: (emp: Employee, isNew: boolean) => void;
}) {
  const { lang, t } = useI18n();
  const [name, setName] = useState(initial?.name || "");
  const [code, setCode] = useState(initial?.code || nextCode);
  const [role, setRole] = useState(initial?.role || "Sales Associate");
  const [department, setDepartment] = useState<Department>(initial?.department || "Sales Floor");
  const [payType, setPayType] = useState<PayType>(initial?.payType || "monthly");
  const [baseRate, setBaseRate] = useState(String(initial?.baseRate ?? 2600));
  const [commissionRate, setCommissionRate] = useState(String(initial?.commissionRate ?? 2));
  const [phone, setPhone] = useState(initial?.phone || "");
  const [email, setEmail] = useState(initial?.email || "");
  const [joinDate, setJoinDate] = useState(
    initial?.joinDate || new Date().toISOString().slice(0, 10)
  );
  const [status, setStatus] = useState<EmploymentStatus>(initial?.status || "Active");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    let attendanceToday = initial?.attendanceToday || (status === "On Leave" ? "Leave" : "Present");
    if (status === "On Leave") {
      attendanceToday = "Leave";
    } else if (status === "Inactive") {
      if (attendanceToday === "Present" || attendanceToday === "Half Day") {
        attendanceToday = "Absent";
      }
    }

    const emp: Employee = {
      id: initial?.id || `emp-${Date.now()}`,
      code: code.trim() || nextCode,
      name: name.trim(),
      role: role.trim() || "Sales Associate",
      department,
      payType,
      baseRate: Math.max(0, Number(baseRate) || 0),
      commissionRate: Math.min(50, Math.max(0, Number(commissionRate) || 0)),
      phone: phone.trim(),
      email: email.trim(),
      joinDate,
      status,
      attendanceToday,
      daysWorkedMonth: initial?.daysWorkedMonth ?? 22,
      hoursWorkedMonth: initial?.hoursWorkedMonth ?? 176,
      monthlySales: initial?.monthlySales ?? 0,
      avatarUrl: initial?.avatarUrl,
    };
    onSubmit(emp, !initial);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-backdrop-fade">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl animate-modal-enter">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">
            {initial ? t.employees.modalEditTitle : t.employees.modalAddTitle}
          </h3>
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="employee-full-name" className="block text-xs font-medium text-slate-600 mb-1">
                {t.employees.fullName}
              </label>
              <input
                id="employee-full-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.employees.empCode}
              </label>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.employees.roleTitle}
              </label>
              <input
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder={t.employees.rolePlaceholder}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.employees.department}
              </label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value as Department)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              >
                <option value="Sales Floor">{translateDepartment("Sales Floor", lang)}</option>
                <option value="Tailoring & Alterations">
                  {translateDepartment("Tailoring & Alterations", lang)}
                </option>
                <option value="Warehouse & Stock">
                  {translateDepartment("Warehouse & Stock", lang)}
                </option>
                <option value="Management">{translateDepartment("Management", lang)}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.employees.payType}
              </label>
              <select
                value={payType}
                onChange={(e) => setPayType(e.target.value as PayType)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              >
                <option value="monthly">{t.employees.monthlySalary}</option>
                <option value="hourly">{t.employees.hourlyWage}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {payType === "monthly" ? t.employees.monthlyBase : t.employees.hourlyRate}
              </label>
              <input
                type="number"
                min={0}
                step="0.5"
                value={baseRate}
                onChange={(e) => setBaseRate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.employees.salesCommPct}
              </label>
              <input
                type="number"
                min={0}
                max={50}
                step="0.25"
                value={commissionRate}
                onChange={(e) => setCommissionRate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.employees.email}
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.employees.phone}
              </label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.employees.joinDate}
              </label>
              <input
                type="date"
                value={joinDate}
                onChange={(e) => setJoinDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.employees.status}
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as EmploymentStatus)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1E3A5F]"
              >
                <option value="Active">{translateEmpStatus("Active", lang)}</option>
                <option value="On Leave">{translateEmpStatus("On Leave", lang)}</option>
                <option value="Inactive">{translateEmpStatus("Inactive", lang)}</option>
              </select>
            </div>
          </div>

          <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-slate-100">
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
              {initial ? t.employees.saveChanges : t.employees.addEmployeeBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
