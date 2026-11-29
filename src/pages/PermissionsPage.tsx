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

  // Visibility matrix fields
  const [visibilitySettings, setVisibilitySettings] = useState([
    { field: "Blood Group", emergency: true, hospital: true, full: true, orgCeiling: false },
    {
      field: "Allergies & Contraindications",
      emergency: true,
      hospital: true,
      full: true,
      orgCeiling: false,
    },
    {
      field: "Critical Diagnosed Conditions",
      emergency: true,
      hospital: true,
      full: true,
      orgCeiling: false,
    },
    {
      field: "Regular Medications",
      emergency: false,
      hospital: true,
      full: true,
      orgCeiling: false,
    },
    {
      field: "Emergency Contact Numbers",
      emergency: true,
      hospital: true,
      full: true,
      orgCeiling: false,
    },
    {
      field: "Doctor Contact Details",
      emergency: false,
      hospital: true,
      full: true,
      orgCeiling: false,
    },
    {
      field: "Medical Insurance Info",
      emergency: false,
      hospital: true,
      full: true,
      orgCeiling: true,
    },
    {
      field: "Mental Health Notes (Ciphertext)",
      emergency: false,
      hospital: false,
      full: false,
      orgCeiling: true,
    },
  ]);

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

      {/* Tabs */}
      <div className="flex border-b border-slate-200 space-x-2">
        <button
          onClick={() => setActiveTab("grants")}
          className={`py-2.5 px-3.5 text-xs font-medium border-b-2 min-h-[40px] flex items-center gap-2 transition-colors ${
            activeTab === "grants"
              ? "border-blue-600 text-blue-700 font-semibold"
              : "border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-300"
          }`}
        >
          <User className="h-3.5 w-3.5" /> Section Edit Grants
        </button>
        <button
          onClick={() => setActiveTab("visibility")}
          className={`py-2.5 px-3.5 text-xs font-medium border-b-2 min-h-[40px] flex items-center gap-2 transition-colors ${
            activeTab === "visibility"
              ? "border-blue-600 text-blue-700 font-semibold"
              : "border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-300"
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" /> Public QR Visibility Ceiling
        </button>
      </div>

      {/* Tab 1: Section Edit Grants Matrix */}
      {activeTab === "grants" && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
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
      )}

      {/* Tab 2: Visibility Ceiling Matrix */}
      {activeTab === "visibility" && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden p-6 space-y-4">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900">Emergency Disclosure Ceiling</h3>
            <p className="text-xs text-slate-500">
              Defines the hard organizational ceiling on what can be disclosed through anonymous
              emergency QR scans, regardless of individual employee preferences.
            </p>
          </div>

          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-600">
                <th className="py-3 px-4">Medical Field</th>
                <th className="py-3 px-4 text-center">Emergency Scan Preset</th>
                <th className="py-3 px-4 text-center">Hospital Visit Preset</th>
                <th className="py-3 px-4 text-center">Locked by Org (Ceiling)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibilitySettings.map((item, idx) => (
                <tr key={idx} className="hover:bg-slate-50">
                  <td className="py-3.5 px-4 font-semibold text-slate-800">{item.field}</td>
                  <td className="py-3.5 px-4 text-center">
                    {item.emergency ? (
                      <Badge className="bg-emerald-100 text-emerald-800">Disclosed</Badge>
                    ) : (
                      <Badge variant="outline" className="text-slate-400">
                        Hidden
                      </Badge>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    {item.hospital ? (
                      <Badge className="bg-emerald-100 text-emerald-800">Disclosed</Badge>
                    ) : (
                      <Badge variant="outline" className="text-slate-400">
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
                        copy[idx].orgCeiling = e.target.checked;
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
      )}
    </div>
  );
};
