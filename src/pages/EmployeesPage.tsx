import React, { useState, useEffect, useRef } from "react";
import { Link } from "@tanstack/react-router";
import {
  Camera,
  Check,
  Users,
  Search,
  UserPlus,
  Upload,
  ChevronLeft,
  ChevronRight,
  Database,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  Loader2,
  Download,
} from "lucide-react";
import { EmployeeQuickDrawer } from "@/components/directory/EmployeeQuickDrawer";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { uploadProfilePhotoToSupabase } from "@/lib/image-upload";
import {
  convertGridToEmployees,
  downloadEmployeeImportTemplate,
  parseDelimitedRows,
  parseEmployeeImportFile,
  type ParsedEmployeeImportRow,
} from "@/lib/excel-import";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface EmployeeRow {
  id: string;
  employee_id: string;
  full_name: string;
  email: string;
  department: string;
  designation: string;
  is_active: boolean;
  created_at: string;
  photo_url?: string | null;
}

export const EmployeesPage: React.FC = () => {
  const { user, organizationId, role, loading: authLoading } = useAuth();
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [searchMode, setSearchMode] = useState<"api" | "local">("api");
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [totalCount, setTotalCount] = useState(0);
  const [allDepartments, setAllDepartments] = useState<string[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [drawerEmployeeId, setDrawerEmployeeId] = useState<string | null>(null);
  const [uploadingEmpId, setUploadingEmpId] = useState<string | null>(null);
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetEmpRef = useRef<EmployeeRow | null>(null);

  // New employee form
  const [fullName, setFullName] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [email, setEmail] = useState("");
  const [department, setDepartment] = useState("");
  const [designation, setDesignation] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [bloodGroup, setBloodGroup] = useState("O+");
  const [phone, setPhone] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [officePhone, setOfficePhone] = useState("");
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);

  // Excel / CSV content
  const [csvText, setCsvText] = useState("");
  const [csvStatus, setCsvStatus] = useState<string | null>(null);
  const [parsedImportRows, setParsedImportRows] = useState<ParsedEmployeeImportRow[]>([]);
  const [importFileName, setImportFileName] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchEmployees = async () => {
    setLoading(true);
    try {
      let query = supabase
        .from("employees")
        .select(
          "id, employee_id, full_name, email, department, designation, is_active, created_at, photo_url",
          {
            count: "exact",
          },
        )
        .is("deleted_at", null)
        .order("created_at", { ascending: false });

      if (role === "employee" && user?.id) {
        query = query.eq("user_id", user.id);
      } else if (organizationId) {
        query = query.eq("organization_id", organizationId);
      }

      if (searchMode === "api") {
        if (departmentFilter !== "all") {
          query = query.eq("department", departmentFilter);
        }
        if (debouncedSearch) {
          const safe = debouncedSearch.replace(/,/g, " ");
          query = query.or(
            `full_name.ilike.%${safe}%,email.ilike.%${safe}%,employee_id.ilike.%${safe}%,department.ilike.%${safe}%,designation.ilike.%${safe}%`,
          );
        }
        const from = (page - 1) * pageSize;
        const to = from + pageSize - 1;
        query = query.range(from, to);
      } else {
        query = query.limit(1000);
      }

      const { data, count, error } = await query;
      if (error) throw error;
      const rows = data || [];
      setEmployees(rows);
      setTotalCount(count ?? rows.length);
      setAllDepartments((prev) => {
        const merged = new Set([...prev, ...rows.map((r) => r.department).filter(Boolean)]);
        return Array.from(merged);
      });
    } catch (e) {
      console.error("Failed to fetch employees:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authLoading) return;
    void fetchEmployees();
  }, [organizationId, authLoading, searchMode]);

  useEffect(() => {
    if (authLoading || searchMode !== "api") return;
    void fetchEmployees();
  }, [page, departmentFilter, debouncedSearch]);

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName || !email) return;

    setSaving(true);
    try {
      // Find org id
      let targetOrgId = organizationId;
      if (!targetOrgId) {
        const { data: orgs } = await supabase.from("organizations").select("id").limit(1).single();
        targetOrgId = orgs?.id;
      }

      const baseRow = {
        organization_id: targetOrgId!,
        full_name: fullName.trim(),
        employee_id: employeeId.trim() || `EMP-${Date.now().toString().slice(-4)}`,
        email: email.trim().toLowerCase(),
        department: department.trim() || "General",
        designation: designation.trim() || "Staff",
        phone: phone.trim() || null,
      };

      const extendedRow = {
        ...baseRow,
        date_of_birth: dateOfBirth || null,
        blood_group: bloodGroup || null,
        emergency_phone: emergencyPhone.trim() || null,
        office_phone: officePhone.trim() || null,
        address: address.trim() || null,
      };

      let { error } = await supabase.from("employees").insert(extendedRow);
      if (error && error.message.includes("column")) {
        ({ error } = await supabase.from("employees").insert(baseRow));
      }

      if (error) throw error;

      setShowAddModal(false);
      setFullName("");
      setEmployeeId("");
      setEmail("");
      setDepartment("");
      setDesignation("");
      setDateOfBirth("");
      setBloodGroup("O+");
      setPhone("");
      setEmergencyPhone("");
      setOfficePhone("");
      setAddress("");
      await fetchEmployees();
    } catch (err: unknown) {
      alert(`Error creating employee: ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleImportFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvStatus("Parsing spreadsheet...");
    try {
      const result = await parseEmployeeImportFile(file);
      setImportFileName(file.name);
      setParsedImportRows(result.rows);
      setCsvText("");
      setCsvStatus(
        `✅ Parsed ${result.rows.length} member${result.rows.length === 1 ? "" : "s"} from ${file.name}${
          result.skippedCount > 0 ? ` (${result.skippedCount} incomplete rows skipped)` : ""
        }.`,
      );
    } catch (err: unknown) {
      setParsedImportRows([]);
      setImportFileName(null);
      setCsvStatus(`❌ ${(err as Error).message}`);
    } finally {
      e.target.value = "";
    }
  };

  const handleCsvTextChanged = (val: string) => {
    setCsvText(val);
    setImportFileName(null);
    if (!val.trim()) {
      setParsedImportRows([]);
      setCsvStatus(null);
      return;
    }
    try {
      const grid = parseDelimitedRows(val);
      const res = convertGridToEmployees(grid);
      setParsedImportRows(res.rows);
      setCsvStatus(
        res.rows.length > 0
          ? `✅ Detected ${res.rows.length} valid row${res.rows.length === 1 ? "" : "s"}.`
          : null,
      );
    } catch (err: unknown) {
      setParsedImportRows([]);
      setCsvStatus(`⚠️ ${(err as Error).message}`);
    }
  };

  const handleCsvImport = async () => {
    if (parsedImportRows.length === 0) return;
    setSaving(true);
    setCsvStatus(`Importing ${parsedImportRows.length} member records...`);

    try {
      let targetOrgId = organizationId;
      if (!targetOrgId) {
        const { data: orgs } = await supabase.from("organizations").select("id").limit(1).single();
        targetOrgId = orgs?.id;
      }

      const payload = parsedImportRows.map((r) => ({
        organization_id: targetOrgId!,
        full_name: r.full_name,
        email: r.email,
        employee_id: r.employee_id,
        department: r.department,
        designation: r.designation,
        phone: r.phone,
        location: r.location,
        date_of_birth: r.date_of_birth,
        blood_group: r.blood_group,
        emergency_phone: r.emergency_phone,
        office_phone: r.office_phone,
        address: r.address,
        is_active: true,
      }));

      let { error } = await supabase.from("employees").insert(payload);
      if (error && error.message.includes("column")) {
        const basePayload = parsedImportRows.map((r) => ({
          organization_id: targetOrgId!,
          full_name: r.full_name,
          email: r.email,
          employee_id: r.employee_id,
          department: r.department,
          designation: r.designation,
          phone: r.phone,
          location: r.location,
          is_active: true,
        }));
        ({ error } = await supabase.from("employees").insert(basePayload));
      }
      if (error) throw error;

      setCsvStatus(`✅ Successfully imported ${payload.length} member records.`);
      setCsvText("");
      setParsedImportRows([]);
      setImportFileName(null);
      setTimeout(() => {
        setShowCsvModal(false);
        setCsvStatus(null);
        fetchEmployees();
      }, 1400);
    } catch (err: unknown) {
      setCsvStatus(`❌ Import error: ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const departments =
    allDepartments.length > 0
      ? allDepartments
      : Array.from(new Set(employees.map((e) => e.department).filter(Boolean)));

  const filtered =
    searchMode === "api"
      ? employees
      : employees.filter((e) => {
          const matchesSearch =
            e.full_name.toLowerCase().includes(search.toLowerCase()) ||
            e.email.toLowerCase().includes(search.toLowerCase()) ||
            e.employee_id.toLowerCase().includes(search.toLowerCase());
          const matchesDept = departmentFilter === "all" || e.department === departmentFilter;
          return matchesSearch && matchesDept;
        });

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const canManage =
    role === "admin" || role === "org_admin" || role === "super_admin" || role === "hr";

  return (
    <div className="space-y-6">
      {/* Top Banner & Actions */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-[var(--app-border)]">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--app-text)] tracking-tight flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-[var(--app-accent-soft)] flex items-center justify-center text-[var(--app-accent-text)]">
              <Users className="h-4 w-4" />
            </div>
            Member Directory
          </h1>
          <p className="text-[var(--app-text-muted)] text-sm mt-1">
            Manage organizational & family member records, designations, and clinical access profiles.
          </p>
        </div>

        {canManage && (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => setShowCsvModal(true)}
              className="text-xs min-h-[38px] flex items-center gap-1.5 border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-text)] hover:bg-[var(--app-surface-2)] font-medium rounded-xl"
            >
              <Upload className="h-3.5 w-3.5 text-[var(--app-text-muted)]" /> Excel / CSV Import
            </Button>
            <Button
              onClick={() => setShowAddModal(true)}
              className="bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-xs min-h-[38px] flex items-center gap-1.5 font-medium shadow-xs rounded-xl"
            >
              <UserPlus className="h-3.5 w-3.5" /> Add Member
            </Button>
          </div>
        )}
      </div>

      {photoNotice && (
        <div className="px-4 py-2.5 rounded-xl bg-[var(--app-accent-soft)] border border-[var(--app-accent)]/25 text-xs font-medium text-[var(--app-accent-text)] flex items-center justify-between">
          <span>{photoNotice}</span>
          <button
            type="button"
            onClick={() => setPhotoNotice(null)}
            className="text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
        <div className="lg:col-span-6 relative">
          <Search className="h-4 w-4 absolute left-3 top-3 text-[var(--app-text-muted)]" />
          <Input
            placeholder={
              searchMode === "api"
                ? "Live API search by name, email, ID, dept..."
                : "Filter loaded members by name, email, or ID..."
            }
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-10 border-[var(--app-border)] bg-[var(--app-surface)] rounded-xl text-sm"
          />
        </div>
        <div className="lg:col-span-3">
          <select
            value={departmentFilter}
            onChange={(e) => {
              setDepartmentFilter(e.target.value);
              setPage(1);
            }}
            className="w-full h-10 px-3 border border-[var(--app-border)] rounded-xl bg-[var(--app-surface)] text-sm text-[var(--app-text)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]"
          >
            <option value="all">
              All Departments ({searchMode === "api" ? totalCount : employees.length})
            </option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
        <div className="lg:col-span-3 flex items-center justify-end">
          <div
            className="w-full grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] text-xs"
            title="Choose between Live API search (best for large datasets) or In-Memory filtering of loaded records"
          >
            <button
              type="button"
              onClick={() => {
                setSearchMode("api");
                setPage(1);
              }}
              className={`h-8 rounded-lg font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                searchMode === "api"
                  ? "bg-[var(--app-accent-soft)] text-[var(--app-accent-text)] font-semibold shadow-2xs"
                  : "text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              Live API
            </button>
            <button
              type="button"
              onClick={() => setSearchMode("local")}
              className={`h-8 rounded-lg font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                searchMode === "local"
                  ? "bg-[var(--app-accent-soft)] text-[var(--app-accent-text)] font-semibold shadow-2xs"
                  : "text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              Loaded Data
            </button>
          </div>
        </div>
      </div>

      {/* Desktop Fixed-Height Scrollable Grid View */}
      <div className="hidden md:block bg-[var(--app-surface)] rounded-2xl border border-[var(--app-border)] shadow-2xs overflow-hidden">
        <div className="h-[calc(100vh-310px)] min-h-[280px] overflow-y-auto overflow-x-auto themed-scrollbar">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-[var(--app-surface-2)] border-b border-[var(--app-border)]">
              <tr className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                <th className="py-3 px-4">Member</th>
                <th className="py-3 px-4">Member Code</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Designation</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
          <tbody className="divide-y divide-[var(--app-border)] text-sm">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-[var(--app-text-muted)]">
                  Loading employee records...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-[var(--app-text-muted)]">
                  No matching employees found.
                </td>
              </tr>
            ) : (
              filtered.map((emp) => (
                <tr
                  key={emp.id}
                  onClick={() => setDrawerEmployeeId(emp.id)}
                  className="hover:bg-[var(--app-surface-2)]/60 transition-colors cursor-pointer"
                >
                  <td className="py-3 px-4 font-semibold text-[var(--app-text)]">
                    <div>{emp.full_name}</div>
                    <div className="text-xs font-normal text-[var(--app-text-muted)]">{emp.email}</div>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-[var(--app-text-muted)]">{emp.employee_id}</td>
                  <td className="py-3 px-4 text-[var(--app-text)]">{emp.department}</td>
                  <td className="py-3 px-4 text-[var(--app-text)]">{emp.designation}</td>
                  <td className="py-3 px-4">
                    <Badge
                      variant="outline"
                      className={
                        emp.is_active !== false
                          ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/30 text-[11px] font-medium"
                          : "bg-rose-500/10 text-rose-600 border-rose-500/30 text-[11px] font-medium"
                      }
                    >
                      {emp.is_active !== false ? "Active" : "Inactive"}
                    </Badge>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div
                      className="inline-flex items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={uploadingEmpId === emp.id}
                        onClick={() => {
                          uploadTargetEmpRef.current = emp;
                          photoInputRef.current?.click();
                        }}
                        title={
                          emp.photo_url
                            ? "Photo uploaded — click to replace (no preview to save egress)"
                            : "Upload compressed photo"
                        }
                        className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-1.5 rounded-lg border min-h-[32px] transition-colors cursor-pointer ${
                          emp.photo_url
                            ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
                            : "border-[var(--app-border)] text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)]"
                        }`}
                      >
                        {uploadingEmpId === emp.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Camera className="h-3.5 w-3.5" />
                        )}
                        {emp.photo_url && <Check className="h-3 w-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDrawerEmployeeId(emp.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--app-text)] hover:text-[var(--app-accent-text)] px-2.5 py-1.5 rounded-lg border border-[var(--app-border)] hover:bg-[var(--app-accent-soft)] min-h-[32px] transition-colors cursor-pointer"
                      >
                        Quick View
                        <ChevronRight className="h-3 w-3 text-[var(--app-text-muted)]" />
                      </button>
                      <Link
                        to={`/employees/${emp.id}`}
                        title="Open full page"
                        className="inline-flex items-center justify-center p-1.5 rounded-lg border border-[var(--app-border)] text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] min-h-[32px] transition-colors"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        </div>
        {searchMode === "api" && (
          <div className="px-4 py-2.5 border-t border-[var(--app-border)] bg-[var(--app-surface-2)]/50 flex items-center justify-between text-xs text-[var(--app-text-muted)]">
            <span>
              Showing {filtered.length} of {totalCount} records · Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-7 px-2.5 text-xs"
              >
                <ChevronLeft className="h-3.5 w-3.5 mr-1" /> Prev
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-7 px-2.5 text-xs"
              >
                Next <ChevronRight className="h-3.5 w-3.5 ml-1" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Mobile Cards View */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="p-6 text-center text-slate-400">Loading directory...</div>
        ) : filtered.length === 0 ? (
          <div className="p-6 text-center text-slate-500">No matching records.</div>
        ) : (
          filtered.map((emp) => (
            <div
              key={emp.id}
              onClick={() => setDrawerEmployeeId(emp.id)}
              className="block bg-[var(--app-surface)] border border-[var(--app-border)] rounded-xl p-4 shadow-sm hover:border-[var(--app-accent)] transition-colors cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-[var(--app-text)] text-base">{emp.full_name}</h3>
                  <p className="text-xs text-[var(--app-accent-text)] font-medium">
                    {emp.designation} • {emp.department}
                  </p>
                  <p className="text-xs text-[var(--app-text-muted)] font-mono mt-0.5">{emp.employee_id}</p>
                </div>
                <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    disabled={uploadingEmpId === emp.id}
                    onClick={() => {
                      uploadTargetEmpRef.current = emp;
                      photoInputRef.current?.click();
                    }}
                    title={emp.photo_url ? "Replace photo" : "Upload photo"}
                    className={`p-1.5 rounded-lg border ${
                      emp.photo_url
                        ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700"
                        : "border-[var(--app-border)] text-[var(--app-text-muted)]"
                    }`}
                  >
                    {uploadingEmpId === emp.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Camera className="h-4 w-4" />
                    )}
                  </button>
                  <Link
                    to={`/employees/${emp.id}`}
                    title="Open full page"
                    className="p-1.5 rounded-lg border border-[var(--app-border)] text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </Link>
                  <ChevronRight className="h-5 w-5 text-[var(--app-text-muted)]" />
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Add Employee Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-[var(--app-surface)] rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-[var(--app-border)] space-y-4 max-h-[90vh] overflow-y-auto themed-scrollbar">
            <h2 className="font-display text-xl font-bold text-[var(--app-text)]">
              Add New Member
            </h2>
            <form onSubmit={handleCreateEmployee} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-[var(--app-text)] block mb-1">
                    Full Name *
                  </label>
                  <Input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Dr. Jane Doe"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[var(--app-text)] block mb-1">
                    Email Address *
                  </label>
                  <Input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="jane@hospital.org"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-[var(--app-text)] block mb-1">
                    Employee Code
                  </label>
                  <Input
                    value={employeeId}
                    onChange={(e) => setEmployeeId(e.target.value)}
                    placeholder="EMP-1024"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[var(--app-text)] block mb-1">
                    Department
                  </label>
                  <Input
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="Cardiology"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="font-semibold text-[var(--app-text)] block mb-1">
                    Designation
                  </label>
                  <Input
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder="Chief Nurse"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-[var(--app-text)] block mb-1">
                    Date of Birth
                  </label>
                  <Input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                  />
                </div>
                <div>
                  <label className="font-semibold text-[var(--app-text)] block mb-1">
                    Blood Group
                  </label>
                  <select
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value)}
                    className="w-full h-10 px-2.5 border border-[var(--app-border)] bg-[var(--app-surface)] rounded-md text-xs"
                  >
                    <option value="O+">O+</option>
                    <option value="O-">O-</option>
                    <option value="A+">A+</option>
                    <option value="A-">A-</option>
                    <option value="B+">B+</option>
                    <option value="B-">B-</option>
                    <option value="AB+">AB+</option>
                    <option value="AB-">AB-</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-[var(--app-text)] block mb-1">
                    Mobile Number
                  </label>
                  <Input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[var(--app-text)] block mb-1">
                    Emergency Mobile
                  </label>
                  <Input
                    value={emergencyPhone}
                    onChange={(e) => setEmergencyPhone(e.target.value)}
                    placeholder="+91 98765 00001"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[var(--app-text)] block mb-1">
                    Office Phone
                  </label>
                  <Input
                    value={officePhone}
                    onChange={(e) => setOfficePhone(e.target.value)}
                    placeholder="022-40001234"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-[var(--app-text)] block mb-1">Address</label>
                <Input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, City, State, PIN"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-[var(--app-border)]">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddModal(false)}
                  className="text-xs h-10 px-4 rounded-xl"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={saving}
                  className="bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white font-medium text-xs h-10 px-4 rounded-xl shadow-xs"
                >
                  {saving ? "Saving..." : "Create Member"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel / CSV Import Modal */}
      {showCsvModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[var(--app-surface)] rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl border border-[var(--app-border)] space-y-4 max-h-[90vh] overflow-y-auto themed-scrollbar">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--app-text)] flex items-center gap-2">
                  <FileSpreadsheet className="h-5 w-5 text-[var(--app-accent)] shrink-0" />
                  <span>Bulk Excel (.xlsx) &amp; CSV Import</span>
                </h2>
                <p className="text-xs text-[var(--app-text-muted)] mt-1">
                  Upload an Excel Workbook (`.xlsx`) or `.csv` file. Columns auto-map to the Family
                  schema (`full_name`, `email`, `employee_id`, `department`, `designation`,
                  `phone`, `location`).
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={downloadEmployeeImportTemplate}
                className="text-xs h-8 px-3 rounded-lg shrink-0 flex items-center justify-center gap-1.5 w-full sm:w-auto"
              >
                <Download className="h-3.5 w-3.5" /> .xlsx Template
              </Button>
            </div>

            {/* File Picker */}
            <label className="flex flex-col items-center justify-center gap-1.5 p-4 border-2 border-dashed border-[var(--app-border)] rounded-xl bg-[var(--app-surface-2)]/50 hover:border-[var(--app-accent)] transition-colors cursor-pointer text-center">
              <Upload className="h-5 w-5 text-[var(--app-accent)]" />
              <span className="text-xs font-semibold text-[var(--app-text)]">
                {importFileName
                  ? `Selected: ${importFileName}`
                  : "Click to upload Excel (.xlsx) or CSV (.csv)"}
              </span>
              <span className="text-[11px] text-[var(--app-text-muted)]">
                Supports standard Excel Workbooks (.xlsx), CSV, and TSV
              </span>
              <input
                type="file"
                accept=".xlsx,.csv,.tsv"
                onChange={handleImportFileSelected}
                className="hidden"
              />
            </label>

            {/* Or Paste CSV */}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-[var(--app-text-muted)] block">
                Or paste CSV / Excel rows directly:
              </label>
              <textarea
                rows={4}
                value={csvText}
                onChange={(e) => handleCsvTextChanged(e.target.value)}
                placeholder="full_name, email, employee_id, department, designation, phone, location&#10;Alice Smith, alice@org.in, EMP-101, Cardiology, Senior Doctor, +91 9876543210, Mumbai"
                className="w-full p-3 font-mono text-xs border border-[var(--app-border)] bg-[var(--app-surface)] rounded-xl focus:ring-2 focus:ring-[var(--app-accent)] focus:outline-none"
              />
            </div>

            {csvStatus && (
              <div className="text-xs font-medium text-[var(--app-text)] bg-[var(--app-surface-2)] px-3 py-2 rounded-lg border border-[var(--app-border)]">
                {csvStatus}
              </div>
            )}

            {/* Parsed Rows Preview */}
            {parsedImportRows.length > 0 && (
              <div className="border border-[var(--app-border)] rounded-xl overflow-hidden">
                <div className="max-h-40 overflow-y-auto themed-scrollbar">
                  <table className="w-full text-left text-[11px] border-collapse">
                    <thead className="sticky top-0 bg-[var(--app-surface-2)] border-b border-[var(--app-border)] text-[var(--app-text-muted)] uppercase">
                      <tr>
                        <th className="py-1.5 px-2.5">Name</th>
                        <th className="py-1.5 px-2.5">Email</th>
                        <th className="py-1.5 px-2.5">Code</th>
                        <th className="py-1.5 px-2.5">Dept</th>
                        <th className="py-1.5 px-2.5">Designation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--app-border)]">
                      {parsedImportRows.slice(0, 20).map((row, idx) => (
                        <tr key={idx}>
                          <td className="py-1.5 px-2.5 font-medium">{row.full_name}</td>
                          <td className="py-1.5 px-2.5 font-mono">{row.email}</td>
                          <td className="py-1.5 px-2.5 font-mono">{row.employee_id}</td>
                          <td className="py-1.5 px-2.5">{row.department}</td>
                          <td className="py-1.5 px-2.5">{row.designation}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-[var(--app-border)] pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowCsvModal(false);
                  setParsedImportRows([]);
                  setImportFileName(null);
                  setCsvStatus(null);
                }}
                className="text-xs h-10 px-4 rounded-xl"
              >
                Close
              </Button>
              <Button
                onClick={handleCsvImport}
                disabled={saving || parsedImportRows.length === 0}
                className="bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white font-medium text-xs h-10 px-4 rounded-xl shadow-xs"
              >
                {saving
                  ? "Importing..."
                  : `Import ${parsedImportRows.length || ""} Member${parsedImportRows.length === 1 ? "" : "s"}`}
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* Hidden Photo Upload Input (No preview rendered in directory to save egress) */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          const target = uploadTargetEmpRef.current;
          if (!file || !target) return;
          setUploadingEmpId(target.id);
          setPhotoNotice(null);
          try {
            const { url, storedInSupabase } = await uploadProfilePhotoToSupabase(
              file,
              "employees",
              target.id,
              target.photo_url,
            );
            if (storedInSupabase) {
              const { error: upErr } = await supabase
                .from("employees")
                .update({ photo_url: url, updated_at: new Date().toISOString() })
                .eq("id", target.id);
              if (upErr) throw upErr;
            }
            setEmployees((prev) =>
              prev.map((row) => (row.id === target.id ? { ...row, photo_url: url } : row)),
            );
            setPhotoNotice(
              storedInSupabase
                ? `✅ Photo compressed & uploaded to Supabase bucket for ${target.full_name}.`
                : `⚠️ Photo compressed locally (run profile_photos migration to store in bucket).`,
            );
            setTimeout(() => setPhotoNotice(null), 4000);
          } catch (err) {
            setPhotoNotice(`❌ Photo upload failed: ${(err as Error).message}`);
          } finally {
            setUploadingEmpId(null);
          }
        }}
      />

      {/* Member Quick-View & Edit Side Drawer */}
      <EmployeeQuickDrawer
        employeeId={drawerEmployeeId}
        onClose={() => setDrawerEmployeeId(null)}
        onSaved={() => void fetchEmployees()}
      />
    </div>
  );
};
