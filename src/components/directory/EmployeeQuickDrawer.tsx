import React, { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  Camera,
  ExternalLink,
  HeartPulse,
  Loader2,
  Mail,
  Phone,
  Pill,
  Save,
  User,
  Users,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { uploadProfilePhotoToSupabase } from "@/lib/image-upload";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export interface DrawerEmployeeSummary {
  id: string;
  employee_id: string;
  full_name: string;
  email: string;
  department: string;
  designation: string;
  is_active: boolean;
  user_id?: string | null;
  phone?: string | null;
  emergency_phone?: string | null;
  office_phone?: string | null;
  date_of_birth?: string | null;
  blood_group?: string | null;
  address?: string | null;
  location?: string | null;
  photo_url?: string | null;
}

interface EmployeeQuickDrawerProps {
  employeeId: string | null;
  onClose: () => void;
  onSaved: () => void;
}

interface ClinicalSnapshot {
  bloodGroup: string;
  allergies: Array<{ id: string; allergen: string; severity?: string | null }>;
  conditions: Array<{ id: string; condition_name: string }>;
  medications: Array<{ id: string; name: string; dose?: string | null }>;
  family: Array<{ id: string; full_name: string; relation: string; blood_group?: string | null }>;
}

const BLOOD_GROUPS = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"];

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || "")
      .join("") || "ID"
  );
}

export const EmployeeQuickDrawer: React.FC<EmployeeQuickDrawerProps> = ({
  employeeId,
  onClose,
  onSaved,
}) => {
  const [tab, setTab] = useState<"profile" | "clinical">("profile");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [notice, setNotice] = useState<{ text: string; kind: "success" | "error" } | null>(null);

  const [emp, setEmp] = useState<DrawerEmployeeSummary | null>(null);
  const [clinical, setClinical] = useState<ClinicalSnapshot>({
    bloodGroup: "O+",
    allergies: [],
    conditions: [],
    medications: [],
    family: [],
  });

  // Editable form state
  const [fullName, setFullName] = useState("");
  const [empCode, setEmpCode] = useState("");
  const [email, setEmail] = useState("");
  const [department, setDepartment] = useState("");
  const [designation, setDesignation] = useState("");
  const [phone, setPhone] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [officePhone, setOfficePhone] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [bloodGroup, setBloodGroup] = useState("O+");
  const [address, setAddress] = useState("");
  const [location, setLocation] = useState("");
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    if (!employeeId) {
      setEmp(null);
      return;
    }

    let cancelled = false;
    const loadDetails = async () => {
      setLoading(true);
      setNotice(null);
      try {
        const { data, error } = await supabase
          .from("employees")
          .select("*")
          .eq("id", employeeId)
          .maybeSingle();

        if (error) throw error;
        if (!data || cancelled) return;

        const row = data as DrawerEmployeeSummary;
        setEmp(row);
        setFullName(row.full_name || "");
        setEmpCode(row.employee_id || "");
        setEmail(row.email || "");
        setDepartment(row.department || "");
        setDesignation(row.designation || "");
        setPhone(row.phone || "");
        setEmergencyPhone(row.emergency_phone || "");
        setOfficePhone(row.office_phone || "");
        setDateOfBirth(row.date_of_birth ? String(row.date_of_birth).slice(0, 10) : "");
        setBloodGroup(row.blood_group || "O+");
        setAddress(row.address || "");
        setLocation(row.location || "");
        setIsActive(row.is_active !== false);

        // Fetch clinical & family snapshot in parallel
        const filterExpr = row.user_id
          ? `employee_id.eq.${row.id},owner_user_id.eq.${row.user_id}`
          : `employee_id.eq.${row.id}`;
        const famFilter = row.user_id
          ? `employee_id.eq.${row.id},user_id.eq.${row.user_id}`
          : `employee_id.eq.${row.id}`;

        const [medRes, algRes, condRes, medsRes, famRes] = await Promise.all([
          supabase
            .from("medical_profiles")
            .select("blood_group")
            .or(filterExpr)
            .is("deleted_at", null)
            .limit(1)
            .maybeSingle(),
          supabase
            .from("allergies")
            .select("id, allergen, severity")
            .or(filterExpr)
            .is("deleted_at", null)
            .limit(8),
          supabase
            .from("conditions")
            .select("id, condition_name")
            .or(filterExpr)
            .is("deleted_at", null)
            .limit(8),
          supabase
            .from("medications")
            .select("id, name, dose")
            .or(filterExpr)
            .is("deleted_at", null)
            .limit(8),
          supabase
            .from("family_members")
            .select("id, full_name, relation, blood_group")
            .or(famFilter)
            .is("deleted_at", null)
            .order("created_at", { ascending: true }),
        ]);

        if (cancelled) return;
        const resolvedBlood = medRes.data?.blood_group || row.blood_group || "O+";
        setBloodGroup(resolvedBlood);
        setClinical({
          bloodGroup: resolvedBlood,
          allergies: (algRes.data as ClinicalSnapshot["allergies"]) || [],
          conditions: (condRes.data as ClinicalSnapshot["conditions"]) || [],
          medications: (medsRes.data as ClinicalSnapshot["medications"]) || [],
          family: (famRes.data as ClinicalSnapshot["family"]) || [],
        });
      } catch (err) {
        console.error("Quick drawer load failed:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadDetails();
    return () => {
      cancelled = true;
    };
  }, [employeeId]);

  if (!employeeId) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emp || !fullName.trim()) return;
    setSaving(true);
    setNotice(null);

    try {
      const { error } = await supabase
        .from("employees")
        .update({
          full_name: fullName.trim(),
          employee_id: empCode.trim() || emp.employee_id,
          email: email.trim().toLowerCase(),
          department: department.trim() || "General",
          designation: designation.trim() || "Staff",
          phone: phone.trim() || null,
          emergency_phone: emergencyPhone.trim() || null,
          office_phone: officePhone.trim() || null,
          date_of_birth: dateOfBirth || null,
          blood_group: bloodGroup || null,
          address: address.trim() || null,
          location: location.trim() || null,
          is_active: isActive,
        })
        .eq("id", emp.id);

      if (error) throw error;

      // Also sync medical_profiles.blood_group if a profile exists
      await supabase
        .from("medical_profiles")
        .update({ blood_group: bloodGroup })
        .eq("employee_id", emp.id);

      setNotice({ text: "Member details saved.", kind: "success" });
      onSaved();
    } catch (err) {
      setNotice({ text: (err as Error).message || "Failed to save changes.", kind: "error" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px] transition-opacity"
      />

      {/* Slide-Over Panel */}
      <aside className="relative z-10 w-full max-w-xl bg-[var(--app-surface)] text-[var(--app-text)] border-l border-[var(--app-border)] shadow-2xl flex flex-col h-full animate-in slide-in-from-right duration-200">
        {/* Top Header */}
        <div className="px-5 py-4 border-b border-[var(--app-border)] flex items-start justify-between gap-3 bg-[var(--app-surface)]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              disabled={!emp || uploadingPhoto}
              onClick={() => photoInputRef.current?.click()}
              title="Upload compressed profile photo"
              className="group relative h-11 w-11 rounded-xl overflow-hidden bg-[var(--app-accent-soft)] text-[var(--app-accent-text)] font-bold text-sm flex items-center justify-center shrink-0 border border-[var(--app-accent)]/25 cursor-pointer"
            >
              {emp?.photo_url ? (
                <img src={emp.photo_url} alt={emp.full_name} className="h-full w-full object-cover" />
              ) : (
                <span>{emp ? getInitials(emp.full_name) : "..."}</span>
              )}
              <span className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                {uploadingPhoto ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Camera className="h-4 w-4" />
                )}
              </span>
            </button>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file || !emp) return;
                setUploadingPhoto(true);
                setNotice(null);
                try {
                  const { url, storedInSupabase } = await uploadProfilePhotoToSupabase(
                    file,
                    "employees",
                    emp.id,
                    emp.photo_url,
                  );
                  if (storedInSupabase) {
                    const { error: upErr } = await supabase
                      .from("employees")
                      .update({ photo_url: url, updated_at: new Date().toISOString() })
                      .eq("id", emp.id);
                    if (upErr) throw upErr;
                  }
                  setEmp((prev) => (prev ? { ...prev, photo_url: url } : prev));
                  setNotice({
                    text: storedInSupabase
                      ? "Profile photo compressed & saved to Supabase."
                      : "Profile photo compressed (run photo migration for cloud storage).",
                    kind: "success",
                  });
                  onSaved();
                } catch (err) {
                  setNotice({ text: (err as Error).message, kind: "error" });
                } finally {
                  setUploadingPhoto(false);
                }
              }}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-[var(--app-text)] truncate">
                  {emp?.full_name || "Loading member..."}
                </h2>
                {emp && (
                  <Badge
                    variant="outline"
                    className={
                      isActive
                        ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/30 text-[10px]"
                        : "bg-rose-500/10 text-rose-600 border-rose-500/30 text-[10px]"
                    }
                  >
                    {isActive ? "Active" : "Inactive"}
                  </Badge>
                )}
              </div>
              <p className="text-xs text-[var(--app-text-muted)] font-mono truncate">
                {emp ? `${emp.employee_id} · ${emp.department || "General"}` : "Fetching record..."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Link
              to={`/employees/${employeeId}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--app-surface-2)] hover:bg-[var(--app-accent-soft)] text-[var(--app-text)] hover:text-[var(--app-accent-text)] border border-[var(--app-border)] transition-colors"
              title="Open full member page"
            >
              <span>Full Page</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] cursor-pointer"
              aria-label="Close drawer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Segmented Tabs */}
        <div className="px-5 py-2.5 border-b border-[var(--app-border)] bg-[var(--app-bg)]/50">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)]">
            <button
              type="button"
              onClick={() => setTab("profile")}
              className={`py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                tab === "profile"
                  ? "bg-[var(--app-surface)] text-[var(--app-text)] shadow-sm"
                  : "text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
              }`}
            >
              <User className="h-3.5 w-3.5" />
              Quick Edit Profile
            </button>
            <button
              type="button"
              onClick={() => setTab("clinical")}
              className={`py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                tab === "clinical"
                  ? "bg-[var(--app-surface)] text-[var(--app-text)] shadow-sm"
                  : "text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
              }`}
            >
              <HeartPulse className="h-3.5 w-3.5" />
              Health &amp; Family ({clinical.family.length})
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-[var(--app-text-muted)]">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--app-accent)]" />
              Loading member details...
            </div>
          ) : tab === "profile" ? (
            <form id="drawer-edit-form" onSubmit={handleSave} className="space-y-4">
              {notice && (
                <div
                  className={`px-3 py-2 rounded-xl text-xs font-medium border ${
                    notice.kind === "success"
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                      : "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300"
                  }`}
                >
                  {notice.text}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--app-bg)] border border-[var(--app-border)] text-sm text-[var(--app-text)] focus:outline-none focus:border-[var(--app-accent)]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] mb-1">
                    Member Code
                  </label>
                  <input
                    type="text"
                    value={empCode}
                    onChange={(e) => setEmpCode(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--app-bg)] border border-[var(--app-border)] text-sm font-mono text-[var(--app-text)] focus:outline-none focus:border-[var(--app-accent)]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] mb-1">
                    Blood Group
                  </label>
                  <select
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--app-bg)] border border-[var(--app-border)] text-sm font-mono font-semibold text-[var(--app-text)] focus:outline-none focus:border-[var(--app-accent)]"
                  >
                    {BLOOD_GROUPS.map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] mb-1">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="h-3.5 w-3.5 text-[var(--app-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--app-bg)] border border-[var(--app-border)] text-sm text-[var(--app-text)] focus:outline-none focus:border-[var(--app-accent)]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] mb-1">
                    Department
                  </label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--app-bg)] border border-[var(--app-border)] text-sm text-[var(--app-text)] focus:outline-none focus:border-[var(--app-accent)]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] mb-1">
                    Designation
                  </label>
                  <input
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--app-bg)] border border-[var(--app-border)] text-sm text-[var(--app-text)] focus:outline-none focus:border-[var(--app-accent)]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] mb-1">
                    Phone
                  </label>
                  <div className="relative">
                    <Phone className="h-3.5 w-3.5 text-[var(--app-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--app-bg)] border border-[var(--app-border)] text-sm font-mono text-[var(--app-text)] focus:outline-none focus:border-[var(--app-accent)]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] mb-1">
                    Emergency Phone
                  </label>
                  <input
                    type="text"
                    value={emergencyPhone}
                    onChange={(e) => setEmergencyPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--app-bg)] border border-[var(--app-border)] text-sm font-mono text-[var(--app-text)] focus:outline-none focus:border-[var(--app-accent)]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] mb-1">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--app-bg)] border border-[var(--app-border)] text-sm font-mono text-[var(--app-text)] focus:outline-none focus:border-[var(--app-accent)]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] mb-1">
                    Location
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Delhi"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--app-bg)] border border-[var(--app-border)] text-sm text-[var(--app-text)] focus:outline-none focus:border-[var(--app-accent)]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] mb-1">
                    Address
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--app-bg)] border border-[var(--app-border)] text-sm text-[var(--app-text)] focus:outline-none focus:border-[var(--app-accent)]"
                  />
                </div>

                <div className="sm:col-span-2 flex items-center justify-between p-3 rounded-xl bg-[var(--app-bg)] border border-[var(--app-border)]">
                  <div>
                    <div className="text-xs font-semibold text-[var(--app-text)]">Active Status</div>
                    <div className="text-[11px] text-[var(--app-text-muted)]">
                      Controls whether ID card &amp; emergency QR resolve as active
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsActive((v) => !v)}
                    className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer ${
                      isActive ? "bg-emerald-500" : "bg-slate-400"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                        isActive ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {/* Blood Group Banner */}
              <div className="p-4 rounded-2xl bg-[var(--app-bg)] border border-[var(--app-border)] flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                    Recorded Blood Group
                  </div>
                  <div className="text-xs text-[var(--app-text-muted)] mt-0.5">
                    Synced with emergency QR &amp; ID Card Studio
                  </div>
                </div>
                <span className="px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-500/30 font-mono text-lg font-extrabold">
                  {clinical.bloodGroup}
                </span>
              </div>

              {/* Allergies */}
              <div className="p-4 rounded-2xl bg-[var(--app-bg)] border border-[var(--app-border)] space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--app-text)]">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                  Allergies ({clinical.allergies.length})
                </div>
                {clinical.allergies.length === 0 ? (
                  <p className="text-xs text-[var(--app-text-muted)] italic">No allergies recorded.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {clinical.allergies.map((a) => (
                      <Badge key={a.id} variant="outline" className="text-xs">
                        {a.allergen}
                        {a.severity ? ` (${a.severity})` : ""}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              {/* Conditions & Medications */}
              <div className="p-4 rounded-2xl bg-[var(--app-bg)] border border-[var(--app-border)] space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--app-text)]">
                  <Pill className="h-3.5 w-3.5 text-teal-500" />
                  Conditions &amp; Medications
                </div>
                {clinical.conditions.length === 0 && clinical.medications.length === 0 ? (
                  <p className="text-xs text-[var(--app-text-muted)] italic">
                    No conditions or medications recorded.
                  </p>
                ) : (
                  <div className="space-y-1.5 text-xs">
                    {clinical.conditions.map((c) => (
                      <div key={c.id} className="text-[var(--app-text)]">
                        • Condition: <span className="font-semibold">{c.condition_name}</span>
                      </div>
                    ))}
                    {clinical.medications.map((m) => (
                      <div key={m.id} className="text-[var(--app-text)]">
                        • Medication: <span className="font-semibold">{m.name}</span>
                        {m.dose ? ` (${m.dose})` : ""}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Family Dependents */}
              <div className="p-4 rounded-2xl bg-[var(--app-bg)] border border-[var(--app-border)] space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--app-text)]">
                  <Users className="h-3.5 w-3.5 text-emerald-500" />
                  Family Dependents ({clinical.family.length})
                </div>
                {clinical.family.length === 0 ? (
                  <p className="text-xs text-[var(--app-text-muted)] italic">
                    No family dependents linked yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {clinical.family.map((f) => (
                      <div
                        key={f.id}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] text-xs"
                      >
                        <div>
                          <div className="font-semibold text-[var(--app-text)]">{f.full_name}</div>
                          <div className="text-[11px] text-[var(--app-text-muted)] capitalize">
                            {f.relation}
                          </div>
                        </div>
                        <Badge variant="outline" className="font-mono text-[11px]">
                          {f.blood_group || "O+"}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <Link
                to={`/employees/${employeeId}`}
                className="w-full py-2.5 px-4 rounded-xl bg-[var(--app-surface-2)] hover:bg-[var(--app-accent-soft)] border border-[var(--app-border)] text-xs font-semibold text-[var(--app-text)] hover:text-[var(--app-accent-text)] flex items-center justify-center gap-2 transition-colors"
              >
                Manage Full Clinical Records &amp; Documents
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        {tab === "profile" && (
          <div className="px-5 py-3.5 border-t border-[var(--app-border)] bg-[var(--app-surface)] flex items-center justify-between gap-3">
            <Button type="button" variant="outline" onClick={onClose} className="text-xs">
              Cancel
            </Button>
            <Button
              type="submit"
              form="drawer-edit-form"
              disabled={saving || loading}
              className="bg-[var(--app-accent)] hover:opacity-90 text-white text-xs gap-1.5"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              {saving ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        )}
      </aside>
    </div>
  );
};
