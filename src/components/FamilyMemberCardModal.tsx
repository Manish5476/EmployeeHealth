import React, { useState, useEffect } from "react";
import { Upload, User, X, HeartPulse, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FamilyMemberCardItem, FamilyRelation } from "@/lib/id-card-family";

interface ParentReference {
  id: string;
  employeeId: string;
  fullName: string;
  department: string;
  emergencyPhone: string;
}

interface FamilyMemberCardModalProps {
  open: boolean;
  parent: ParentReference;
  editingMember: FamilyMemberCardItem | null;
  nextIndex: number;
  onClose: () => void;
  onSave: (member: FamilyMemberCardItem) => void;
}

const RELATIONS: FamilyRelation[] = ["Spouse", "Child", "Father", "Mother", "Dependent"];
const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"];

export const FamilyMemberCardModal: React.FC<FamilyMemberCardModalProps> = ({
  open,
  parent,
  editingMember,
  nextIndex,
  onClose,
  onSave,
}) => {
  const [fullName, setFullName] = useState("");
  const [relation, setRelation] = useState<FamilyRelation>("Spouse");
  const [bloodGroup, setBloodGroup] = useState("O+");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [medicalNotes, setMedicalNotes] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingMember) {
      setFullName(editingMember.fullName);
      setRelation(editingMember.relation);
      setBloodGroup(editingMember.bloodGroup);
      setDateOfBirth(editingMember.dateOfBirth);
      setMedicalNotes(editingMember.medicalNotes);
      setEmergencyContact(editingMember.emergencyContact);
      setPhotoDataUrl(editingMember.photoDataUrl);
    } else {
      setFullName("");
      setRelation("Spouse");
      setBloodGroup("O+");
      setDateOfBirth("");
      setMedicalNotes("");
      setEmergencyContact(parent.emergencyPhone || "+91 1800-123-456");
      setPhotoDataUrl(null);
    }
  }, [open, editingMember, parent.emergencyPhone]);

  if (!open) return null;

  const handlePhotoFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPhotoDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;

    const dependentCode = editingMember
      ? editingMember.dependentCode
      : `${parent.employeeId}-F${nextIndex}`;

    onSave({
      id: editingMember ? editingMember.id : `fam-${Date.now()}`,
      parentId: parent.id,
      parentEmployeeId: parent.employeeId,
      parentName: parent.fullName,
      parentDepartment: parent.department,
      dependentCode,
      cardNumber: `CR80-${dependentCode}`,
      validUntil: editingMember?.validUntil || "2028-12-31",
      fullName: fullName.trim(),
      relation,
      bloodGroup,
      dateOfBirth: dateOfBirth || "1995-01-01",
      medicalNotes: medicalNotes.trim() || "No acute alerts logged",
      emergencyContact: emergencyContact.trim() || parent.emergencyPhone || "1800-123-456",
      photoDataUrl,
      activeToken: editingMember?.activeToken,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-[#111827] border border-white/10 shadow-2xl overflow-hidden text-slate-100">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-400">
              <HeartPulse className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                {editingMember ? "Edit Family Dependent Card" : "Add Family Dependent Card"}
              </h3>
              <p className="text-[11px] text-slate-400">
                Generates linked CR80 dependent badge ({editingMember?.dependentCode || `${parent.employeeId}-F${nextIndex}`})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Linked Primary Reference Box */}
          <div className="rounded-xl bg-teal-500/10 border border-teal-500/25 px-3.5 py-2.5 flex items-center gap-3">
            <Link2 className="h-4 w-4 text-teal-400 shrink-0" />
            <div className="min-w-0 text-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-teal-300 block">
                Linked Primary Reference (Inherited)
              </span>
              <span className="font-semibold text-white truncate block">
                Primary Holder: {parent.fullName} ({parent.employeeId} · {parent.department})
              </span>
            </div>
          </div>

          {/* Photo Upload */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handlePhotoFile(e.dataTransfer.files?.[0]);
            }}
            className={`rounded-xl border border-dashed p-3.5 flex items-center gap-4 transition-colors ${
              dragOver ? "border-teal-400 bg-teal-500/10" : "border-white/15 bg-white/[0.02]"
            }`}
          >
            <div className="h-16 w-16 rounded-2xl bg-slate-800 border-2 border-teal-500/40 overflow-hidden flex items-center justify-center shrink-0">
              {photoDataUrl ? (
                <img src={photoDataUrl} alt="Dependent preview" className="h-full w-full object-cover" />
              ) : (
                <User className="h-7 w-7 text-slate-400" />
              )}
            </div>
            <div className="flex-1 min-w-0 space-y-1.5">
              <p className="text-xs font-semibold text-white">Family Member Photo</p>
              <p className="text-[11px] text-slate-400">
                Drag &amp; drop portrait image or choose a file.
              </p>
              <div className="flex items-center gap-2">
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-medium text-white">
                  <Upload className="h-3 w-3 text-teal-400" />
                  <span>{photoDataUrl ? "Replace Photo" : "Upload Photo"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handlePhotoFile(e.target.files?.[0])}
                    className="hidden"
                  />
                </label>
                {photoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoDataUrl(null)}
                    className="text-[11px] text-rose-400 hover:text-rose-300 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Priya Kumar"
                className="w-full h-9 px-3 rounded-xl bg-[#0B1120] border border-white/10 text-xs text-white focus:outline-none focus:border-teal-400"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                Relationship *
              </label>
              <select
                value={relation}
                onChange={(e) => setRelation(e.target.value as FamilyRelation)}
                className="w-full h-9 px-3 rounded-xl bg-[#0B1120] border border-white/10 text-xs text-white focus:outline-none focus:border-teal-400"
              >
                {RELATIONS.map((rel) => (
                  <option key={rel} value={rel}>
                    {rel}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                Blood Group *
              </label>
              <select
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className="w-full h-9 px-3 rounded-xl bg-[#0B1120] border border-white/10 text-xs text-white focus:outline-none focus:border-teal-400"
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                Date of Birth
              </label>
              <input
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full h-9 px-3 rounded-xl bg-[#0B1120] border border-white/10 text-xs text-white focus:outline-none focus:border-teal-400"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                Emergency Contact
              </label>
              <input
                type="text"
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                placeholder="+91 9876543211"
                className="w-full h-9 px-3 rounded-xl bg-[#0B1120] border border-white/10 text-xs text-white focus:outline-none focus:border-teal-400"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                Medical Notes / Allergies
              </label>
              <input
                type="text"
                value={medicalNotes}
                onChange={(e) => setMedicalNotes(e.target.value)}
                placeholder="e.g., Penicillin allergy · Mild asthma"
                className="w-full h-9 px-3 rounded-xl bg-[#0B1120] border border-white/10 text-xs text-white focus:outline-none focus:border-teal-400"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.08]">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="border-white/10 bg-transparent text-slate-300 hover:bg-white/5 text-xs h-9 rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="bg-[#14B8A6] hover:bg-[#0D9488] text-slate-950 font-bold text-xs h-9 px-4 rounded-xl cursor-pointer"
            >
              {editingMember ? "Save Dependent Card" : "Create Dependent Card"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
