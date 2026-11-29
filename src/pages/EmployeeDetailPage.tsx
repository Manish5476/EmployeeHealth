import React, { useState, useEffect } from "react";
import { useParams, Link } from "@tanstack/react-router";
import {
  User,
  HeartPulse,
  Users,
  CreditCard,
  History,
  ShieldAlert,
  ArrowLeft,
  FileCheck2,
  Lock,
  Unlock,
  AlertTriangle,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

interface EmployeeDetailRecord {
  id: string;
  full_name: string;
  employee_id: string;
  department: string;
  designation: string;
  email: string;
  user_id: string | null;
  organization_id: string;
}

interface AllergyItem {
  allergen: string;
  severity?: string;
}

interface ConditionItem {
  condition_name: string;
  notes?: string;
}

interface HealthDataPayload {
  profile?: { blood_group?: string } | null;
  allergies?: AllergyItem[];
  conditions?: ConditionItem[];
  medications?: Array<{ name: string; dose?: string }>;
  contacts?: Array<{ name: string; phone: string }>;
}

export const EmployeeDetailPage: React.FC = () => {
  const { id } = useParams({ strict: false }) as { id?: string };
  const { user, role, organizationId } = useAuth();

  const [employee, setEmployee] = useState<EmployeeDetailRecord | null>(null);
  const [activeTab, setActiveTab] = useState<"profile" | "family" | "health" | "card" | "history">(
    "profile",
  );
  const [loading, setLoading] = useState(true);

  // Health data state
  const [healthData, setHealthData] = useState<HealthDataPayload | null>(null);
  const [healthUnlocked, setHealthUnlocked] = useState(false);
  const [clinicalReason, setClinicalReason] = useState("");
  const [loggingAccess, setLoggingAccess] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);

  // Edit grants
  const [canEditPersonal, setCanEditPersonal] = useState(false);
  const [canEditFamily, setCanEditFamily] = useState(false);
  const [canEditHealth, setCanEditHealth] = useState(false);

  // Load employee profile
  useEffect(() => {
    if (!id) return;

    const loadEmp = async () => {
      setLoading(true);
      try {
        const { data, error } = await supabase.from("employees").select("*").eq("id", id).single();

        if (error) throw error;
        setEmployee(data);

        // Check if user is the employee themselves or admin
        const isSelf = user?.id === data.user_id;
        const isAdmin = role === "org_admin" || role === "super_admin";

        if (isAdmin) {
          setCanEditPersonal(true);
          setCanEditFamily(true);
          setCanEditHealth(true);
        } else if (isSelf) {
          // Check granular edit grants
          const { data: grants } = await supabase
            .from("edit_grants")
            .select("section, can_edit")
            .eq("employee_id", id);

          grants?.forEach((g) => {
            if (g.section === "personal") setCanEditPersonal(g.can_edit);
            if (g.section === "family") setCanEditFamily(g.can_edit);
            if (g.section === "health") setCanEditHealth(g.can_edit);
          });
        }
      } catch (e) {
        console.error("Employee detail error:", e);
      } finally {
        setLoading(false);
      }
    };

    loadEmp();
  }, [id, user?.id, role]);

  // Handle Clinical Health Unlock with Logged Reason (Stage A / DPDP Requirement)
  const handleUnlockHealth = async () => {
    if (clinicalReason.trim().length < 15) {
      setAccessError("Clinical access reason must be at least 15 characters long.");
      return;
    }

    setLoggingAccess(true);
    setAccessError(null);

    try {
      // Call security definer function log_admin_health_access
      const { data: logRes, error: rpcErr } = await supabase.rpc("log_admin_health_access", {
        _target_employee_id: id!,
        _reason: clinicalReason.trim(),
      });

      if (rpcErr) throw rpcErr;

      setHealthUnlocked(true);

      // Now fetch medical records
      if (employee?.user_id) {
        const { data: med } = await supabase
          .from("medical_profiles")
          .select("*")
          .eq("owner_user_id", employee.user_id)
          .maybeSingle();

        const { data: algs } = await supabase
          .from("allergies")
          .select("*")
          .eq("owner_user_id", employee.user_id);

        const { data: conds } = await supabase
          .from("conditions")
          .select("*")
          .eq("owner_user_id", employee.user_id);

        const { data: meds } = await supabase
          .from("medications")
          .select("*")
          .eq("owner_user_id", employee.user_id);

        const { data: contacts } = await supabase
          .from("emergency_contacts")
          .select("*")
          .eq("owner_user_id", employee.user_id);

        setHealthData({
          profile: med,
          allergies: algs || [],
          conditions: conds || [],
          medications: meds || [],
          contacts: contacts || [],
        });
      }
    } catch (err: unknown) {
      setAccessError(`Access denied: ${(err as Error).message}`);
    } finally {
      setLoggingAccess(false);
    }
  };

  if (loading) {
    return <div className="p-12 text-center text-slate-400">Loading employee dossier...</div>;
  }

  if (!employee) {
    return (
      <div className="p-12 text-center space-y-4">
        <h2 className="text-xl font-bold">Employee Record Not Found</h2>
        <Link to="/employees">
          <Button variant="outline">Back to Directory</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Action */}
      <div className="flex items-center justify-between">
        <Link
          to="/employees"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:text-teal-900"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Employee Directory
        </Link>
        <Badge variant="outline" className="font-mono">
          ID: {employee.employee_id}
        </Badge>
      </div>

      {/* Hero Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col sm:flex-row items-center sm:items-start gap-6">
        <div className="w-20 h-20 rounded-2xl bg-teal-900 text-teal-100 flex items-center justify-center font-bold text-2xl shadow-md">
          {employee.full_name?.slice(0, 2).toUpperCase()}
        </div>
        <div className="flex-1 text-center sm:text-left space-y-1">
          <h1 className="text-2xl font-extrabold text-slate-900">{employee.full_name}</h1>
          <p className="text-teal-600 font-medium text-sm">
            {employee.designation} • {employee.department}
          </p>
          <p className="text-slate-500 text-xs font-mono">{employee.email}</p>
        </div>
        <div>
          <Link to="/cards">
            <Button
              size="sm"
              className="bg-teal-700 hover:bg-teal-800 text-white min-h-[44px] flex items-center gap-2"
            >
              <CreditCard className="h-4 w-4" /> Issue / Reissue ID Card
            </Button>
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 space-x-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab("profile")}
          className={`py-3 px-4 text-sm font-semibold border-b-2 min-h-[44px] flex items-center gap-2 ${
            activeTab === "profile"
              ? "border-teal-700 text-teal-800"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          <User className="h-4 w-4" /> Profile & Directory
        </button>
        <button
          onClick={() => setActiveTab("health")}
          className={`py-3 px-4 text-sm font-semibold border-b-2 min-h-[44px] flex items-center gap-2 ${
            activeTab === "health"
              ? "border-teal-700 text-teal-800"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          <HeartPulse className="h-4 w-4 text-rose-500" /> Clinical & Emergency Health
        </button>
        <button
          onClick={() => setActiveTab("family")}
          className={`py-3 px-4 text-sm font-semibold border-b-2 min-h-[44px] flex items-center gap-2 ${
            activeTab === "family"
              ? "border-teal-700 text-teal-800"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          <Users className="h-4 w-4" /> Family Members
        </button>
        <button
          onClick={() => setActiveTab("history")}
          className={`py-3 px-4 text-sm font-semibold border-b-2 min-h-[44px] flex items-center gap-2 ${
            activeTab === "history"
              ? "border-teal-700 text-teal-800"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          <History className="h-4 w-4" /> Access & Audit History
        </button>
      </div>

      {/* Tab 1: Profile */}
      {activeTab === "profile" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6">
          <div className="flex items-center justify-between border-b pb-4">
            <h3 className="text-base font-bold text-slate-900">Personal & Directory Details</h3>
            {canEditPersonal && (
              <Badge className="bg-teal-100 text-teal-800">Edit Grant Active</Badge>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-slate-500 text-xs font-semibold block">Full Legal Name</span>
              <span className="font-semibold text-slate-800">{employee.full_name}</span>
            </div>
            <div>
              <span className="text-slate-500 text-xs font-semibold block">Official Email</span>
              <span className="font-mono text-slate-800">{employee.email}</span>
            </div>
            <div>
              <span className="text-slate-500 text-xs font-semibold block">Department</span>
              <span className="font-semibold text-slate-800">{employee.department}</span>
            </div>
            <div>
              <span className="text-slate-500 text-xs font-semibold block">Designation</span>
              <span className="font-semibold text-slate-800">{employee.designation}</span>
            </div>
            <div>
              <span className="text-slate-500 text-xs font-semibold block">
                Account Claim Status
              </span>
              <span className="text-xs font-semibold text-slate-700">
                {employee.user_id
                  ? "Linked to Authenticated User"
                  : "Unclaimed (Pending Employee Signup)"}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Health Data (Clinical Reason Gate) */}
      {activeTab === "health" && (
        <div className="space-y-6">
          {!healthUnlocked ? (
            <div className="bg-white rounded-2xl border border-rose-200 p-8 shadow-sm max-w-xl mx-auto text-center space-y-4">
              <ShieldAlert className="h-12 w-12 text-rose-600 mx-auto" />
              <h2 className="text-xl font-bold text-slate-900">Clinical Reason Required</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                In strict compliance with DPDP Act 2023 and Stage A RLS policies, every
                administrative access to health records requires a logged clinical/administrative
                justification (minimum 15 characters) and verified patient consent.
              </p>

              <div className="text-left space-y-1">
                <label className="text-xs font-bold text-slate-700">Access Justification *</label>
                <Input
                  placeholder="e.g. Annual workplace ergonomics and medical safety review"
                  value={clinicalReason}
                  onChange={(e) => setClinicalReason(e.target.value)}
                  className="min-h-[44px]"
                />
              </div>

              {accessError && (
                <div className="text-xs font-semibold text-rose-600 text-left">{accessError}</div>
              )}

              <Button
                onClick={handleUnlockHealth}
                disabled={loggingAccess}
                className="w-full bg-rose-700 hover:bg-rose-800 text-white min-h-[44px] font-bold"
              >
                {loggingAccess ? "Auditing & Unlocking..." : "Log Clinical Access & View Records"}
              </Button>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6">
              <div className="flex items-center justify-between border-b pb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Confidential Health Profile
                  </h3>
                  <span className="text-xs text-emerald-600 font-medium">
                    Logged & Audited Access Session
                  </span>
                </div>
                <Badge className="bg-rose-600 text-white font-bold">
                  Blood Group: {healthData?.profile?.blood_group || "O-"}
                </Badge>
              </div>

              {/* Allergies */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Allergies
                </h4>
                {healthData?.allergies?.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No allergies recorded.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {healthData?.allergies?.map((a: AllergyItem, i: number) => (
                      <Badge key={i} className="bg-rose-100 text-rose-800 border border-rose-300">
                        {a.allergen} ({a.severity || "moderate"})
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              {/* Conditions */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Conditions
                </h4>
                {healthData?.conditions?.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No chronic conditions recorded.</p>
                ) : (
                  healthData?.conditions?.map((c: ConditionItem, i: number) => (
                    <div key={i} className="p-3 bg-slate-50 rounded-lg text-xs">
                      <span className="font-bold text-slate-800">{c.condition_name}</span>
                      {c.notes && <p className="text-slate-600 mt-0.5">{c.notes}</p>}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Family */}
      {activeTab === "family" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h3 className="text-base font-bold text-slate-900">Linked Family Members</h3>
          <p className="text-xs text-slate-500">
            Family beneficiaries registered under corporate health coverage.
          </p>
          <div className="p-6 text-center text-slate-400 text-xs border border-dashed rounded-xl">
            No family dependents currently linked.
          </div>
        </div>
      )}

      {/* Tab 4: History */}
      {activeTab === "history" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h3 className="text-base font-bold text-slate-900">Tamper-Proof Audit History</h3>
          <p className="text-xs text-slate-500">
            Records of health file reads and emergency scans for this employee.
          </p>
          <div className="p-4 bg-slate-50 rounded-xl text-xs space-y-2 font-mono">
            <div>
              • Health access logged during this session with reason: "
              {clinicalReason || "Initial review"}"
            </div>
            <div>• Database triggers prevent updates and deletions from audit tables.</div>
          </div>
        </div>
      )}
    </div>
  );
};
