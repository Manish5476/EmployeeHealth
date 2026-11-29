import React, { useState, useEffect, useCallback } from "react";
import { useParams, Link } from "@tanstack/react-router";
import {
  User,
  HeartPulse,
  Users,
  CreditCard,
  History,
  ShieldAlert,
  ArrowLeft,
  Plus,
  Trash2,
  Calendar,
  Phone,
  AlertTriangle,
  Pill,
  PhoneCall,
  CheckCircle2,
  X,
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

interface FamilyMemberRecord {
  id: string;
  user_id: string;
  full_name: string;
  relation: "spouse" | "child" | "father" | "mother" | "sibling" | "other";
  date_of_birth: string | null;
  gender: string | null;
  blood_group: string | null;
  phone: string | null;
  is_dependent: boolean;
  created_at: string;
}

interface AllergyItem {
  id: string;
  allergen: string;
  kind?: string;
  severity?: string;
  reaction?: string;
}

interface ConditionItem {
  id: string;
  condition_name: string;
  diagnosis_date?: string;
  notes?: string;
}

interface MedicationItem {
  id: string;
  name: string;
  dose?: string;
  frequency?: string;
}

interface EmergencyContactItem {
  id: string;
  name: string;
  relation?: string;
  phone: string;
  priority_order?: number;
}

interface HealthDataPayload {
  profile?: { id?: string; blood_group?: string } | null;
  allergies: AllergyItem[];
  conditions: ConditionItem[];
  medications: MedicationItem[];
  contacts: EmergencyContactItem[];
}

export const EmployeeDetailPage: React.FC = () => {
  const { id } = useParams({ strict: false }) as { id?: string };
  const { user, role } = useAuth();

  const [employee, setEmployee] = useState<EmployeeDetailRecord | null>(null);
  const [activeTab, setActiveTab] = useState<"profile" | "family" | "health" | "history">(
    "profile",
  );
  const [loading, setLoading] = useState(true);

  // Health data state
  const [healthData, setHealthData] = useState<HealthDataPayload>({
    profile: null,
    allergies: [],
    conditions: [],
    medications: [],
    contacts: [],
  });
  const [healthUnlocked, setHealthUnlocked] = useState(false);
  const [clinicalReason, setClinicalReason] = useState("");
  const [loggingAccess, setLoggingAccess] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);

  // Family members state
  const [familyMembers, setFamilyMembers] = useState<FamilyMemberRecord[]>([]);
  const [loadingFamily, setLoadingFamily] = useState(false);

  // Modals
  const [showAddFamilyModal, setShowAddFamilyModal] = useState(false);
  const [showAddAllergyModal, setShowAddAllergyModal] = useState(false);
  const [showAddConditionModal, setShowAddConditionModal] = useState(false);
  const [showAddMedicationModal, setShowAddMedicationModal] = useState(false);
  const [showAddContactModal, setShowAddContactModal] = useState(false);
  const [showBloodGroupModal, setShowBloodGroupModal] = useState(false);

  // Forms state
  const [savingItem, setSavingItem] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  // Family Form Fields
  const [famName, setFamName] = useState("");
  const [famRelation, setFamRelation] = useState<FamilyMemberRecord["relation"]>("spouse");
  const [famDob, setFamDob] = useState("");
  const [famGender, setFamGender] = useState("Female");
  const [famBloodGroup, setFamBloodGroup] = useState("O+");
  const [famPhone, setFamPhone] = useState("");
  const [famIsDependent, setFamIsDependent] = useState(true);

  // Health Form Fields
  const [algName, setAlgName] = useState("");
  const [algKind, setAlgKind] = useState<"drug" | "food" | "environmental" | "other">("food");
  const [algSeverity, setAlgSeverity] = useState("moderate");
  const [algReaction, setAlgReaction] = useState("");

  const [condName, setCondName] = useState("");
  const [condDate, setCondDate] = useState("");
  const [condNotes, setCondNotes] = useState("");

  const [medName, setMedName] = useState("");
  const [medDose, setMedDose] = useState("");
  const [medFreq, setMedFreq] = useState("");

  const [contactName, setContactName] = useState("");
  const [contactRelation, setContactRelation] = useState("Spouse");
  const [contactPhone, setContactPhone] = useState("");

  const [newBloodGroup, setNewBloodGroup] = useState("O+");

  // Load employee profile
  useEffect(() => {
    if (!id) return;

    const loadEmp = async () => {
      setLoading(true);
      try {
        const { data, error } = await supabase.from("employees").select("*").eq("id", id).single();

        if (error) throw error;
        setEmployee(data);

        // If the logged in user is viewing their OWN record, unlock health immediately
        if (user?.id && data.user_id === user.id) {
          setHealthUnlocked(true);
        }
      } catch (e) {
        console.error("Employee detail error:", e);
      } finally {
        setLoading(false);
      }
    };

    loadEmp();
  }, [id, user?.id]);

  // Load Family Members
  const loadFamilyMembers = useCallback(async (targetUserId: string) => {
    setLoadingFamily(true);
    try {
      const { data, error } = await supabase
        .from("family_members")
        .select("*")
        .eq("user_id", targetUserId)
        .is("deleted_at", null)
        .order("created_at", { ascending: false });

      if (error) throw error;
      setFamilyMembers((data as FamilyMemberRecord[]) || []);
    } catch (err) {
      console.error("Failed to load family members:", err);
    } finally {
      setLoadingFamily(false);
    }
  }, []);

  // Fetch Health Records
  const fetchHealthRecords = useCallback(async (targetUserId: string) => {
    try {
      // 1. Medical profile
      let { data: med } = await supabase
        .from("medical_profiles")
        .select("*")
        .eq("owner_user_id", targetUserId)
        .maybeSingle();

      // If no medical profile exists yet, create one
      if (!med && targetUserId) {
        const { data: newMed } = await supabase
          .from("medical_profiles")
          .insert({ owner_user_id: targetUserId, blood_group: "O+" })
          .select()
          .single();
        med = newMed;
      }

      const { data: algs } = await supabase
        .from("allergies")
        .select("*")
        .eq("owner_user_id", targetUserId)
        .is("deleted_at", null);

      const { data: conds } = await supabase
        .from("conditions")
        .select("*")
        .eq("owner_user_id", targetUserId)
        .is("deleted_at", null);

      const { data: meds } = await supabase
        .from("medications")
        .select("*")
        .eq("owner_user_id", targetUserId)
        .is("deleted_at", null);

      const { data: contacts } = await supabase
        .from("emergency_contacts")
        .select("*")
        .eq("owner_user_id", targetUserId)
        .is("deleted_at", null);

      setHealthData({
        profile: med,
        allergies: algs || [],
        conditions: conds || [],
        medications: meds || [],
        contacts: contacts || [],
      });
    } catch (err) {
      console.error("Health fetch error:", err);
    }
  }, []);

  // When health is unlocked and employee has user_id, load records
  useEffect(() => {
    if (healthUnlocked && employee?.user_id) {
      fetchHealthRecords(employee.user_id);
    }
  }, [healthUnlocked, employee?.user_id, fetchHealthRecords]);

  // When family tab is activated, load family members
  useEffect(() => {
    if (activeTab === "family" && employee?.user_id) {
      loadFamilyMembers(employee.user_id);
    }
  }, [activeTab, employee?.user_id, loadFamilyMembers]);

  // Handle Administrative Clinical Health Unlock
  const handleUnlockHealth = async () => {
    if (clinicalReason.trim().length < 15) {
      setAccessError("Clinical access reason must be at least 15 characters long.");
      return;
    }

    setLoggingAccess(true);
    setAccessError(null);

    try {
      const { error: rpcErr } = await supabase.rpc("log_admin_health_access", {
        _target_employee_id: id!,
        _reason: clinicalReason.trim(),
      });

      if (rpcErr) throw rpcErr;
      setHealthUnlocked(true);
    } catch (err: unknown) {
      setAccessError(`Access denied: ${(err as Error).message}`);
    } finally {
      setLoggingAccess(false);
    }
  };

  // 1. ADD FAMILY MEMBER
  const handleAddFamilyMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee?.user_id || !famName.trim()) return;

    setSavingItem(true);
    try {
      const { error } = await supabase.from("family_members").insert({
        user_id: employee.user_id,
        full_name: famName.trim(),
        relation: famRelation,
        date_of_birth: famDob || null,
        gender: famGender,
        blood_group: famBloodGroup,
        phone: famPhone.trim() || null,
        is_dependent: famIsDependent,
      });

      if (error) throw error;

      setShowAddFamilyModal(false);
      setFamName("");
      setFamPhone("");
      setFamDob("");
      setFeedbackMessage("✅ Family dependent added successfully.");
      setTimeout(() => setFeedbackMessage(null), 3000);
      loadFamilyMembers(employee.user_id);
    } catch (err: unknown) {
      alert(`Error adding family member: ${(err as Error).message}`);
    } finally {
      setSavingItem(false);
    }
  };

  // DELETE FAMILY MEMBER
  const handleDeleteFamilyMember = async (familyMemberId: string) => {
    if (!confirm("Are you sure you want to remove this family member?")) return;
    try {
      const { error } = await supabase
        .from("family_members")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", familyMemberId);

      if (error) throw error;
      if (employee?.user_id) loadFamilyMembers(employee.user_id);
    } catch (err: unknown) {
      alert(`Error deleting family member: ${(err as Error).message}`);
    }
  };

  // 2. ADD ALLERGY
  const handleAddAllergy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee?.user_id || !healthData.profile?.id || !algName.trim()) return;

    setSavingItem(true);
    try {
      const { error } = await supabase.from("allergies").insert({
        owner_user_id: employee.user_id,
        medical_profile_id: healthData.profile.id,
        kind: algKind,
        allergen: algName.trim(),
        severity: algSeverity,
        reaction: algReaction.trim() || null,
      });

      if (error) throw error;

      setShowAddAllergyModal(false);
      setAlgName("");
      setAlgReaction("");
      setFeedbackMessage("✅ Allergy added to clinical profile.");
      setTimeout(() => setFeedbackMessage(null), 3000);
      fetchHealthRecords(employee.user_id);
    } catch (err: unknown) {
      alert(`Error adding allergy: ${(err as Error).message}`);
    } finally {
      setSavingItem(false);
    }
  };

  // 3. ADD MEDICAL CONDITION
  const handleAddCondition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee?.user_id || !healthData.profile?.id || !condName.trim()) return;

    setSavingItem(true);
    try {
      const { error } = await supabase.from("conditions").insert({
        owner_user_id: employee.user_id,
        medical_profile_id: healthData.profile.id,
        condition_name: condName.trim(),
        diagnosis_date: condDate || null,
        notes: condNotes.trim() || null,
      });

      if (error) throw error;

      setShowAddConditionModal(false);
      setCondName("");
      setCondNotes("");
      setCondDate("");
      setFeedbackMessage("✅ Diagnosed medical condition added.");
      setTimeout(() => setFeedbackMessage(null), 3000);
      fetchHealthRecords(employee.user_id);
    } catch (err: unknown) {
      alert(`Error adding condition: ${(err as Error).message}`);
    } finally {
      setSavingItem(false);
    }
  };

  // 4. ADD MEDICATION
  const handleAddMedication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee?.user_id || !healthData.profile?.id || !medName.trim()) return;

    setSavingItem(true);
    try {
      const { error } = await supabase.from("medications").insert({
        owner_user_id: employee.user_id,
        medical_profile_id: healthData.profile.id,
        name: medName.trim(),
        dose: medDose.trim() || null,
        frequency: medFreq.trim() || null,
      });

      if (error) throw error;

      setShowAddMedicationModal(false);
      setMedName("");
      setMedDose("");
      setMedFreq("");
      setFeedbackMessage("✅ Regular medication recorded.");
      setTimeout(() => setFeedbackMessage(null), 3000);
      fetchHealthRecords(employee.user_id);
    } catch (err: unknown) {
      alert(`Error adding medication: ${(err as Error).message}`);
    } finally {
      setSavingItem(false);
    }
  };

  // 5. ADD EMERGENCY CONTACT
  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee?.user_id || !contactName.trim() || !contactPhone.trim()) return;

    setSavingItem(true);
    try {
      const { error } = await supabase.from("emergency_contacts").insert({
        owner_user_id: employee.user_id,
        name: contactName.trim(),
        relation: contactRelation,
        phone: contactPhone.trim(),
        priority_order: healthData.contacts.length + 1,
      });

      if (error) throw error;

      setShowAddContactModal(false);
      setContactName("");
      setContactPhone("");
      setFeedbackMessage("✅ Emergency contact linked.");
      setTimeout(() => setFeedbackMessage(null), 3000);
      fetchHealthRecords(employee.user_id);
    } catch (err: unknown) {
      alert(`Error adding emergency contact: ${(err as Error).message}`);
    } finally {
      setSavingItem(false);
    }
  };

  // 6. UPDATE BLOOD GROUP
  const handleUpdateBloodGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee?.user_id) return;

    setSavingItem(true);
    try {
      const { error } = await supabase
        .from("medical_profiles")
        .update({ blood_group: newBloodGroup })
        .eq("owner_user_id", employee.user_id);

      if (error) throw error;

      setShowBloodGroupModal(false);
      setFeedbackMessage("✅ Blood group updated.");
      setTimeout(() => setFeedbackMessage(null), 3000);
      fetchHealthRecords(employee.user_id);
    } catch (err: unknown) {
      alert(`Error updating blood group: ${(err as Error).message}`);
    } finally {
      setSavingItem(false);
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

  const isSelf = user?.id === employee.user_id;
  const canEditAny = isSelf || role === "admin" || role === "org_admin" || role === "super_admin";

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

      {feedbackMessage && (
        <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-sm font-medium flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5 text-teal-600 flex-shrink-0" />
          <span>{feedbackMessage}</span>
        </div>
      )}

      {/* Hero Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col sm:flex-row items-center sm:items-start gap-6">
        <div className="w-20 h-20 rounded-2xl bg-teal-900 text-teal-100 flex items-center justify-center font-bold text-2xl shadow-md">
          {employee.full_name?.slice(0, 2).toUpperCase()}
        </div>
        <div className="flex-1 text-center sm:text-left space-y-1">
          <div className="flex items-center gap-2 justify-center sm:justify-start">
            <h1 className="text-2xl font-extrabold text-slate-900">{employee.full_name}</h1>
            {isSelf && <Badge className="bg-teal-700 text-white text-xs">My Profile</Badge>}
          </div>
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
          <User className="h-4 w-4" /> Profile Details
        </button>
        <button
          onClick={() => setActiveTab("health")}
          className={`py-3 px-4 text-sm font-semibold border-b-2 min-h-[44px] flex items-center gap-2 ${
            activeTab === "health"
              ? "border-teal-700 text-teal-800"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          <HeartPulse className="h-4 w-4 text-rose-500" /> Health & Emergency Profile
        </button>
        <button
          onClick={() => setActiveTab("family")}
          className={`py-3 px-4 text-sm font-semibold border-b-2 min-h-[44px] flex items-center gap-2 ${
            activeTab === "family"
              ? "border-teal-700 text-teal-800"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          <Users className="h-4 w-4 text-teal-600" /> Family Dependents ({familyMembers.length})
        </button>
        <button
          onClick={() => setActiveTab("history")}
          className={`py-3 px-4 text-sm font-semibold border-b-2 min-h-[44px] flex items-center gap-2 ${
            activeTab === "history"
              ? "border-teal-700 text-teal-800"
              : "border-transparent text-slate-500 hover:text-slate-900"
          }`}
        >
          <History className="h-4 w-4" /> Audit History
        </button>
      </div>

      {/* Tab 1: Profile */}
      {activeTab === "profile" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6">
          <div className="flex items-center justify-between border-b pb-4">
            <h3 className="text-base font-bold text-slate-900">Personal & Directory Details</h3>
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

      {/* Tab 2: Health Data */}
      {activeTab === "health" && (
        <div className="space-y-6">
          {!healthUnlocked ? (
            <div className="bg-white rounded-2xl border border-rose-200 p-8 shadow-sm max-w-xl mx-auto text-center space-y-4">
              <ShieldAlert className="h-12 w-12 text-rose-600 mx-auto" />
              <h2 className="text-xl font-bold text-slate-900">Clinical Reason Required</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                In compliance with DPDP Act 2023, administrative health record access requires a
                logged reason (minimum 15 characters) and patient consent.
              </p>

              <div className="text-left space-y-1">
                <label className="text-xs font-bold text-slate-700">Access Justification *</label>
                <Input
                  placeholder="e.g. Annual corporate health and clinical audit review"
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
            <div className="space-y-6">
              {/* Blood Group Header Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Primary Medical Identifiers
                  </h3>
                  <p className="text-xs text-slate-500">Core emergency triage information</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">
                      Blood Type
                    </span>
                    <Badge className="bg-rose-600 text-white text-base font-black px-3 py-1">
                      {healthData.profile?.blood_group || "O+"}
                    </Badge>
                  </div>
                  {canEditAny && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setShowBloodGroupModal(true)}
                      className="text-xs"
                    >
                      Change
                    </Button>
                  )}
                </div>
              </div>

              {/* Allergies Section */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b pb-3">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5 text-rose-600" />
                    <h3 className="font-bold text-slate-900">Allergies & Severe Reactions</h3>
                  </div>
                  {canEditAny && (
                    <Button
                      size="sm"
                      onClick={() => setShowAddAllergyModal(true)}
                      className="bg-rose-700 hover:bg-rose-800 text-white text-xs min-h-[36px]"
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" /> Add Allergy
                    </Button>
                  )}
                </div>

                {healthData.allergies.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No allergies recorded.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {healthData.allergies.map((alg) => (
                      <div
                        key={alg.id}
                        className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-rose-950 text-sm">{alg.allergen}</span>
                          <Badge className="bg-rose-700 text-white text-[10px] uppercase">
                            {alg.severity || "moderate"}
                          </Badge>
                        </div>
                        {alg.reaction && <p className="text-rose-800">Reaction: {alg.reaction}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Conditions Section */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b pb-3">
                  <div className="flex items-center gap-2">
                    <HeartPulse className="h-5 w-5 text-amber-600" />
                    <h3 className="font-bold text-slate-900">Diagnosed Medical Conditions</h3>
                  </div>
                  {canEditAny && (
                    <Button
                      size="sm"
                      onClick={() => setShowAddConditionModal(true)}
                      className="bg-amber-600 hover:bg-amber-700 text-white text-xs min-h-[36px]"
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" /> Add Condition
                    </Button>
                  )}
                </div>

                {healthData.conditions.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No medical conditions recorded.</p>
                ) : (
                  <div className="space-y-2.5">
                    {healthData.conditions.map((cond) => (
                      <div
                        key={cond.id}
                        className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-amber-950 text-sm">
                            {cond.condition_name}
                          </span>
                          {cond.diagnosis_date && (
                            <span className="text-[11px] text-amber-800 font-mono flex items-center gap-1">
                              <Calendar className="h-3 w-3" /> {cond.diagnosis_date}
                            </span>
                          )}
                        </div>
                        {cond.notes && <p className="text-amber-900">{cond.notes}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Medications Section */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b pb-3">
                  <div className="flex items-center gap-2">
                    <Pill className="h-5 w-5 text-teal-600" />
                    <h3 className="font-bold text-slate-900">Current Regular Medications</h3>
                  </div>
                  {canEditAny && (
                    <Button
                      size="sm"
                      onClick={() => setShowAddMedicationModal(true)}
                      className="bg-teal-700 hover:bg-teal-800 text-white text-xs min-h-[36px]"
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" /> Add Medication
                    </Button>
                  )}
                </div>

                {healthData.medications.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No medications recorded.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {healthData.medications.map((med) => (
                      <div
                        key={med.id}
                        className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                      >
                        <span className="font-bold text-slate-900 text-sm">{med.name}</span>
                        <div className="text-slate-600 mt-0.5">
                          {med.dose ? `Dose: ${med.dose}` : ""}{" "}
                          {med.frequency ? `• ${med.frequency}` : ""}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Emergency Contacts Section */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b pb-3">
                  <div className="flex items-center gap-2">
                    <PhoneCall className="h-5 w-5 text-emerald-600" />
                    <h3 className="font-bold text-slate-900">Emergency Contacts</h3>
                  </div>
                  {canEditAny && (
                    <Button
                      size="sm"
                      onClick={() => setShowAddContactModal(true)}
                      className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs min-h-[36px]"
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" /> Add Contact
                    </Button>
                  )}
                </div>

                {healthData.contacts.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No emergency contacts linked.</p>
                ) : (
                  <div className="space-y-2.5">
                    {healthData.contacts.map((contact) => (
                      <div
                        key={contact.id}
                        className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs flex items-center justify-between"
                      >
                        <div>
                          <span className="font-bold text-emerald-950 text-sm">{contact.name}</span>
                          <span className="text-emerald-700 ml-2">
                            ({contact.relation || "Contact"})
                          </span>
                          <div className="font-mono text-emerald-800 font-bold mt-0.5">
                            {contact.phone}
                          </div>
                        </div>
                        <a
                          href={`tel:${contact.phone}`}
                          className="bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold"
                        >
                          Call
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Family Dependents */}
      {activeTab === "family" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6">
          <div className="flex items-center justify-between border-b pb-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Family Members & Dependents</h3>
              <p className="text-xs text-slate-500">
                Registered family beneficiaries covered under employee emergency and health
                policies.
              </p>
            </div>
            {canEditAny && (
              <Button
                onClick={() => setShowAddFamilyModal(true)}
                className="bg-teal-700 hover:bg-teal-800 text-white min-h-[44px] flex items-center gap-1.5 font-bold text-xs"
              >
                <Plus className="h-4 w-4" /> Add Family Dependent
              </Button>
            )}
          </div>

          {loadingFamily ? (
            <div className="p-8 text-center text-slate-400 text-xs">
              Loading family dependents...
            </div>
          ) : familyMembers.length === 0 ? (
            <div className="p-8 text-center space-y-3 border border-dashed rounded-2xl">
              <Users className="h-10 w-10 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-700">
                No Family Dependents Registered
              </div>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Add spouses, children, or elderly parents to register their emergency blood groups
                and medical details.
              </p>
              {canEditAny && (
                <Button
                  size="sm"
                  onClick={() => setShowAddFamilyModal(true)}
                  className="bg-teal-700 text-white text-xs font-bold"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Add First Dependent
                </Button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {familyMembers.map((fam) => (
                <div
                  key={fam.id}
                  className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col justify-between space-y-3"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-bold text-slate-900 text-base">{fam.full_name}</h4>
                      <Badge className="bg-teal-100 text-teal-800 uppercase text-[10px] font-extrabold mt-1">
                        {fam.relation}
                      </Badge>
                      {fam.is_dependent && (
                        <Badge
                          variant="outline"
                          className="ml-1 text-[10px] text-emerald-700 border-emerald-300"
                        >
                          Dependent
                        </Badge>
                      )}
                    </div>
                    {canEditAny && (
                      <button
                        onClick={() => handleDeleteFamilyMember(fam.id)}
                        className="text-slate-400 hover:text-rose-600 p-1"
                        title="Remove dependent"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 border-t border-slate-200 pt-2 font-mono">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                        Blood Group
                      </span>
                      <span className="font-bold text-rose-700">
                        {fam.blood_group || "Unknown"}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                        Gender
                      </span>
                      <span>{fam.gender || "Unspecified"}</span>
                    </div>
                    {fam.date_of_birth && (
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                          DOB
                        </span>
                        <span>{fam.date_of_birth}</span>
                      </div>
                    )}
                    {fam.phone && (
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                          Phone
                        </span>
                        <span>{fam.phone}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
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
            <div>• Database triggers prevent updates and deletions from audit tables.</div>
            <div>
              • All administrative reads are permanently logged with timestamp and clinical
              justification.
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODALS */}
      {/* ===================================================================== */}

      {/* 1. ADD FAMILY MEMBER MODAL */}
      {showAddFamilyModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg text-slate-900">Add Family Dependent</h3>
              <button
                onClick={() => setShowAddFamilyModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAddFamilyMember} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Full Legal Name *</label>
                <Input
                  required
                  value={famName}
                  onChange={(e) => setFamName(e.target.value)}
                  placeholder="e.g. Sarah Doe"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Relationship *</label>
                  <select
                    value={famRelation}
                    onChange={(e) =>
                      setFamRelation(e.target.value as FamilyMemberRecord["relation"])
                    }
                    className="w-full h-10 px-2 border rounded-md"
                  >
                    <option value="spouse">Spouse</option>
                    <option value="child">Child</option>
                    <option value="father">Father</option>
                    <option value="mother">Mother</option>
                    <option value="sibling">Sibling</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Gender</label>
                  <select
                    value={famGender}
                    onChange={(e) => setFamGender(e.target.value)}
                    className="w-full h-10 px-2 border rounded-md"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Blood Group</label>
                  <select
                    value={famBloodGroup}
                    onChange={(e) => setFamBloodGroup(e.target.value)}
                    className="w-full h-10 px-2 border rounded-md"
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

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Date of Birth</label>
                  <Input type="date" value={famDob} onChange={(e) => setFamDob(e.target.value)} />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Emergency Phone Number
                </label>
                <Input
                  value={famPhone}
                  onChange={(e) => setFamPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                />
              </div>

              <div className="pt-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={famIsDependent}
                    onChange={(e) => setFamIsDependent(e.target.checked)}
                    className="h-4 w-4 text-teal-600 rounded"
                  />
                  <span>Mark as corporate medical insurance dependent</span>
                </label>
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddFamilyModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={savingItem}
                  className="bg-teal-700 text-white font-bold"
                >
                  {savingItem ? "Saving..." : "Add Dependent"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. ADD ALLERGY MODAL */}
      {showAddAllergyModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="font-bold text-lg text-slate-900">Add Allergy / Contraindication</h3>
            <form onSubmit={handleAddAllergy} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Allergen Name *</label>
                <Input
                  required
                  value={algName}
                  onChange={(e) => setAlgName(e.target.value)}
                  placeholder="e.g. Penicillin, Peanuts, Latex"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Allergy Kind</label>
                  <select
                    value={algKind}
                    onChange={(e) =>
                      setAlgKind(e.target.value as "drug" | "food" | "environmental" | "other")
                    }
                    className="w-full h-10 px-2 border rounded-md"
                  >
                    <option value="drug">Drug</option>
                    <option value="food">Food</option>
                    <option value="environmental">Environmental</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Severity</label>
                  <select
                    value={algSeverity}
                    onChange={(e) => setAlgSeverity(e.target.value)}
                    className="w-full h-10 px-2 border rounded-md"
                  >
                    <option value="mild">Mild</option>
                    <option value="moderate">Moderate</option>
                    <option value="severe">Severe (Anaphylaxis)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Reaction Description</label>
                <Input
                  value={algReaction}
                  onChange={(e) => setAlgReaction(e.target.value)}
                  placeholder="e.g. Skin rash, breathing difficulty"
                />
              </div>
              <div className="pt-3 flex justify-end gap-2 border-t">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddAllergyModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={savingItem}
                  className="bg-rose-700 text-white font-bold"
                >
                  {savingItem ? "Saving..." : "Save Allergy"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. ADD CONDITION MODAL */}
      {showAddConditionModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="font-bold text-lg text-slate-900">Add Diagnosed Medical Condition</h3>
            <form onSubmit={handleAddCondition} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Condition Name *</label>
                <Input
                  required
                  value={condName}
                  onChange={(e) => setCondName(e.target.value)}
                  placeholder="e.g. Type 1 Diabetes, Asthma, Hypertension"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Diagnosis Date</label>
                <Input type="date" value={condDate} onChange={(e) => setCondDate(e.target.value)} />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Clinical Notes / Emergency Instructions
                </label>
                <Input
                  value={condNotes}
                  onChange={(e) => setCondNotes(e.target.value)}
                  placeholder="e.g. Carry inhaler; insulin dependent"
                />
              </div>
              <div className="pt-3 flex justify-end gap-2 border-t">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddConditionModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={savingItem}
                  className="bg-amber-600 text-white font-bold"
                >
                  {savingItem ? "Saving..." : "Save Condition"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. ADD MEDICATION MODAL */}
      {showAddMedicationModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="font-bold text-lg text-slate-900">Add Current Medication</h3>
            <form onSubmit={handleAddMedication} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Medication Name *</label>
                <Input
                  required
                  value={medName}
                  onChange={(e) => setMedName(e.target.value)}
                  placeholder="e.g. Metformin, Salbutamol"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Dosage</label>
                  <Input
                    value={medDose}
                    onChange={(e) => setMedDose(e.target.value)}
                    placeholder="e.g. 500mg"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Frequency</label>
                  <Input
                    value={medFreq}
                    onChange={(e) => setMedFreq(e.target.value)}
                    placeholder="e.g. Twice daily"
                  />
                </div>
              </div>
              <div className="pt-3 flex justify-end gap-2 border-t">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddMedicationModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={savingItem}
                  className="bg-teal-700 text-white font-bold"
                >
                  {savingItem ? "Saving..." : "Save Medication"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. ADD EMERGENCY CONTACT MODAL */}
      {showAddContactModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="font-bold text-lg text-slate-900">Add Emergency Contact</h3>
            <form onSubmit={handleAddContact} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Contact Full Name *</label>
                <Input
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="e.g. John Doe"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Relationship</label>
                <Input
                  value={contactRelation}
                  onChange={(e) => setContactRelation(e.target.value)}
                  placeholder="e.g. Spouse, Brother"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Primary Phone Number *
                </label>
                <Input
                  required
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                />
              </div>
              <div className="pt-3 flex justify-end gap-2 border-t">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddContactModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={savingItem}
                  className="bg-emerald-700 text-white font-bold"
                >
                  {savingItem ? "Saving..." : "Save Contact"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. CHANGE BLOOD GROUP MODAL */}
      {showBloodGroupModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4">
            <h3 className="font-bold text-lg text-slate-900">Update Blood Group</h3>
            <form onSubmit={handleUpdateBloodGroup} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Select Blood Group *</label>
                <select
                  value={newBloodGroup}
                  onChange={(e) => setNewBloodGroup(e.target.value)}
                  className="w-full h-11 px-3 border rounded-md font-bold text-base"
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
              <div className="pt-3 flex justify-end gap-2 border-t">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowBloodGroupModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={savingItem}
                  className="bg-rose-700 text-white font-bold"
                >
                  {savingItem ? "Updating..." : "Update Blood Group"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
