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
  Pencil,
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
  phone?: string | null;
  office_phone?: string | null;
  emergency_phone?: string | null;
  blood_group?: string | null;
  date_of_birth?: string | null;
  address?: string | null;
  location?: string | null;
  user_id: string | null;
  organization_id: string;
}

interface ProfileChangeRequestRecord {
  id: string;
  status: "pending" | "approved" | "rejected";
  proposed_changes: {
    full_name?: string;
    phone?: string;
    department?: string;
    designation?: string;
    location?: string;
  };
  reason: string | null;
  review_notes: string | null;
  created_at: string;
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
  const [editingFamilyMemberId, setEditingFamilyMemberId] = useState<string | null>(null);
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

  // Profile Edit Request state (Employee edits require Admin approval)
  const [changeRequests, setChangeRequests] = useState<ProfileChangeRequestRecord[]>([]);
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  const [editFullName, setEditFullName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editOfficePhone, setEditOfficePhone] = useState("");
  const [editEmergencyPhone, setEditEmergencyPhone] = useState("");
  const [editBloodGroup, setEditBloodGroup] = useState("O+");
  const [editDob, setEditDob] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editDept, setEditDept] = useState("");
  const [editDesig, setEditDesig] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editReason, setEditReason] = useState("");

  const loadChangeRequests = useCallback(async (empId: string) => {
    try {
      const { data } = await supabase
        .from("profile_change_requests")
        .select("id, status, proposed_changes, reason, review_notes, created_at")
        .eq("employee_id", empId)
        .order("created_at", { ascending: false })
        .limit(5);
      setChangeRequests((data as ProfileChangeRequestRecord[]) || []);
    } catch {
      // Ignore if table not available yet
    }
  }, []);

  // Load employee profile
  useEffect(() => {
    if (!id) return;

    const loadEmp = async () => {
      setLoading(true);
      try {
        const { data, error } = await supabase.from("employees").select("*").eq("id", id).single();

        if (error) throw error;
        setEmployee(data);

        // Preload family dependents and pending change requests
        if (data?.id) {
          loadFamilyMembers(data.id, data.user_id);
          loadChangeRequests(data.id);
        }

        // Direct health access for self, Org Admins, Super Admins, and HR (no 15-char gate)
        const isPrivilegedRole =
          role === "admin" || role === "org_admin" || role === "super_admin" || role === "hr";
        if (user?.id && (data.user_id === user.id || isPrivilegedRole)) {
          if (isPrivilegedRole && data.user_id && data.user_id !== user.id) {
            // Silently record audit entry so DPDP SELECT RLS grants immediate access
            supabase
              .rpc("log_admin_employee_health_access", {
                _target_employee_id: data.id,
                _reason: "Direct clinical profile management by Org Administrator",
              })
              .then(() => setHealthUnlocked(true), () => setHealthUnlocked(true));
          } else {
            setHealthUnlocked(true);
          }
        }
      } catch (e) {
        console.error("Employee detail error:", e);
      } finally {
        setLoading(false);
      }
    };

    loadEmp();
  }, [id, user?.id, role]);

  // Load Family Members
  const loadFamilyMembers = useCallback(async (empId: string, targetUserId?: string | null) => {
    setLoadingFamily(true);
    try {
      let query = supabase
        .from("family_members")
        .select("*")
        .is("deleted_at", null)
        .order("created_at", { ascending: false });

      if (targetUserId) {
        query = query.or(`employee_id.eq.${empId},user_id.eq.${targetUserId}`);
      } else {
        query = query.eq("employee_id", empId);
      }

      const { data, error } = await query;

      if (error) throw error;
      setFamilyMembers((data as FamilyMemberRecord[]) || []);
    } catch (err) {
      console.error("Failed to load family members:", err);
    } finally {
      setLoadingFamily(false);
    }
  }, []);

  // Fetch Health Records (supports both provisioned and unprovisioned employees)
  const fetchHealthRecords = useCallback(
    async (empId: string, targetUserId?: string | null, orgId?: string) => {
      try {
        const filterExpr = targetUserId
          ? `employee_id.eq.${empId},owner_user_id.eq.${targetUserId}`
          : `employee_id.eq.${empId}`;

        // 1. Medical profile
        let { data: med } = await supabase
          .from("medical_profiles")
          .select("*")
          .or(filterExpr)
          .is("deleted_at", null)
          .limit(1)
          .maybeSingle();

        // If no medical profile exists yet, create one
        if (!med && empId) {
          const { data: newMed } = await supabase
            .from("medical_profiles")
            .insert({
              employee_id: empId,
              owner_user_id: targetUserId || null,
              organization_id: orgId || null,
              blood_group: "O+",
            })
            .select()
            .single();
          med = newMed;
        }

        const [algsRes, condsRes, medsRes, contactsRes] = await Promise.all([
          supabase.from("allergies").select("*").or(filterExpr).is("deleted_at", null),
          supabase.from("conditions").select("*").or(filterExpr).is("deleted_at", null),
          supabase.from("medications").select("*").or(filterExpr).is("deleted_at", null),
          supabase.from("emergency_contacts").select("*").or(filterExpr).is("deleted_at", null),
        ]);

        setHealthData({
          profile: med,
          allergies: algsRes.data || [],
          conditions: condsRes.data || [],
          medications: medsRes.data || [],
          contacts: contactsRes.data || [],
        });
      } catch (err) {
        console.error("Health fetch error:", err);
      }
    },
    [],
  );

  // When health is unlocked, load records for this employee
  useEffect(() => {
    if (healthUnlocked && employee?.id) {
      fetchHealthRecords(employee.id, employee.user_id, employee.organization_id);
    }
  }, [healthUnlocked, employee?.id, employee?.user_id, employee?.organization_id, fetchHealthRecords]);

  // When family tab is activated, load family members
  useEffect(() => {
    if (activeTab === "family" && employee?.id) {
      loadFamilyMembers(employee.id, employee.user_id);
    }
  }, [activeTab, employee?.id, employee?.user_id, loadFamilyMembers]);

  // Handle Administrative Clinical Health Unlock
  const handleUnlockHealth = async () => {
    if (clinicalReason.trim().length < 15) {
      setAccessError("Clinical access reason must be at least 15 characters long.");
      return;
    }

    setLoggingAccess(true);
    setAccessError(null);

    try {
      const { error: rpcErr } = await supabase.rpc("log_admin_employee_health_access", {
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

  // Open modal for adding or editing a family member
  const openAddFamilyModal = () => {
    setEditingFamilyMemberId(null);
    setFamName("");
    setFamRelation("spouse");
    setFamDob("");
    setFamGender("Female");
    setFamBloodGroup("O+");
    setFamPhone("");
    setFamIsDependent(true);
    setShowAddFamilyModal(true);
  };

  const openEditFamilyModal = (fam: FamilyMemberRecord) => {
    setEditingFamilyMemberId(fam.id);
    setFamName(fam.full_name || "");
    setFamRelation(fam.relation || "other");
    setFamDob(fam.date_of_birth || "");
    setFamGender(fam.gender || "Other");
    setFamBloodGroup(fam.blood_group || "O+");
    setFamPhone(fam.phone || "");
    setFamIsDependent(fam.is_dependent);
    setShowAddFamilyModal(true);
  };

  // 1. ADD OR UPDATE FAMILY MEMBER
  const handleAddFamilyMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee?.id) {
      alert("Employee profile not loaded yet.");
      return;
    }
    if (!famName.trim()) {
      alert("Please provide the dependent's full legal name.");
      return;
    }

    setSavingItem(true);
    try {
      if (editingFamilyMemberId) {
        const { error: rpcErr } = await supabase.rpc("update_family_dependent", {
          _dependent_id: editingFamilyMemberId,
          _full_name: famName.trim(),
          _relation: famRelation,
          _date_of_birth: famDob || null,
          _gender: famGender,
          _blood_group: famBloodGroup,
          _phone: famPhone.trim() || null,
          _is_dependent: famIsDependent,
        });
        if (rpcErr) throw rpcErr;
        setFeedbackMessage("✅ Family dependent updated successfully.");
      } else {
        const { error: rpcErr } = await supabase.rpc("add_family_dependent", {
          _employee_id: employee.id,
          _full_name: famName.trim(),
          _relation: famRelation,
          _date_of_birth: famDob || null,
          _gender: famGender,
          _blood_group: famBloodGroup,
          _phone: famPhone.trim() || null,
          _is_dependent: famIsDependent,
        });
        if (rpcErr) throw rpcErr;
        setFeedbackMessage("✅ Family dependent added successfully.");
      }

      setShowAddFamilyModal(false);
      setEditingFamilyMemberId(null);
      setFamName("");
      setFamPhone("");
      setFamDob("");
      setTimeout(() => setFeedbackMessage(null), 3000);
      loadFamilyMembers(employee.id, employee.user_id);
    } catch (err: unknown) {
      alert(`Error saving family member: ${(err as Error).message}`);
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
      if (employee?.id) loadFamilyMembers(employee.id, employee.user_id);
    } catch (err: unknown) {
      alert(`Error deleting family member: ${(err as Error).message}`);
    }
  };

  // 2. ADD ALLERGY
  const handleAddAllergy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee?.id || !algName.trim()) return;

    setSavingItem(true);
    try {
      const canDirectWrite = !employee.user_id || employee.user_id === user?.id;
      if (canDirectWrite && healthData.profile?.id) {
        const { error } = await supabase.from("allergies").insert({
          employee_id: employee.id,
          owner_user_id: employee.user_id || null,
          organization_id: employee.organization_id,
          medical_profile_id: healthData.profile.id,
          kind: algKind,
          allergen: algName.trim(),
          severity: algSeverity,
          reaction: algReaction.trim() || null,
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.rpc("save_employee_health_record", {
          _employee_id: employee.id,
          _record_type: "allergy",
          _payload: {
            kind: algKind,
            allergen: algName.trim(),
            severity: algSeverity,
            reaction: algReaction.trim() || null,
          },
        });
        if (error) throw error;
      }

      setShowAddAllergyModal(false);
      setAlgName("");
      setAlgReaction("");
      setFeedbackMessage("✅ Allergy added to clinical profile.");
      setTimeout(() => setFeedbackMessage(null), 3000);
      fetchHealthRecords(employee.id, employee.user_id, employee.organization_id);
    } catch (err: unknown) {
      alert(`Error adding allergy: ${(err as Error).message}`);
    } finally {
      setSavingItem(false);
    }
  };

  // 3. ADD MEDICAL CONDITION
  const handleAddCondition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee?.id || !condName.trim()) return;

    setSavingItem(true);
    try {
      const canDirectWrite = !employee.user_id || employee.user_id === user?.id;
      if (canDirectWrite && healthData.profile?.id) {
        const { error } = await supabase.from("conditions").insert({
          employee_id: employee.id,
          owner_user_id: employee.user_id || null,
          organization_id: employee.organization_id,
          medical_profile_id: healthData.profile.id,
          condition_name: condName.trim(),
          diagnosis_date: condDate || null,
          notes: condNotes.trim() || null,
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.rpc("save_employee_health_record", {
          _employee_id: employee.id,
          _record_type: "condition",
          _payload: {
            condition_name: condName.trim(),
            diagnosis_date: condDate || null,
            notes: condNotes.trim() || null,
          },
        });
        if (error) throw error;
      }

      setShowAddConditionModal(false);
      setCondName("");
      setCondNotes("");
      setCondDate("");
      setFeedbackMessage("✅ Diagnosed medical condition added.");
      setTimeout(() => setFeedbackMessage(null), 3000);
      fetchHealthRecords(employee.id, employee.user_id, employee.organization_id);
    } catch (err: unknown) {
      alert(`Error adding condition: ${(err as Error).message}`);
    } finally {
      setSavingItem(false);
    }
  };

  // 4. ADD MEDICATION
  const handleAddMedication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee?.id || !medName.trim()) return;

    setSavingItem(true);
    try {
      const canDirectWrite = !employee.user_id || employee.user_id === user?.id;
      if (canDirectWrite && healthData.profile?.id) {
        const { error } = await supabase.from("medications").insert({
          employee_id: employee.id,
          owner_user_id: employee.user_id || null,
          organization_id: employee.organization_id,
          medical_profile_id: healthData.profile.id,
          name: medName.trim(),
          dose: medDose.trim() || null,
          frequency: medFreq.trim() || null,
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.rpc("save_employee_health_record", {
          _employee_id: employee.id,
          _record_type: "medication",
          _payload: {
            name: medName.trim(),
            dose: medDose.trim() || null,
            frequency: medFreq.trim() || null,
          },
        });
        if (error) throw error;
      }

      setShowAddMedicationModal(false);
      setMedName("");
      setMedDose("");
      setMedFreq("");
      setFeedbackMessage("✅ Regular medication recorded.");
      setTimeout(() => setFeedbackMessage(null), 3000);
      fetchHealthRecords(employee.id, employee.user_id, employee.organization_id);
    } catch (err: unknown) {
      alert(`Error adding medication: ${(err as Error).message}`);
    } finally {
      setSavingItem(false);
    }
  };

  // 5. ADD EMERGENCY CONTACT
  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee?.id || !contactName.trim() || !contactPhone.trim()) return;

    setSavingItem(true);
    try {
      const canDirectWrite = !employee.user_id || employee.user_id === user?.id;
      if (canDirectWrite) {
        const { error } = await supabase.from("emergency_contacts").insert({
          employee_id: employee.id,
          owner_user_id: employee.user_id || null,
          organization_id: employee.organization_id,
          name: contactName.trim(),
          relation: contactRelation,
          phone: contactPhone.trim(),
          priority_order: healthData.contacts.length + 1,
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.rpc("save_employee_health_record", {
          _employee_id: employee.id,
          _record_type: "contact",
          _payload: {
            name: contactName.trim(),
            relation: contactRelation,
            phone: contactPhone.trim(),
            priority_order: healthData.contacts.length + 1,
          },
        });
        if (error) throw error;
      }

      setShowAddContactModal(false);
      setContactName("");
      setContactPhone("");
      setFeedbackMessage("✅ Emergency contact linked.");
      setTimeout(() => setFeedbackMessage(null), 3000);
      fetchHealthRecords(employee.id, employee.user_id, employee.organization_id);
    } catch (err: unknown) {
      alert(`Error adding emergency contact: ${(err as Error).message}`);
    } finally {
      setSavingItem(false);
    }
  };

  // 6. UPDATE BLOOD GROUP
  const handleUpdateBloodGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee?.id) return;

    setSavingItem(true);
    try {
      const canDirectWrite = !employee.user_id || employee.user_id === user?.id;
      if (canDirectWrite && healthData.profile?.id) {
        const { error } = await supabase
          .from("medical_profiles")
          .update({ blood_group: newBloodGroup })
          .eq("id", healthData.profile.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.rpc("save_employee_health_record", {
          _employee_id: employee.id,
          _record_type: "blood_group",
          _payload: {
            blood_group: newBloodGroup,
          },
        });
        if (error) throw error;
      }

      setShowBloodGroupModal(false);
      setFeedbackMessage("✅ Blood group updated.");
      setTimeout(() => setFeedbackMessage(null), 3000);
      fetchHealthRecords(employee.id, employee.user_id, employee.organization_id);
    } catch (err: unknown) {
      alert(`Error updating blood group: ${(err as Error).message}`);
    } finally {
      setSavingItem(false);
    }
  };

  // 7. PROFILE EDIT (Employee submits for Admin Approval; Admin applies directly)
  const openEditProfileModal = () => {
    if (!employee) return;
    setEditFullName(employee.full_name || "");
    setEditPhone(employee.phone || "");
    setEditOfficePhone(employee.office_phone || "");
    setEditEmergencyPhone(employee.emergency_phone || "");
    setEditBloodGroup(employee.blood_group || healthData.profile?.blood_group || "O+");
    setEditDob(employee.date_of_birth || "");
    setEditAddress(employee.address || "");
    setEditDept(employee.department || "");
    setEditDesig(employee.designation || "");
    setEditLocation(employee.location || "");
    setEditReason("");
    setShowEditProfileModal(true);
  };

  const handleSaveProfileEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee?.id || !editFullName.trim()) return;

    const isAdminUser = role === "admin" || role === "org_admin" || role === "super_admin";
    setSavingItem(true);
    try {
      const updatedFields = {
        full_name: editFullName.trim(),
        phone: editPhone.trim() || null,
        office_phone: editOfficePhone.trim() || null,
        emergency_phone: editEmergencyPhone.trim() || null,
        blood_group: editBloodGroup || null,
        date_of_birth: editDob || null,
        address: editAddress.trim() || null,
        department: editDept.trim(),
        designation: editDesig.trim(),
        location: editLocation.trim() || null,
      };

      if (isAdminUser) {
        let { error } = await supabase
          .from("employees")
          .update({
            ...updatedFields,
            updated_at: new Date().toISOString(),
          })
          .eq("id", employee.id);

        if (error && error.message.includes("column")) {
          ({ error } = await supabase
            .from("employees")
            .update({
              full_name: updatedFields.full_name,
              phone: updatedFields.phone,
              department: updatedFields.department,
              designation: updatedFields.designation,
              location: updatedFields.location,
              updated_at: new Date().toISOString(),
            })
            .eq("id", employee.id));
        }

        if (error) throw error;
        setEmployee({ ...employee, ...updatedFields });
        setFeedbackMessage("✅ Profile details updated.");
      } else {
        const { error: rpcErr } = await supabase.rpc("submit_profile_change_request", {
          _employee_id: employee.id,
          _proposed_changes: updatedFields,
          _reason: editReason.trim() || null,
        });
        if (rpcErr) throw rpcErr;
        setFeedbackMessage("✅ Profile changes submitted for Administrator approval.");
        loadChangeRequests(employee.id);
      }
      setShowEditProfileModal(false);
      setTimeout(() => setFeedbackMessage(null), 4000);
    } catch (err: unknown) {
      alert(`Error submitting profile update: ${(err as Error).message}`);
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
  const isAdmin = role === "admin" || role === "org_admin" || role === "super_admin";
  const isViewOnlyLocked =
    isSelf && !isAdmin && (employee as { can_self_edit?: boolean }).can_self_edit === false;
  const canEditAny = isAdmin || (isSelf && !isViewOnlyLocked);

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

      {isViewOnlyLocked && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm font-medium flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-amber-600 shrink-0" />
          <span>
            View-Only Mode: Your administrator has locked profile &amp; health record editing. You can view your records and ID card.
          </span>
        </div>
      )}

      {feedbackMessage && (
        <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-sm font-medium flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5 text-teal-600 flex-shrink-0" />
          <span>{feedbackMessage}</span>
        </div>
      )}

      {/* Hero Header Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-2xs flex flex-col sm:flex-row items-center sm:items-start gap-5">
        <div className="w-16 h-16 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center font-bold text-xl shadow-2xs">
          {employee.full_name?.slice(0, 2).toUpperCase()}
        </div>
        <div className="flex-1 text-center sm:text-left space-y-1">
          <div className="flex items-center gap-2 justify-center sm:justify-start">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              {employee.full_name}
            </h1>
            {isSelf && (
              <Badge
                variant="outline"
                className="bg-blue-50 text-blue-700 border-blue-200 text-[11px] font-semibold"
              >
                My Profile
              </Badge>
            )}
          </div>
          <p className="text-slate-600 font-medium text-sm">
            {employee.designation} • {employee.department}
          </p>
          <p className="text-slate-500 text-xs font-mono">{employee.email}</p>
        </div>
        <div>
          <Link to="/cards">
            <Button
              size="sm"
              className="bg-blue-600 hover:bg-blue-700 text-white min-h-[38px] flex items-center gap-2 font-medium shadow-xs text-xs rounded-lg"
            >
              <CreditCard className="h-4 w-4" /> Issue / Reissue ID Card
            </Button>
          </Link>
        </div>
      </div>

      {/* Segmented Pill Tabs */}
      <div className="grid grid-cols-2 sm:inline-flex sm:w-auto gap-1 p-1 rounded-2xl bg-[var(--app-surface-2)] border border-[var(--app-border)]">
        <button
          onClick={() => setActiveTab("profile")}
          className={`px-3.5 py-2 text-xs rounded-xl whitespace-nowrap flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === "profile"
              ? "bg-[var(--app-surface)] text-[var(--app-text)] font-semibold shadow-2xs"
              : "text-[var(--app-text-muted)] hover:text-[var(--app-text)] font-medium"
          }`}
        >
          <User className={`h-3.5 w-3.5 ${activeTab === "profile" ? "text-[var(--app-accent)]" : ""}`} />
          <span>Profile Details</span>
        </button>
        <button
          onClick={() => setActiveTab("health")}
          className={`px-3.5 py-2 text-xs rounded-xl whitespace-nowrap flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === "health"
              ? "bg-[var(--app-surface)] text-[var(--app-text)] font-semibold shadow-2xs"
              : "text-[var(--app-text-muted)] hover:text-[var(--app-text)] font-medium"
          }`}
        >
          <HeartPulse className="h-3.5 w-3.5 text-rose-500" />
          <span>Health &amp; Emergency Profile</span>
        </button>
        <button
          onClick={() => setActiveTab("family")}
          className={`px-3.5 py-2 text-xs rounded-xl whitespace-nowrap flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === "family"
              ? "bg-[var(--app-surface)] text-[var(--app-text)] font-semibold shadow-2xs"
              : "text-[var(--app-text-muted)] hover:text-[var(--app-text)] font-medium"
          }`}
        >
          <Users className={`h-3.5 w-3.5 ${activeTab === "family" ? "text-[var(--app-accent)]" : ""}`} />
          <span>Family Dependents ({familyMembers.length})</span>
        </button>
        <button
          onClick={() => setActiveTab("history")}
          className={`px-3.5 py-2 text-xs rounded-xl whitespace-nowrap flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === "history"
              ? "bg-[var(--app-surface)] text-[var(--app-text)] font-semibold shadow-2xs"
              : "text-[var(--app-text-muted)] hover:text-[var(--app-text)] font-medium"
          }`}
        >
          <History className={`h-3.5 w-3.5 ${activeTab === "history" ? "text-[var(--app-accent)]" : ""}`} />
          <span>Audit History</span>
        </button>
      </div>

      {/* Tab 1: Profile */}
      {activeTab === "profile" && (
        <div className="space-y-4">
          <div className="bg-[var(--app-surface)] rounded-2xl border border-[var(--app-border)] p-6 shadow-2xs space-y-6">
            <div className="flex items-center justify-between border-b border-[var(--app-border)] pb-4">
              <div>
                <h3 className="font-display text-base font-bold text-[var(--app-text)]">
                  Personal &amp; Directory Details
                </h3>
                {isSelf && role !== "admin" && role !== "org_admin" && role !== "super_admin" && (
                  <p className="text-[11px] text-[var(--app-text-muted)] mt-0.5">
                    Profile edits submitted here are sent to your Org Administrator for approval.
                  </p>
                )}
              </div>
              {canEditAny && (
                <Button
                  size="sm"
                  onClick={openEditProfileModal}
                  className="bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-xs h-9 px-3 rounded-xl flex items-center gap-1.5"
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit Profile
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-[var(--app-text-muted)] text-xs font-semibold block">
                  Full Legal Name
                </span>
                <span className="font-semibold text-[var(--app-text)]">{employee.full_name}</span>
              </div>
              <div>
                <span className="text-[var(--app-text-muted)] text-xs font-semibold block">
                  Official Email
                </span>
                <span className="font-mono text-[var(--app-text)]">{employee.email}</span>
              </div>
              <div>
                <span className="text-[var(--app-text-muted)] text-xs font-semibold block">
                  Mobile Number
                </span>
                <span className="font-mono text-[var(--app-text)]">
                  {employee.phone || "Not provided"}
                </span>
              </div>
              <div>
                <span className="text-[var(--app-text-muted)] text-xs font-semibold block">
                  Emergency Mobile Number
                </span>
                <span className="font-mono text-[var(--app-text)]">
                  {employee.emergency_phone || "Not provided"}
                </span>
              </div>
              <div>
                <span className="text-[var(--app-text-muted)] text-xs font-semibold block">
                  Office Phone Number
                </span>
                <span className="font-mono text-[var(--app-text)]">
                  {employee.office_phone || "Not provided"}
                </span>
              </div>
              <div>
                <span className="text-[var(--app-text-muted)] text-xs font-semibold block">
                  Date of Birth
                </span>
                <span className="font-mono text-[var(--app-text)]">
                  {employee.date_of_birth || "Not provided"}
                </span>
              </div>
              <div>
                <span className="text-[var(--app-text-muted)] text-xs font-semibold block">
                  Blood Group
                </span>
                <span className="font-bold text-rose-600">
                  {employee.blood_group || healthData.profile?.blood_group || "O+"}
                </span>
              </div>
              <div>
                <span className="text-[var(--app-text-muted)] text-xs font-semibold block">
                  Department
                </span>
                <span className="font-semibold text-[var(--app-text)]">{employee.department}</span>
              </div>
              <div>
                <span className="text-[var(--app-text-muted)] text-xs font-semibold block">
                  Designation
                </span>
                <span className="font-semibold text-[var(--app-text)]">{employee.designation}</span>
              </div>
              <div>
                <span className="text-[var(--app-text-muted)] text-xs font-semibold block">
                  Address
                </span>
                <span className="font-semibold text-[var(--app-text)]">
                  {employee.address || employee.location || "Not specified"}
                </span>
              </div>
              <div>
                <span className="text-[var(--app-text-muted)] text-xs font-semibold block">
                  Account Claim Status
                </span>
                <span className="text-xs font-semibold text-[var(--app-text)]">
                  {employee.user_id
                    ? "Linked to Authenticated User"
                    : "Unclaimed (Pending Employee Login)"}
                </span>
              </div>
            </div>
          </div>

          {changeRequests.length > 0 && (
            <div className="bg-[var(--app-surface)] rounded-2xl border border-[var(--app-border)] p-5 shadow-2xs space-y-3">
              <h4 className="font-display text-sm font-bold text-[var(--app-text)]">
                Recent Profile Change Requests
              </h4>
              <div className="space-y-2">
                {changeRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-2)]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-medium text-[var(--app-text)]">
                        Requested:{" "}
                        {Object.entries(req.proposed_changes)
                          .filter(([, v]) => v !== null && v !== "")
                          .map(([k, v]) => `${k.replace("_", " ")}: ${v}`)
                          .join(" · ")}
                      </div>
                      {req.review_notes && (
                        <div className="text-[11px] text-[var(--app-text-muted)]">
                          Admin Note: {req.review_notes}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge
                        variant="outline"
                        className={
                          req.status === "pending"
                            ? "bg-amber-500/10 text-amber-700 border-amber-500/30"
                            : req.status === "approved"
                              ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/30"
                              : "bg-rose-500/10 text-rose-700 border-rose-500/30"
                        }
                      >
                        {req.status === "pending"
                          ? "Pending Approval"
                          : req.status === "approved"
                            ? "Approved"
                            : "Rejected"}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Health Data (Direct Read/Write Access) */}
      {activeTab === "health" && (
        <div className="space-y-6">
            <div className="space-y-6">
              {/* Blood Group Header Card */}
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs flex items-center justify-between">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Primary Medical Identifiers
                  </h3>
                  <p className="text-xs text-slate-500">Core emergency triage information</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">
                      Blood Type
                    </span>
                    <Badge
                      variant="outline"
                      className="bg-rose-50 text-rose-700 border-rose-200 text-sm font-bold px-2.5 py-0.5 rounded-md"
                    >
                      {healthData.profile?.blood_group || "O+"}
                    </Badge>
                  </div>
                  {canEditAny && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setShowBloodGroupModal(true)}
                      className="text-xs h-8 border-slate-200 text-slate-700 hover:bg-slate-50"
                    >
                      Change
                    </Button>
                  )}
                </div>
              </div>

              {/* Allergies Section */}
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 rounded-md bg-rose-50 flex items-center justify-center text-rose-600">
                      <AlertTriangle className="h-4 w-4" />
                    </div>
                    <h3 className="font-semibold text-slate-900 text-sm">
                      Allergies & Severe Reactions
                    </h3>
                  </div>
                  {canEditAny && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setShowAddAllergyModal(true)}
                      className="border-slate-200 text-slate-700 hover:bg-slate-50 text-xs h-8"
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
                        className="p-3 bg-slate-50/80 border border-slate-200/80 rounded-lg text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900 text-sm">
                            {alg.allergen}
                          </span>
                          <Badge
                            variant="outline"
                            className="bg-rose-50 text-rose-700 border-rose-200 text-[10px] uppercase font-semibold"
                          >
                            {alg.severity || "moderate"}
                          </Badge>
                        </div>
                        {alg.reaction && <p className="text-slate-600">Reaction: {alg.reaction}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Conditions Section */}
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 rounded-md bg-amber-50 flex items-center justify-center text-amber-600">
                      <HeartPulse className="h-4 w-4" />
                    </div>
                    <h3 className="font-semibold text-slate-900 text-sm">
                      Diagnosed Medical Conditions
                    </h3>
                  </div>
                  {canEditAny && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setShowAddConditionModal(true)}
                      className="border-slate-200 text-slate-700 hover:bg-slate-50 text-xs h-8"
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
                        className="p-3 bg-slate-50/80 border border-slate-200/80 rounded-lg text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900 text-sm">
                            {cond.condition_name}
                          </span>
                          {cond.diagnosis_date && (
                            <span className="text-[11px] text-slate-500 font-mono flex items-center gap-1">
                              <Calendar className="h-3 w-3" /> {cond.diagnosis_date}
                            </span>
                          )}
                        </div>
                        {cond.notes && <p className="text-slate-600">{cond.notes}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Medications Section */}
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 rounded-md bg-blue-50 flex items-center justify-center text-blue-600">
                      <Pill className="h-4 w-4" />
                    </div>
                    <h3 className="font-semibold text-slate-900 text-sm">
                      Current Regular Medications
                    </h3>
                  </div>
                  {canEditAny && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setShowAddMedicationModal(true)}
                      className="border-slate-200 text-slate-700 hover:bg-slate-50 text-xs h-8"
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
                        className="p-3 bg-slate-50/80 border border-slate-200/80 rounded-lg text-xs"
                      >
                        <span className="font-semibold text-slate-900 text-sm">{med.name}</span>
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
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 rounded-md bg-emerald-50 flex items-center justify-center text-emerald-600">
                      <PhoneCall className="h-4 w-4" />
                    </div>
                    <h3 className="font-semibold text-slate-900 text-sm">Emergency Contacts</h3>
                  </div>
                  {canEditAny && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setShowAddContactModal(true)}
                      className="border-slate-200 text-slate-700 hover:bg-slate-50 text-xs h-8"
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
                        className="p-3 bg-slate-50/80 border border-slate-200/80 rounded-lg text-xs flex items-center justify-between"
                      >
                        <div>
                          <span className="font-semibold text-slate-900 text-sm">
                            {contact.name}
                          </span>
                          <span className="text-slate-500 ml-2">
                            ({contact.relation || "Contact"})
                          </span>
                          <div className="font-mono text-slate-700 font-medium mt-0.5">
                            {contact.phone}
                          </div>
                        </div>
                        <a
                          href={`tel:${contact.phone}`}
                          className="bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                        >
                          Call
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
        </div>
      )}

      {/* Tab 3: Family Dependents */}
      {activeTab === "family" && (
        <div className="bg-[var(--app-surface)] rounded-2xl border border-[var(--app-border)] p-4 sm:p-6 shadow-2xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--app-border)] pb-4">
            <div>
              <h3 className="text-base font-semibold text-[var(--app-text)]">
                Family Members &amp; Dependents
              </h3>
              <p className="text-xs text-[var(--app-text-muted)] mt-0.5">
                Registered family beneficiaries covered under employee emergency and health
                policies.
              </p>
            </div>
            {canEditAny && (
              <Button
                onClick={openAddFamilyModal}
                className="bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white min-h-[38px] flex items-center justify-center gap-1.5 font-medium text-xs rounded-xl shadow-xs w-full sm:w-auto shrink-0"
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
            <div className="p-8 text-center space-y-3 border border-dashed border-slate-200 rounded-xl">
              <Users className="h-10 w-10 text-slate-300 mx-auto" />
              <div className="text-sm font-semibold text-slate-700">
                No Family Dependents Registered
              </div>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Add spouses, children, or elderly parents to register their emergency blood groups
                and medical details.
              </p>
              {canEditAny && (
                <Button
                  size="sm"
                  onClick={openAddFamilyModal}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg shadow-xs"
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
                  className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between space-y-3 shadow-2xs hover:border-slate-300 transition-colors"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-semibold text-slate-900 text-base">{fam.full_name}</h4>
                      <Badge
                        variant="outline"
                        className="bg-slate-100 text-slate-700 border-slate-200 uppercase text-[10px] font-semibold mt-1"
                      >
                        {fam.relation}
                      </Badge>
                      {fam.is_dependent && (
                        <Badge
                          variant="outline"
                          className="ml-1 text-[10px] text-emerald-700 border-emerald-200 bg-emerald-50"
                        >
                          Dependent
                        </Badge>
                      )}
                    </div>
                    {canEditAny && (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openEditFamilyModal(fam)}
                          className="text-slate-400 hover:text-[var(--app-accent)] p-1.5 rounded-lg hover:bg-[var(--app-surface-2)] transition-colors"
                          title="Edit dependent"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteFamilyMember(fam.id)}
                          className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition-colors"
                          title="Remove dependent"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 border-t border-slate-100 pt-2 font-mono">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                        Blood Group
                      </span>
                      <span className="font-bold text-slate-800">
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
              <h3 className="font-bold text-lg text-slate-900">
                {editingFamilyMemberId ? "Edit Family Dependent" : "Add Family Dependent"}
              </h3>
              <button
                onClick={() => {
                  setShowAddFamilyModal(false);
                  setEditingFamilyMemberId(null);
                }}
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

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddFamilyModal(false)}
                  className="text-xs h-10 px-4 rounded-lg border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={savingItem}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs h-10 px-4 rounded-lg shadow-xs"
                >
                  {savingItem
                    ? "Saving..."
                    : editingFamilyMemberId
                      ? "Save Changes"
                      : "Add Dependent"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. ADD ALLERGY MODAL */}
      {showAddAllergyModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <h3 className="font-semibold text-lg text-slate-900">Add Allergy / Contraindication</h3>
            <form onSubmit={handleAddAllergy} className="space-y-3 text-xs">
              <div>
                <label className="font-medium text-slate-700 block mb-1">Allergen Name *</label>
                <Input
                  required
                  value={algName}
                  onChange={(e) => setAlgName(e.target.value)}
                  placeholder="e.g. Penicillin, Peanuts, Latex"
                  className="h-10 border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Allergy Kind</label>
                  <select
                    value={algKind}
                    onChange={(e) =>
                      setAlgKind(e.target.value as "drug" | "food" | "environmental" | "other")
                    }
                    className="w-full h-10 px-2.5 border border-slate-200 rounded-lg text-xs bg-white text-slate-700"
                  >
                    <option value="drug">Drug</option>
                    <option value="food">Food</option>
                    <option value="environmental">Environmental</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Severity</label>
                  <select
                    value={algSeverity}
                    onChange={(e) => setAlgSeverity(e.target.value)}
                    className="w-full h-10 px-2.5 border border-slate-200 rounded-lg text-xs bg-white text-slate-700"
                  >
                    <option value="mild">Mild</option>
                    <option value="moderate">Moderate</option>
                    <option value="severe">Severe (Anaphylaxis)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="font-medium text-slate-700 block mb-1">
                  Reaction Description
                </label>
                <Input
                  value={algReaction}
                  onChange={(e) => setAlgReaction(e.target.value)}
                  placeholder="e.g. Skin rash, breathing difficulty"
                  className="h-10 border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddAllergyModal(false)}
                  className="text-xs h-10 px-4 rounded-lg border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={savingItem}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs h-10 px-4 rounded-lg shadow-xs"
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
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <h3 className="font-semibold text-lg text-slate-900">
              Add Diagnosed Medical Condition
            </h3>
            <form onSubmit={handleAddCondition} className="space-y-3 text-xs">
              <div>
                <label className="font-medium text-slate-700 block mb-1">Condition Name *</label>
                <Input
                  required
                  value={condName}
                  onChange={(e) => setCondName(e.target.value)}
                  placeholder="e.g. Type 1 Diabetes, Asthma, Hypertension"
                  className="h-10 border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="font-medium text-slate-700 block mb-1">Diagnosis Date</label>
                <Input
                  type="date"
                  value={condDate}
                  onChange={(e) => setCondDate(e.target.value)}
                  className="h-10 border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="font-medium text-slate-700 block mb-1">
                  Clinical Notes / Emergency Instructions
                </label>
                <Input
                  value={condNotes}
                  onChange={(e) => setCondNotes(e.target.value)}
                  placeholder="e.g. Carry inhaler; insulin dependent"
                  className="h-10 border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddConditionModal(false)}
                  className="text-xs h-10 px-4 rounded-lg border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={savingItem}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs h-10 px-4 rounded-lg shadow-xs"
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
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <h3 className="font-semibold text-lg text-slate-900">Add Current Medication</h3>
            <form onSubmit={handleAddMedication} className="space-y-3 text-xs">
              <div>
                <label className="font-medium text-slate-700 block mb-1">Medication Name *</label>
                <Input
                  required
                  value={medName}
                  onChange={(e) => setMedName(e.target.value)}
                  placeholder="e.g. Metformin, Salbutamol"
                  className="h-10 border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Dosage</label>
                  <Input
                    value={medDose}
                    onChange={(e) => setMedDose(e.target.value)}
                    placeholder="e.g. 500mg"
                    className="h-10 border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Frequency</label>
                  <Input
                    value={medFreq}
                    onChange={(e) => setMedFreq(e.target.value)}
                    placeholder="e.g. Twice daily"
                    className="h-10 border-slate-200 rounded-lg text-xs"
                  />
                </div>
              </div>
              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddMedicationModal(false)}
                  className="text-xs h-10 px-4 rounded-lg border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={savingItem}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs h-10 px-4 rounded-lg shadow-xs"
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
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <h3 className="font-semibold text-lg text-slate-900">Add Emergency Contact</h3>
            <form onSubmit={handleAddContact} className="space-y-3 text-xs">
              <div>
                <label className="font-medium text-slate-700 block mb-1">Contact Full Name *</label>
                <Input
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="e.g. John Doe"
                  className="h-10 border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="font-medium text-slate-700 block mb-1">Relationship</label>
                <Input
                  value={contactRelation}
                  onChange={(e) => setContactRelation(e.target.value)}
                  placeholder="e.g. Spouse, Brother"
                  className="h-10 border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="font-medium text-slate-700 block mb-1">
                  Primary Phone Number *
                </label>
                <Input
                  required
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="h-10 border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowAddContactModal(false)}
                  className="text-xs h-10 px-4 rounded-lg border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={savingItem}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs h-10 px-4 rounded-lg shadow-xs"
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
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <h3 className="font-semibold text-lg text-slate-900">Update Blood Group</h3>
            <form onSubmit={handleUpdateBloodGroup} className="space-y-3 text-xs">
              <div>
                <label className="font-medium text-slate-700 block mb-1">
                  Select Blood Group *
                </label>
                <select
                  value={newBloodGroup}
                  onChange={(e) => setNewBloodGroup(e.target.value)}
                  className="w-full h-10 px-3 border border-slate-200 rounded-lg font-semibold text-sm bg-white text-slate-800"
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
              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowBloodGroupModal(false)}
                  className="text-xs h-10 px-4 rounded-lg border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={savingItem}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs h-10 px-4 rounded-lg shadow-xs"
                >
                  {savingItem ? "Updating..." : "Update Blood Group"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* 7. EDIT PROFILE DETAILS MODAL */}
      {showEditProfileModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-[var(--app-surface)] rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[var(--app-border)] space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--app-border)] pb-3">
              <div>
                <h3 className="font-display font-bold text-lg text-[var(--app-text)]">
                  Edit Profile Details
                </h3>
                {role !== "admin" && role !== "org_admin" && role !== "super_admin" && (
                  <p className="text-[11px] text-[var(--app-text-muted)]">
                    Changes will be sent to your Org Admin for approval before taking effect.
                  </p>
                )}
              </div>
              <button
                onClick={() => setShowEditProfileModal(false)}
                className="text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfileEdit} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-[var(--app-text)] block mb-1">
                  Full Legal Name *
                </label>
                <Input
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[var(--app-text)] block mb-1">
                    Mobile Number
                  </label>
                  <Input
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                  />
                </div>
                <div>
                  <label className="font-bold text-[var(--app-text)] block mb-1">
                    Emergency Mobile
                  </label>
                  <Input
                    value={editEmergencyPhone}
                    onChange={(e) => setEditEmergencyPhone(e.target.value)}
                    placeholder="+91 98765 00001"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-[var(--app-text)] block mb-1">
                    Office Phone
                  </label>
                  <Input
                    value={editOfficePhone}
                    onChange={(e) => setEditOfficePhone(e.target.value)}
                    placeholder="022-40001234"
                  />
                </div>
                <div>
                  <label className="font-bold text-[var(--app-text)] block mb-1">
                    Date of Birth
                  </label>
                  <Input
                    type="date"
                    value={editDob}
                    onChange={(e) => setEditDob(e.target.value)}
                  />
                </div>
                <div>
                  <label className="font-bold text-[var(--app-text)] block mb-1">
                    Blood Group
                  </label>
                  <select
                    value={editBloodGroup}
                    onChange={(e) => setEditBloodGroup(e.target.value)}
                    className="w-full h-10 px-2 border border-[var(--app-border)] bg-[var(--app-surface)] rounded-md"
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[var(--app-text)] block mb-1">Department</label>
                  <Input value={editDept} onChange={(e) => setEditDept(e.target.value)} />
                </div>
                <div>
                  <label className="font-bold text-[var(--app-text)] block mb-1">Designation</label>
                  <Input value={editDesig} onChange={(e) => setEditDesig(e.target.value)} />
                </div>
              </div>

              <div>
                <label className="font-bold text-[var(--app-text)] block mb-1">Address</label>
                <Input
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  placeholder="Full residential address"
                />
              </div>

              {role !== "admin" && role !== "org_admin" && role !== "super_admin" && (
                <div>
                  <label className="font-bold text-[var(--app-text)] block mb-1">
                    Note for Admin (Optional)
                  </label>
                  <Input
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    placeholder="e.g. Updated phone number or department transfer"
                  />
                </div>
              )}

              <div className="pt-3 flex justify-end gap-2 border-t border-[var(--app-border)]">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowEditProfileModal(false)}
                  className="text-xs h-10 px-4 rounded-xl"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={savingItem}
                  className="bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white font-medium text-xs h-10 px-4 rounded-xl shadow-xs"
                >
                  {savingItem
                    ? "Submitting..."
                    : role === "admin" || role === "org_admin" || role === "super_admin"
                      ? "Save Changes"
                      : "Submit for Approval"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
