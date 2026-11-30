import React, { useState, useEffect } from "react";
import {
  ShieldCheck,
  ShieldAlert,
  UserCheck,
  UserX,
  Key,
  Lock,
  Unlock,
  RefreshCw,
  Search,
  Copy,
  Check,
  Mail,
  Building,
  Plus,
  Sliders,
  ExternalLink,
  Users,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, type UserRole } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface EmployeeAccountRow {
  id: string;
  full_name: string;
  employee_id: string;
  email: string;
  department: string;
  designation: string;
  user_id: string | null;
  is_active: boolean;
  can_self_edit: boolean;
  role: UserRole;
}

interface ChangeRequestRow {
  id: string;
  employee_id: string;
  status: "pending" | "approved" | "rejected";
  proposed_changes: Record<string, string | null>;
  previous_values: Record<string, string | null>;
  reason: string | null;
  review_notes: string | null;
  created_at: string;
  employee_name?: string;
  employee_code?: string;
  employee_email?: string;
}

export const SuperAdminPage: React.FC = () => {
  const { organizationId, role: currentUserRole } = useAuth();
  const [activeTab, setActiveTab] = useState<"logins" | "approvals">("logins");
  const [employees, setEmployees] = useState<EmployeeAccountRow[]>([]);
  const [changeRequests, setChangeRequests] = useState<ChangeRequestRow[]>([]);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "disabled" | "unlinked">(
    "all",
  );
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Provisioning Modal State
  const [provisionEmp, setProvisionEmp] = useState<EmployeeAccountRow | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [provisioning, setProvisioning] = useState(false);
  const [provisionResult, setProvisionResult] = useState<string | null>(null);
  const [copiedLoginText, setCopiedLoginText] = useState(false);

  // Quick Add Employee & Provision Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [addFullName, setAddFullName] = useState("");
  const [addEmail, setAddEmail] = useState("");
  const [addEmpCode, setAddEmpCode] = useState("");
  const [addDept, setAddDept] = useState("General Operations");
  const [addDesig, setAddDesig] = useState("Staff");
  const [addPassword, setAddPassword] = useState("Welcome2026!");
  const [addingEmp, setAddingEmp] = useState(false);

  const fetchEmployees = async () => {
    setLoading(true);
    try {
      let query = supabase
        .from("employees")
        .select("id, full_name, employee_id, email, department, designation, user_id, is_active")
        .is("deleted_at", null)
        .order("full_name");

      if (organizationId) {
        query = query.eq("organization_id", organizationId);
      }

      const { data: emps, error } = await query;
      if (error) throw error;

      if (!emps || emps.length === 0) {
        setEmployees([]);
        return;
      }

      // Fetch user roles for all linked user_ids
      const userIds = emps.map((e) => e.user_id).filter(Boolean) as string[];
      const roleMap = new Map<string, UserRole>();

      if (userIds.length > 0) {
        const { data: rolesData } = await supabase
          .from("user_roles")
          .select("user_id, role")
          .in("user_id", userIds)
          .is("deleted_at", null);

        rolesData?.forEach((r) => {
          if (r.user_id && r.role) {
            roleMap.set(r.user_id, r.role as UserRole);
          }
        });
      }

      const mapped: EmployeeAccountRow[] = emps.map((e) => ({
        id: e.id,
        full_name: e.full_name,
        employee_id: e.employee_id,
        email: e.email,
        department: e.department,
        designation: e.designation,
        user_id: e.user_id,
        is_active: e.is_active ?? true,
        can_self_edit: (e as { can_self_edit?: boolean }).can_self_edit ?? true,
        role: (e.user_id && roleMap.get(e.user_id)) || "employee",
      }));

      setEmployees(mapped);
      await fetchChangeRequests(mapped);
    } catch (err: unknown) {
      console.error("Failed to load employee accounts:", err);
      setStatusMessage({ type: "error", text: (err as Error).message });
    } finally {
      setLoading(false);
    }
  };

  const fetchChangeRequests = async (empList: EmployeeAccountRow[]) => {
    try {
      const { data, error } = await supabase
        .from("profile_change_requests")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);

      if (error) {
        console.error("Failed to fetch profile change requests:", error);
        setStatusMessage({ type: "error", text: `Change requests error: ${error.message}` });
        return;
      }
      if (!data) return;

      const empById = new Map(empList.map((e) => [e.id, e]));
      setChangeRequests(
        data.map((r) => {
          const emp = empById.get(r.employee_id);
          return {
            ...r,
            employee_name: emp?.full_name || "Member",
            employee_code: emp?.employee_id || "—",
            employee_email: emp?.email || "",
          } as ChangeRequestRow;
        }),
      );
    } catch (err) {
      console.error("Change requests fetch exception:", err);
    }
  };

  const handleReviewChangeRequest = async (
    requestId: string,
    decision: "approved" | "rejected",
  ) => {
    setReviewingId(requestId);
    try {
      const { error } = await supabase.rpc("review_profile_change_request", {
        _request_id: requestId,
        _decision: decision,
        _review_notes:
          decision === "approved"
            ? "Approved by Org Administrator"
            : "Rejected by Org Administrator",
      });
      if (error) throw error;

      // Ensure extended fields & medical_profiles.blood_group are synced even if older RPC version ran
      if (decision === "approved") {
        const reqItem = changeRequests.find((r) => r.id === requestId);
        const changes = reqItem?.proposed_changes;
        if (reqItem && changes) {
          const empUpdate: Record<string, string | null> = {};
          const allowedKeys = [
            "full_name",
            "phone",
            "office_phone",
            "emergency_phone",
            "blood_group",
            "date_of_birth",
            "address",
            "department",
            "designation",
            "location",
          ];
          for (const key of allowedKeys) {
            const val = changes[key];
            if (typeof val === "string" && val.trim() !== "") {
              empUpdate[key] = val.trim();
            }
          }
          if (Object.keys(empUpdate).length > 0) {
            await supabase.from("employees").update(empUpdate).eq("id", reqItem.employee_id);
          }
          if (typeof changes.blood_group === "string" && changes.blood_group.trim() !== "") {
            await supabase
              .from("medical_profiles")
              .update({ blood_group: changes.blood_group.trim() })
              .eq("employee_id", reqItem.employee_id);
          }
        }
      }

      setStatusMessage({
        type: "success",
        text:
          decision === "approved"
            ? "✅ Profile change approved and applied to member record."
            : "Profile change request rejected.",
      });
      await fetchEmployees();
    } catch (err: unknown) {
      setStatusMessage({ type: "error", text: (err as Error).message });
    } finally {
      setReviewingId(null);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, [organizationId]);

  // Toggle Login Access (is_active)
  const handleToggleLoginAccess = async (emp: EmployeeAccountRow) => {
    const nextStatus = !emp.is_active;
    try {
      const { error } = await supabase.rpc("admin_manage_employee_login", {
        _employee_id: emp.id,
        _is_active: nextStatus,
        _role: emp.role,
      });

      if (error) throw error;

      setEmployees((prev) =>
        prev.map((e) => (e.id === emp.id ? { ...e, is_active: nextStatus } : e)),
      );

      setStatusMessage({
        type: "success",
        text: `Login access for ${emp.full_name} is now ${nextStatus ? "ENABLED" : "DISABLED"}.`,
      });
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err: unknown) {
      console.error("Failed to toggle login access:", err);
      setStatusMessage({ type: "error", text: (err as Error).message });
    }
  };

  // Toggle View-Only Mode (can_self_edit)
  const handleToggleSelfEdit = async (emp: EmployeeAccountRow) => {
    const nextCanEdit = !emp.can_self_edit;
    try {
      const { error } = await supabase.rpc("admin_manage_employee_login", {
        _employee_id: emp.id,
        _is_active: emp.is_active,
        _role: emp.role,
        _can_self_edit: nextCanEdit,
      });

      if (error) throw error;

      setEmployees((prev) =>
        prev.map((e) => (e.id === emp.id ? { ...e, can_self_edit: nextCanEdit } : e)),
      );

      setStatusMessage({
        type: "success",
        text: `${emp.full_name} is now in ${nextCanEdit ? "EDITABLE" : "VIEW-ONLY"} mode.`,
      });
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err: unknown) {
      console.error("Failed to toggle view-only mode:", err);
      setStatusMessage({ type: "error", text: (err as Error).message });
    }
  };

  // Change Role
  const handleChangeRole = async (emp: EmployeeAccountRow, newRole: UserRole) => {
    try {
      const { error } = await supabase.rpc("admin_manage_employee_login", {
        _employee_id: emp.id,
        _is_active: emp.is_active,
        _role: newRole,
      });

      if (error) throw error;

      setEmployees((prev) => prev.map((e) => (e.id === emp.id ? { ...e, role: newRole } : e)));

      setStatusMessage({
        type: "success",
        text: `Role for ${emp.full_name} changed to ${newRole.toUpperCase()}.`,
      });
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err: unknown) {
      console.error("Failed to change role:", err);
      setStatusMessage({ type: "error", text: (err as Error).message });
    }
  };

  // Provision Credentials for existing employee
  const handleProvisionCredentials = async () => {
    if (!provisionEmp || !newPassword) return;
    setProvisioning(true);
    try {
      const { data, error } = await supabase.rpc("admin_provision_employee_account", {
        _employee_id: provisionEmp.id,
        _password: newPassword.trim(),
      });

      if (error) throw error;

      setProvisionResult(
        `Login credentials set for ${provisionEmp.email} with password: ${newPassword.trim()}`,
      );
      await fetchEmployees();
    } catch (err: unknown) {
      console.error("Provisioning failed:", err);
      setStatusMessage({ type: "error", text: (err as Error).message });
    } finally {
      setProvisioning(false);
    }
  };

  // Quick Add Employee & Provision Credentials
  const handleQuickAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addFullName || !addEmail || !addPassword) return;

    setAddingEmp(true);
    try {
      let targetOrgId = organizationId;
      if (!targetOrgId) {
        const { data: orgs } = await supabase.from("organizations").select("id").limit(1).single();
        targetOrgId = orgs?.id;
      }

      const generatedCode =
        addEmpCode.trim() || `EMP-${Date.now().toString().slice(-4).toUpperCase()}`;

      // 1. Insert employee record
      const { data: insertedEmp, error: insErr } = await supabase
        .from("employees")
        .insert({
          organization_id: targetOrgId!,
          full_name: addFullName.trim(),
          email: addEmail.trim().toLowerCase(),
          employee_id: generatedCode,
          department: addDept.trim(),
          designation: addDesig.trim(),
          is_active: true,
        })
        .select("id")
        .single();

      if (insErr) throw insErr;

      // 2. Provision login credentials via RPC
      const { error: provErr } = await supabase.rpc("admin_provision_employee_account", {
        _employee_id: insertedEmp.id,
        _password: addPassword.trim(),
      });

      if (provErr) throw provErr;

      setStatusMessage({
        type: "success",
        text: `Employee ${addFullName.trim()} successfully created with login enabled!`,
      });
      setShowAddModal(false);
      setAddFullName("");
      setAddEmail("");
      setAddEmpCode("");
      await fetchEmployees();
    } catch (err: unknown) {
      console.error("Failed to add employee:", err);
      setStatusMessage({ type: "error", text: (err as Error).message });
    } finally {
      setAddingEmp(false);
    }
  };

  // Filtered Roster
  const filteredEmployees = employees.filter((emp) => {
    const matchesSearch =
      emp.full_name.toLowerCase().includes(search.toLowerCase()) ||
      emp.email.toLowerCase().includes(search.toLowerCase()) ||
      emp.employee_id.toLowerCase().includes(search.toLowerCase()) ||
      emp.department.toLowerCase().includes(search.toLowerCase());

    if (!matchesSearch) return false;

    if (statusFilter === "active") return emp.is_active && emp.user_id;
    if (statusFilter === "disabled") return !emp.is_active;
    if (statusFilter === "unlinked") return !emp.user_id;
    return true;
  });

  const totalEmployees = employees.length;
  const activeLogins = employees.filter((e) => e.is_active && e.user_id).length;
  const unlinkedAccounts = employees.filter((e) => !e.user_id).length;

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 rounded-xl">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
                Super Admin Access Control
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Manage who can log into the system, assign system roles, and provision credentials.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            onClick={() => setShowAddModal(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 shadow-sm min-h-[40px]"
          >
            <Plus className="h-4 w-4" />
            <span>Add & Provision Employee</span>
          </Button>
          <Button
            variant="outline"
            onClick={fetchEmployees}
            className="text-xs rounded-xl flex items-center gap-1.5 min-h-[40px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-500 font-medium">Total Staff Records</span>
            <div className="text-2xl font-black text-slate-900 dark:text-slate-100">
              {totalEmployees}
            </div>
          </div>
          <Users className="h-8 w-8 text-blue-500 opacity-80" />
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-500 font-medium">Active Logins Allowed</span>
            <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
              {activeLogins}
            </div>
          </div>
          <UserCheck className="h-8 w-8 text-emerald-500 opacity-80" />
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-500 font-medium">Needs Account Provisioning</span>
            <div className="text-2xl font-black text-amber-600 dark:text-amber-400">
              {unlinkedAccounts}
            </div>
          </div>
          <Key className="h-8 w-8 text-amber-500 opacity-80" />
        </div>
      </div>

      {/* Status Alert Banner */}
      {statusMessage && (
        <div
          className={`p-3.5 rounded-xl text-xs font-medium flex items-center justify-between ${
            statusMessage.type === "success"
              ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
              : "bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
          }`}
        >
          <span>{statusMessage.text}</span>
          <button onClick={() => setStatusMessage(null)} className="opacity-70 hover:opacity-100">
            ×
          </button>
        </div>
      )}

      {/* Segmented Pill Tabs */}
      <div className="inline-flex max-w-full overflow-x-auto scrollbar-none gap-1 p-1 rounded-2xl bg-[var(--app-surface-2)] border border-[var(--app-border)]">
        <button
          onClick={() => setActiveTab("logins")}
          className={`px-3.5 py-2 text-xs rounded-xl whitespace-nowrap flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === "logins"
              ? "bg-[var(--app-surface)] text-[var(--app-text)] font-semibold shadow-2xs"
              : "text-[var(--app-text-muted)] hover:text-[var(--app-text)] font-medium"
          }`}
        >
          <span>Login &amp; Access Control ({employees.length})</span>
        </button>
        <button
          onClick={() => setActiveTab("approvals")}
          className={`px-3.5 py-2 text-xs rounded-xl whitespace-nowrap flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === "approvals"
              ? "bg-[var(--app-surface)] text-[var(--app-text)] font-semibold shadow-2xs"
              : "text-[var(--app-text-muted)] hover:text-[var(--app-text)] font-medium"
          }`}
        >
          <span>Profile Change Approvals</span>
          {changeRequests.filter((r) => r.status === "pending").length > 0 && (
            <Badge className="bg-[var(--app-accent)] text-white text-[10px] px-1.5 py-0 border-0">
              {changeRequests.filter((r) => r.status === "pending").length}
            </Badge>
          )}
        </button>
      </div>

      {activeTab === "logins" && (
        <>
      {/* Filters & Search Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, employee ID, or department..."
            className="pl-9 text-xs rounded-xl"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 text-xs">
          <button
            onClick={() => setStatusFilter("all")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
              statusFilter === "all"
                ? "bg-blue-600 text-white shadow-2xs font-bold"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            }`}
          >
            All Staff ({employees.length})
          </button>
          <button
            onClick={() => setStatusFilter("active")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
              statusFilter === "active"
                ? "bg-emerald-600 text-white shadow-2xs font-bold"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            }`}
          >
            Active Logins ({activeLogins})
          </button>
          <button
            onClick={() => setStatusFilter("unlinked")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
              statusFilter === "unlinked"
                ? "bg-amber-600 text-white shadow-2xs font-bold"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            }`}
          >
            Needs Setup ({unlinkedAccounts})
          </button>
          <button
            onClick={() => setStatusFilter("disabled")}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
              statusFilter === "disabled"
                ? "bg-rose-600 text-white shadow-2xs font-bold"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            }`}
          >
            Blocked
          </button>
        </div>
      </div>

      {/* Desktop Employee Login Management Roster Table */}
      <div className="hidden md:block bg-[var(--app-surface)] rounded-2xl border border-[var(--app-border)] shadow-2xs overflow-hidden">
        <div className="h-[calc(100vh-340px)] min-h-[260px] overflow-y-auto overflow-x-auto themed-scrollbar">
          <table className="w-full text-left text-xs text-[var(--app-text-muted)]">
            <thead className="sticky top-0 z-10 bg-[var(--app-surface-2)] text-[var(--app-text-muted)] uppercase tracking-wider text-[11px] font-bold border-b border-[var(--app-border)]">
              <tr>
                <th className="py-3.5 px-4">Employee</th>
                <th className="py-3.5 px-4">Code & Department</th>
                <th className="py-3.5 px-4">Login Status</th>
                <th className="py-3.5 px-4">System Role</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-blue-500" />
                    <span>Loading employee security directory...</span>
                  </td>
                </tr>
              ) : filteredEmployees.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500">
                    <UserX className="h-10 w-10 mx-auto text-slate-300 dark:text-slate-700 mb-2" />
                    <p className="font-semibold text-sm">No employees match this filter</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Click &ldquo;Add &amp; Provision Employee&rdquo; above to create new staff
                      accounts.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredEmployees.map((emp) => (
                  <tr
                    key={emp.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    {/* Employee Profile */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 flex items-center justify-center font-bold text-xs flex-shrink-0">
                          {emp.full_name
                            .split(" ")
                            .map((n) => n[0])
                            .slice(0, 2)
                            .join("")
                            .toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                            {emp.full_name}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono truncate">
                            {emp.email}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Code & Dept */}
                    <td className="py-3 px-4 font-mono text-[11px]">
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        {emp.employee_id}
                      </div>
                      <div className="text-slate-400 font-sans text-[11px]">{emp.department}</div>
                    </td>

                    {/* Login Status */}
                    <td className="py-3 px-4">
                      {!emp.user_id ? (
                        <Badge
                          variant="outline"
                          className="bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-300 text-[10px]"
                        >
                          No Account Linked
                        </Badge>
                      ) : emp.is_active ? (
                        <Badge className="bg-emerald-600 text-white text-[10px] font-semibold">
                          Login Allowed
                        </Badge>
                      ) : (
                        <Badge className="bg-rose-600 text-white text-[10px] font-semibold">
                          Login Blocked
                        </Badge>
                      )}
                    </td>

                    {/* Role Dropdown */}
                    <td className="py-3 px-4">
                      <select
                        value={emp.role}
                        onChange={(e) => handleChangeRole(emp, e.target.value as UserRole)}
                        disabled={!emp.user_id}
                        className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-800 dark:text-slate-200 focus:outline-hidden focus:ring-1 focus:ring-blue-500 font-medium disabled:opacity-50"
                      >
                        <option value="employee">Employee</option>
                        <option value="hr">HR Operations</option>
                        <option value="admin">Org Admin</option>
                        <option value="hospital_viewer">Hospital Viewer</option>
                        <option value="super_admin">Super Admin</option>
                      </select>
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Toggle Access Switch Button */}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleToggleLoginAccess(emp)}
                          className={`text-xs min-h-[32px] px-2.5 rounded-lg ${
                            emp.is_active
                              ? "text-rose-600 hover:bg-rose-50 border-rose-200 dark:border-rose-900"
                              : "text-emerald-600 hover:bg-emerald-50 border-emerald-200 dark:border-emerald-900"
                          }`}
                          title={emp.is_active ? "Block Login Access" : "Allow Login Access"}
                        >
                          {emp.is_active ? (
                            <>
                              <Lock className="h-3.5 w-3.5 mr-1" />
                              <span>Block</span>
                            </>
                          ) : (
                            <>
                              <Unlock className="h-3.5 w-3.5 mr-1" />
                              <span>Allow</span>
                            </>
                          )}
                        </Button>

                        {/* Toggle View-Only Mode */}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleToggleSelfEdit(emp)}
                          className={`text-xs min-h-[32px] px-2.5 rounded-lg ${
                            emp.can_self_edit
                              ? "text-amber-700 hover:bg-amber-50 border-amber-200 dark:border-amber-900"
                              : "text-teal-700 hover:bg-teal-50 border-teal-200 dark:border-teal-900"
                          }`}
                          title={
                            emp.can_self_edit
                              ? "Lock profile to View-Only (employee can login & view, cannot edit)"
                              : "Allow employee to edit their profile"
                          }
                        >
                          {emp.can_self_edit ? "View-Only" : "Unlock Edit"}
                        </Button>

                        {/* Set / Reset Password Button */}
                        <Button
                          size="sm"
                          onClick={() => {
                            setProvisionEmp(emp);
                            setNewPassword(
                              "Pass" + Math.floor(100000 + Math.random() * 900000) + "!",
                            );
                            setProvisionResult(null);
                          }}
                          className="bg-slate-100 hover:bg-slate-200 text-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 text-xs min-h-[32px] px-2.5 rounded-lg"
                          title="Set or reset login password"
                        >
                          <Key className="h-3.5 w-3.5 mr-1 text-blue-600" />
                          <span>{emp.user_id ? "Reset Password" : "Set Credentials"}</span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Card View for Login & Access Control */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="p-6 text-center text-xs text-[var(--app-text-muted)]">
            Loading employee roster...
          </div>
        ) : filteredEmployees.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--app-text-muted)]">
            No matching employees found.
          </div>
        ) : (
          filteredEmployees.map((emp) => (
            <div
              key={emp.id}
              className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-2xl p-4 space-y-3 shadow-2xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-sm text-[var(--app-text)] truncate">
                    {emp.full_name}
                  </div>
                  <div className="text-[11px] text-[var(--app-text-muted)] truncate">
                    {emp.email}
                  </div>
                  <div className="text-[11px] font-mono text-[var(--app-text-muted)] mt-0.5">
                    {emp.employee_id} · {emp.department}
                  </div>
                </div>
                {emp.is_active ? (
                  emp.user_id ? (
                    <Badge className="bg-emerald-600 text-white text-[10px] shrink-0">
                      Login Allowed
                    </Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      className="text-amber-700 border-amber-300 bg-amber-50 text-[10px] shrink-0"
                    >
                      Needs Setup
                    </Badge>
                  )
                ) : (
                  <Badge className="bg-rose-600 text-white text-[10px] shrink-0">Blocked</Badge>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--app-border)]">
                <select
                  value={emp.role}
                  disabled={!emp.user_id}
                  onChange={(e) => handleRoleChange(emp, e.target.value as UserRole)}
                  className="text-xs px-2.5 py-1.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)] text-[var(--app-text)] disabled:opacity-50"
                >
                  <option value="employee">Employee</option>
                  <option value="hr">HR Operations</option>
                  <option value="org_admin">Org Admin</option>
                  <option value="hospital_viewer">Hospital Staff</option>
                  {currentUserRole === "super_admin" && (
                    <option value="super_admin">Super Admin</option>
                  )}
                </select>

                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleToggleLoginAccess(emp)}
                    className={`text-xs h-8 px-2.5 rounded-xl ${
                      emp.is_active
                        ? "text-rose-600 border-rose-200"
                        : "text-emerald-600 border-emerald-200"
                    }`}
                  >
                    {emp.is_active ? "Block" : "Allow"}
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      setProvisionEmp(emp);
                      setNewPassword("Pass" + Math.floor(100000 + Math.random() * 900000) + "!");
                      setProvisionResult(null);
                    }}
                    className="bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-xs h-8 px-2.5 rounded-xl"
                  >
                    {emp.user_id ? "Reset PW" : "Set Login"}
                  </Button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
        </>
      )}

      {/* Profile Change Approvals Queue */}
      {activeTab === "approvals" && (
        <div className="bg-[var(--app-surface)] rounded-2xl border border-[var(--app-border)] shadow-2xs overflow-hidden">
          <div className="h-[calc(100vh-310px)] min-h-[260px] overflow-y-auto themed-scrollbar p-4 space-y-3">
            {changeRequests.length === 0 ? (
              <div className="py-12 text-center text-xs text-[var(--app-text-muted)]">
                No profile change requests submitted yet. When employees edit their profile details,
                their requests appear here for your approval.
              </div>
            ) : (
              changeRequests.map((req) => (
                <div
                  key={req.id}
                  className="p-4 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)]/50 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-[var(--app-text)]">
                        {req.employee_name}
                      </span>
                      <span className="text-[11px] font-mono text-[var(--app-text-muted)]">
                        ({req.employee_code})
                      </span>
                      <Badge
                        variant="outline"
                        className={
                          req.status === "pending"
                            ? "bg-amber-500/10 text-amber-700 border-amber-500/30 text-[10px]"
                            : req.status === "approved"
                              ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/30 text-[10px]"
                              : "bg-rose-500/10 text-rose-700 border-rose-500/30 text-[10px]"
                        }
                      >
                        {req.status.toUpperCase()}
                      </Badge>
                      <span className="text-[10px] text-[var(--app-text-muted)]">
                        {new Date(req.created_at).toLocaleString()}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {Object.entries(req.proposed_changes).map(([field, nextVal]) => {
                        const prevVal = req.previous_values?.[field];
                        if ((prevVal || "") === (nextVal || "")) return null;
                        return (
                          <div
                            key={field}
                            className="p-2 rounded-lg bg-[var(--app-surface)] border border-[var(--app-border)]"
                          >
                            <span className="text-[10px] uppercase font-bold text-[var(--app-text-muted)] block">
                              {field.replace("_", " ")}
                            </span>
                            <span className="line-through text-[var(--app-text-muted)] mr-2">
                              {prevVal || "—"}
                            </span>
                            <span className="font-semibold text-[var(--app-text)]">
                              → {nextVal || "—"}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {req.reason && (
                      <p className="text-xs text-[var(--app-text-muted)] italic">
                        Employee note: &ldquo;{req.reason}&rdquo;
                      </p>
                    )}
                  </div>

                  {req.status === "pending" && (
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        disabled={reviewingId === req.id}
                        onClick={() => handleReviewChangeRequest(req.id, "approved")}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-9 px-3 rounded-xl"
                      >
                        Approve &amp; Apply
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={reviewingId === req.id}
                        onClick={() => handleReviewChangeRequest(req.id, "rejected")}
                        className="border-rose-300 text-rose-700 hover:bg-rose-50 text-xs h-9 px-3 rounded-xl"
                      >
                        Reject
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Provision Credentials Modal */}
      {provisionEmp && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base flex items-center gap-2">
                <Key className="h-5 w-5 text-blue-600" />
                <span>Login Credentials: {provisionEmp.full_name}</span>
              </h3>
              <button
                onClick={() => setProvisionEmp(null)}
                className="text-slate-400 hover:text-slate-600 text-lg leading-none"
              >
                ×
              </button>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              This provisions or updates login credentials for <strong>{provisionEmp.email}</strong>
              , allowing the employee to immediately sign in to Family.
            </p>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                Assign Login Password:
              </label>
              <div className="flex gap-2">
                <Input
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter temporary password..."
                  className="text-xs font-mono rounded-xl"
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setNewPassword("Pass" + Math.floor(100000 + Math.random() * 900000) + "!")
                  }
                  className="text-xs"
                >
                  Generate
                </Button>
              </div>
            </div>

            {provisionResult ? (
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs space-y-2">
                <div className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300 font-bold">
                  <Check className="h-4 w-4" />
                  <span>Credentials Successfully Provisioned!</span>
                </div>
                <div className="p-2 bg-white dark:bg-slate-900 rounded-lg font-mono text-[11px] text-slate-700 dark:text-slate-300 break-all select-all">
                  Email: {provisionEmp.email}
                  <br />
                  Password: {newPassword}
                  <br />
                  URL: https://manish5476.github.io/EmployeeHealth/#/login
                </div>
                <Button
                  size="sm"
                  onClick={() => {
                    const text = `Hi ${provisionEmp.full_name},\nYour Family login is ready:\nEmail: ${provisionEmp.email}\nPassword: ${newPassword}\nPortal URL: https://manish5476.github.io/EmployeeHealth/#/login`;
                    navigator.clipboard.writeText(text);
                    setCopiedLoginText(true);
                    setTimeout(() => setCopiedLoginText(false), 2000);
                  }}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg"
                >
                  {copiedLoginText ? "Copied to Clipboard!" : "Copy Shareable Login Info"}
                </Button>
              </div>
            ) : (
              <div className="flex items-center justify-end gap-2 pt-2">
                <Button variant="outline" size="sm" onClick={() => setProvisionEmp(null)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={handleProvisionCredentials}
                  disabled={provisioning || !newPassword}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg"
                >
                  {provisioning ? "Saving..." : "Save & Enable Login"}
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick Add Employee & Provision Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleQuickAddEmployee}
            className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4"
          >
            <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base flex items-center gap-2">
                <Plus className="h-5 w-5 text-blue-600" />
                <span>Add Employee & Provision Login</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600 text-lg leading-none"
              >
                ×
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Full Name *
                </label>
                <Input
                  required
                  value={addFullName}
                  onChange={(e) => setAddFullName(e.target.value)}
                  placeholder="e.g. John Doe"
                  className="rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Work Email (Used for Login) *
                </label>
                <Input
                  type="email"
                  required
                  value={addEmail}
                  onChange={(e) => setAddEmail(e.target.value)}
                  placeholder="e.g. john.doe@company.com"
                  className="rounded-xl text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Employee Code
                  </label>
                  <Input
                    value={addEmpCode}
                    onChange={(e) => setAddEmpCode(e.target.value)}
                    placeholder="EMP-1001"
                    className="rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Department
                  </label>
                  <Input
                    value={addDept}
                    onChange={(e) => setAddDept(e.target.value)}
                    placeholder="Operations"
                    className="rounded-xl text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Designation
                </label>
                <Input
                  value={addDesig}
                  onChange={(e) => setAddDesig(e.target.value)}
                  placeholder="Senior Specialist"
                  className="rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Initial Login Password *
                </label>
                <Input
                  required
                  value={addPassword}
                  onChange={(e) => setAddPassword(e.target.value)}
                  placeholder="Enter initial password..."
                  className="rounded-xl text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowAddModal(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={addingEmp || !addFullName || !addEmail || !addPassword}
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg"
              >
                {addingEmp ? "Creating..." : "Create & Provision Account"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
