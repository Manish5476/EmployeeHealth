import React, { useState, useEffect } from "react";
import { KeyRound, ShieldCheck, Check, Save, User, Building } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface EmployeeGrantRow {
  id: string;
  full_name: string;
  employee_id: string;
  department: string;
  can_edit_personal: boolean;
  can_edit_family: boolean;
  can_edit_health: boolean;
}

export const PermissionsPage: React.FC = () => {
  const { organizationId, role } = useAuth();
  const [activeTab, setActiveTab] = useState<"grants" | "visibility">("grants");
  const [employees, setEmployees] = useState<EmployeeGrantRow[]>([]);
  const [orgDefaultPersonal, setOrgDefaultPersonal] = useState(true);
  const [orgDefaultFamily, setOrgDefaultFamily] = useState(true);
  const [orgDefaultHealth, setOrgDefaultHealth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  // Visibility matrix fields (persisted to field_visibility_settings)
  const [visibilitySettings, setVisibilitySettings] = useState([
    {
      key: "blood_group",
      field: "Blood Group",
      emergency: true,
      hospital: true,
      full: true,
      orgCeiling: false,
    },
    {
      key: "allergies",
      field: "Allergies & Contraindications",
      emergency: true,
      hospital: true,
      full: true,
      orgCeiling: false,
    },
    {
      key: "conditions",
      field: "Critical Diagnosed Conditions",
      emergency: true,
      hospital: true,
      full: true,
      orgCeiling: false,
    },
    {
      key: "medications",
      field: "Regular Medications",
      emergency: true,
      hospital: true,
      full: true,
      orgCeiling: false,
    },
    {
      key: "emergency_contacts",
      field: "Emergency Contact Numbers",
      emergency: true,
      hospital: true,
      full: true,
      orgCeiling: false,
    },
    {
      key: "department_designation",
      field: "Department & Designation",
      emergency: true,
      hospital: true,
      full: true,
      orgCeiling: false,
    },
    {
      key: "family_members",
      field: "Family Dependents",
      emergency: true,
      hospital: true,
      full: true,
      orgCeiling: false,
    },
  ]);
  const [savingVisibility, setSavingVisibility] = useState(false);

  useEffect(() => {
    const loadGrants = async () => {
      setLoading(true);
      try {
        let query = supabase
          .from("employees")
          .select("id, full_name, employee_id, department, organization_id")
          .is("deleted_at", null)
          .order("full_name");

        if (organizationId) {
          query = query.eq("organization_id", organizationId);
        }

        const { data: emps, error } = await query;
        if (error) throw error;

        // Fetch existing edit grants
        const { data: existingGrants } = await supabase.from("edit_grants").select("*");

        // Fetch org-level public screen visibility settings
        try {
          let visQuery = supabase
            .from("field_visibility_settings")
            .select("field_name, tier, is_locked_by_org")
            .is("employee_id", null);
          if (organizationId) {
            visQuery = visQuery.eq("organization_id", organizationId);
          }
          const { data: visRows } = await visQuery;
          if (visRows && visRows.length > 0) {
            setVisibilitySettings((prev) =>
              prev.map((item) => {
                const match = visRows.find((r) => r.field_name === item.key);
                if (!match) return item;
                return {
                  ...item,
                  emergency: match.tier === "public_emergency" && !match.is_locked_by_org,
                  orgCeiling: Boolean(match.is_locked_by_org),
                };
              }),
            );
          }
        } catch {
          // ignore if field_visibility_settings not available
        }

        const rows: EmployeeGrantRow[] = (emps || []).map((e) => {
          const personal = existingGrants?.find(
            (g) => g.employee_id === e.id && g.section === "personal",
          );
          const family = existingGrants?.find(
            (g) => g.employee_id === e.id && g.section === "family",
          );
          const health = existingGrants?.find(
            (g) => g.employee_id === e.id && g.section === "health",
          );

          return {
            id: e.id,
            full_name: e.full_name,
            employee_id: e.employee_id,
            department: e.department,
            can_edit_personal: personal ? personal.can_edit : true,
            can_edit_family: family ? family.can_edit : true,
            can_edit_health: health ? health.can_edit : false,
          };
        });

        setEmployees(rows);
      } catch (err) {
        console.error("Load permissions error:", err);
      } finally {
        setLoading(false);
      }
    };

    loadGrants();
  }, [organizationId]);

  const toggleGrant = (empId: string, section: "personal" | "family" | "health") => {
    setEmployees((prev) =>
      prev.map((e) => {
        if (e.id === empId) {
          if (section === "personal") return { ...e, can_edit_personal: !e.can_edit_personal };
          if (section === "family") return { ...e, can_edit_family: !e.can_edit_family };
          if (section === "health") return { ...e, can_edit_health: !e.can_edit_health };
        }
        return e;
      }),
    );
  };

  const handleSaveGrants = async () => {
    setSaving(true);
    setSaveMessage(null);

    try {
      let targetOrgId = organizationId;
      if (!targetOrgId) {
        const { data: orgs } = await supabase.from("organizations").select("id").limit(1).single();
        targetOrgId = orgs?.id;
      }

      // Upsert edit grants
      const grantsToUpsert: Array<{
        organization_id: string;
        employee_id: string;
        section: "personal" | "family" | "health";
        can_edit: boolean;
      }> = [];
      employees.forEach((e) => {
        grantsToUpsert.push({
          organization_id: targetOrgId!,
          employee_id: e.id,
          section: "personal",
          can_edit: e.can_edit_personal,
        });
        grantsToUpsert.push({
          organization_id: targetOrgId!,
          employee_id: e.id,
          section: "family",
          can_edit: e.can_edit_family,
        });
        grantsToUpsert.push({
          organization_id: targetOrgId!,
          employee_id: e.id,
          section: "health",
          can_edit: e.can_edit_health,
        });
      });

      const { error } = await supabase
        .from("edit_grants")
        .upsert(grantsToUpsert, { onConflict: "organization_id,employee_id,section" });

      if (error) throw error;
      setSaveMessage("✅ Permissions and section edit grants successfully updated in database.");
    } catch (err: unknown) {
      setSaveMessage(`❌ Error saving grants: ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
              <KeyRound className="h-4 w-4" />
            </div>
            Permissions Matrix & Visibility Ceiling
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            Configure section edit grants (Personal, Family, Health) and public emergency QR
            visibility ceilings.
          </p>
        </div>

        <Button
          onClick={handleSaveGrants}
          disabled={saving}
          className="bg-blue-600 hover:bg-blue-700 text-white min-h-[38px] flex items-center gap-2 font-medium text-xs rounded-lg shadow-xs"
        >
          <Save className="h-3.5 w-3.5" />
          <span>{saving ? "Saving Changes..." : "Save Matrix Settings"}</span>
        </Button>
      </div>

      {saveMessage && (
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-sm font-medium">
          {saveMessage}
        </div>
      )}

      {/* Segmented Pill Tabs */}
      <div className="inline-flex max-w-full overflow-x-auto scrollbar-none gap-1 p-1 rounded-2xl bg-[var(--app-surface-2)] border border-[var(--app-border)]">
        <button
          onClick={() => setActiveTab("grants")}
          className={`px-3.5 py-2 text-xs rounded-xl whitespace-nowrap flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === "grants"
              ? "bg-[var(--app-surface)] text-[var(--app-text)] font-semibold shadow-2xs"
              : "text-[var(--app-text-muted)] hover:text-[var(--app-text)] font-medium"
          }`}
        >
          <User className={`h-3.5 w-3.5 ${activeTab === "grants" ? "text-[var(--app-accent)]" : ""}`} />
          <span>Section Edit Grants</span>
        </button>
        <button
          onClick={() => setActiveTab("visibility")}
          className={`px-3.5 py-2 text-xs rounded-xl whitespace-nowrap flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === "visibility"
              ? "bg-[var(--app-surface)] text-[var(--app-text)] font-semibold shadow-2xs"
              : "text-[var(--app-text-muted)] hover:text-[var(--app-text)] font-medium"
          }`}
        >
          <ShieldCheck
            className={`h-3.5 w-3.5 ${activeTab === "visibility" ? "text-[var(--app-accent)]" : ""}`}
          />
          <span>Public QR Visibility Ceiling</span>
        </button>
      </div>

      {/* Tab 1: Section Edit Grants Matrix */}
      {activeTab === "grants" && (
        <>
        <div className="hidden md:block bg-[var(--app-surface)] rounded-2xl border border-[var(--app-border)] shadow-2xs overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-600">
                <th className="py-3.5 px-4">Target Entity</th>
                <th className="py-3.5 px-4 text-center">Personal Section</th>
                <th className="py-3.5 px-4 text-center">Family Section</th>
                <th className="py-3.5 px-4 text-center">Health Section</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {/* Org Default Row */}
              <tr className="bg-teal-50/60 font-semibold border-b-2 border-teal-100">
                <td className="py-3.5 px-4 flex items-center gap-2">
                  <Building className="h-4 w-4 text-teal-700" />
                  <span>Organization Default (New Hires)</span>
                </td>
                <td className="py-3.5 px-4 text-center">
                  <input
                    type="checkbox"
                    checked={orgDefaultPersonal}
                    onChange={(e) => setOrgDefaultPersonal(e.target.checked)}
                    className="h-5 w-5 text-teal-600 rounded cursor-pointer"
                  />
                </td>
                <td className="py-3.5 px-4 text-center">
                  <input
                    type="checkbox"
                    checked={orgDefaultFamily}
                    onChange={(e) => setOrgDefaultFamily(e.target.checked)}
                    className="h-5 w-5 text-teal-600 rounded cursor-pointer"
                  />
                </td>
                <td className="py-3.5 px-4 text-center">
                  <input
                    type="checkbox"
                    checked={orgDefaultHealth}
                    onChange={(e) => setOrgDefaultHealth(e.target.checked)}
                    className="h-5 w-5 text-teal-600 rounded cursor-pointer"
                  />
                </td>
              </tr>

              {/* Individual Employees */}
              {loading ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-400">
                    Loading permissions matrix...
                  </td>
                </tr>
              ) : (
                employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{emp.full_name}</div>
                      <div className="text-xs text-slate-500 font-mono">
                        {emp.employee_id} • {emp.department}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <input
                        type="checkbox"
                        checked={emp.can_edit_personal}
                        onChange={() => toggleGrant(emp.id, "personal")}
                        className="h-5 w-5 text-teal-600 rounded cursor-pointer"
                      />
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <input
                        type="checkbox"
                        checked={emp.can_edit_family}
                        onChange={() => toggleGrant(emp.id, "family")}
                        className="h-5 w-5 text-teal-600 rounded cursor-pointer"
                      />
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <input
                        type="checkbox"
                        checked={emp.can_edit_health}
                        onChange={() => toggleGrant(emp.id, "health")}
                        className="h-5 w-5 text-teal-600 rounded cursor-pointer"
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards for Section Edit Grants */}
        <div className="md:hidden space-y-3">
          <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-2xl p-4 space-y-3">
            <div className="font-bold text-sm text-[var(--app-text)] flex items-center gap-2">
              <Building className="h-4 w-4 text-[var(--app-accent)]" />
              <span>Organization Default (New Hires)</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={orgDefaultPersonal}
                  onChange={(e) => setOrgDefaultPersonal(e.target.checked)}
                  className="h-4 w-4"
                />
                <span>Personal</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={orgDefaultFamily}
                  onChange={(e) => setOrgDefaultFamily(e.target.checked)}
                  className="h-4 w-4"
                />
                <span>Family</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={orgDefaultHealth}
                  onChange={(e) => setOrgDefaultHealth(e.target.checked)}
                  className="h-4 w-4"
                />
                <span>Health</span>
              </label>
            </div>
          </div>

          {employees.map((emp) => (
            <div
              key={emp.id}
              className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-2xl p-4 space-y-3"
            >
              <div>
                <div className="font-bold text-sm text-[var(--app-text)]">{emp.full_name}</div>
                <div className="text-[11px] font-mono text-[var(--app-text-muted)]">
                  {emp.employee_id} · {emp.department}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs pt-2 border-t border-[var(--app-border)]">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={emp.can_edit_personal}
                    onChange={() => toggleGrant(emp.id, "personal")}
                    className="h-4 w-4"
                  />
                  <span>Personal</span>
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={emp.can_edit_family}
                    onChange={() => toggleGrant(emp.id, "family")}
                    className="h-4 w-4"
                  />
                  <span>Family</span>
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={emp.can_edit_health}
                    onChange={() => toggleGrant(emp.id, "health")}
                    className="h-4 w-4"
                  />
                  <span>Health</span>
                </label>
              </div>
            </div>
          ))}
        </div>
        </>
      )}

      {/* Tab 2: Visibility Ceiling Matrix */}
      {activeTab === "visibility" && (
        <div className="bg-[var(--app-surface)] rounded-2xl border border-[var(--app-border)] shadow-2xs overflow-hidden p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <h3 className="text-base font-bold text-[var(--app-text)]">
                Public Emergency Screen Visibility
              </h3>
              <p className="text-xs text-[var(--app-text-muted)]">
                Click any badge below to toggle whether that field is disclosed or hidden on the
                public QR emergency screen, then click Save.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              disabled={savingVisibility}
              onClick={async () => {
                setSavingVisibility(true);
                try {
                  let targetOrgId = organizationId;
                  if (!targetOrgId) {
                    const { data: org } = await supabase
                      .from("organizations")
                      .select("id")
                      .limit(1)
                      .maybeSingle();
                    targetOrgId = org?.id || null;
                  }
                  if (!targetOrgId) throw new Error("Organization not found");

                  for (const item of visibilitySettings) {
                    const tier =
                      item.emergency && !item.orgCeiling ? "public_emergency" : "hospital_tier";
                    const { data: existing } = await supabase
                      .from("field_visibility_settings")
                      .select("id")
                      .eq("organization_id", targetOrgId)
                      .is("employee_id", null)
                      .eq("field_name", item.key)
                      .maybeSingle();

                    if (existing?.id) {
                      const { error } = await supabase
                        .from("field_visibility_settings")
                        .update({
                          tier,
                          is_locked_by_org: item.orgCeiling,
                          updated_at: new Date().toISOString(),
                        })
                        .eq("id", existing.id);
                      if (error) throw error;
                    } else {
                      const { error } = await supabase.from("field_visibility_settings").insert({
                        organization_id: targetOrgId,
                        employee_id: null,
                        field_name: item.key,
                        tier,
                        is_locked_by_org: item.orgCeiling,
                      });
                      if (error) throw error;
                    }
                  }
                  setSaveMessage("✅ Public emergency screen visibility settings saved.");
                  setTimeout(() => setSaveMessage(null), 3000);
                } catch (err) {
                  setSaveMessage(`❌ Save failed: ${(err as Error).message}`);
                } finally {
                  setSavingVisibility(false);
                }
              }}
              className="bg-[var(--app-accent)] hover:opacity-90 text-white text-xs min-h-[36px] px-4 rounded-xl shrink-0"
            >
              {savingVisibility ? "Saving..." : "Save Public Visibility"}
            </Button>
          </div>

          <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[var(--app-surface-2)] border-b border-[var(--app-border)] text-xs font-bold uppercase tracking-wider text-[var(--app-text-muted)]">
                <th className="py-3 px-4">Medical Field</th>
                <th className="py-3 px-4 text-center">Public QR Screen</th>
                <th className="py-3 px-4 text-center">Hospital Visit Preset</th>
                <th className="py-3 px-4 text-center">Force Hide (Org Lock)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--app-border)]">
              {visibilitySettings.map((item, idx) => (
                <tr key={item.key} className="hover:bg-[var(--app-surface-2)]/50">
                  <td className="py-3.5 px-4 font-semibold text-[var(--app-text)]">{item.field}</td>
                  <td className="py-3.5 px-4 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        const copy = [...visibilitySettings];
                        copy[idx] = { ...copy[idx], emergency: !copy[idx].emergency };
                        setVisibilitySettings(copy);
                      }}
                      className="cursor-pointer"
                    >
                      {item.emergency && !item.orgCeiling ? (
                        <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-200">
                          Disclosed
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[var(--app-text-muted)] hover:bg-[var(--app-surface-2)]">
                          Hidden
                        </Badge>
                      )}
                    </button>
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    {item.hospital ? (
                      <Badge className="bg-emerald-100 text-emerald-800">Disclosed</Badge>
                    ) : (
                      <Badge variant="outline" className="text-[var(--app-text-muted)]">
                        Hidden
                      </Badge>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    <input
                      type="checkbox"
                      checked={item.orgCeiling}
                      onChange={(e) => {
                        const copy = [...visibilitySettings];
                        copy[idx] = { ...copy[idx], orgCeiling: e.target.checked };
                        setVisibilitySettings(copy);
                      }}
                      className="h-5 w-5 text-teal-600 rounded cursor-pointer"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>

          <div className="md:hidden space-y-2.5">
            {visibilitySettings.map((item, idx) => (
              <div
                key={item.key}
                className="p-3.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)]/50 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--app-text)]">{item.field}</span>
                  <label className="flex items-center gap-1.5 text-[11px] font-semibold">
                    <input
                      type="checkbox"
                      checked={item.orgCeiling}
                      onChange={(e) => {
                        const copy = [...visibilitySettings];
                        copy[idx] = { ...copy[idx], orgCeiling: e.target.checked };
                        setVisibilitySettings(copy);
                      }}
                      className="h-4 w-4 rounded"
                    />
                    <span>Org Lock</span>
                  </label>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="text-[var(--app-text-muted)]">Public QR:</span>
                  <button
                    type="button"
                    onClick={() => {
                      const copy = [...visibilitySettings];
                      copy[idx] = { ...copy[idx], emergency: !copy[idx].emergency };
                      setVisibilitySettings(copy);
                    }}
                    className="cursor-pointer"
                  >
                    <Badge variant="outline" className="text-[10px]">
                      {item.emergency && !item.orgCeiling ? "Disclosed" : "Hidden"}
                    </Badge>
                  </button>
                  <span className="text-[var(--app-text-muted)] ml-1">Hospital:</span>
                  <Badge variant="outline" className="text-[10px]">
                    {item.hospital ? "Disclosed" : "Hidden"}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
