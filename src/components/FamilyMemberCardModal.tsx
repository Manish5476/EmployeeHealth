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
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-[var(--app-surface)] border border-[var(--app-border)] shadow-2xl overflow-hidden text-[var(--app-text)]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--app-border)]">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-[var(--app-accent-soft)] flex items-center justify-center text-[var(--app-accent-text)]">
              <HeartPulse className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[var(--app-text)]">
                {editingMember ? "Edit Family Dependent Card" : "Add Family Dependent Card"}
              </h3>
              <p className="text-[11px] text-[var(--app-text-muted)]">
                Generates linked CR80 dependent badge ({editingMember?.dependentCode || `${parent.employeeId}-F${nextIndex}`})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Linked Primary Reference Box */}
          <div className="rounded-xl bg-[var(--app-accent-soft)] border border-[var(--app-accent)]/25 px-3.5 py-2.5 flex items-center gap-3">
            <Link2 className="h-4 w-4 text-[var(--app-accent)] shrink-0" />
            <div className="min-w-0 text-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--app-accent-text)] block">
                Linked Primary Reference (Inherited)
              </span>
              <span className="font-semibold text-[var(--app-text)] truncate block">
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
              dragOver
                ? "border-[var(--app-accent)] bg-[var(--app-accent-soft)]"
                : "border-[var(--app-border)] bg-[var(--app-surface-2)]/60"
            }`}
          >
            <div className="h-16 w-16 rounded-2xl bg-[var(--app-surface)] border-2 border-[var(--app-accent)]/40 overflow-hidden flex items-center justify-center shrink-0">
              {photoDataUrl ? (
                <img src={photoDataUrl} alt="Dependent preview" className="h-full w-full object-cover" />
              ) : (
                <User className="h-7 w-7 text-[var(--app-text-muted)]" />
              )}
            </div>
            <div className="flex-1 min-w-0 space-y-1.5">
              <p className="text-xs font-semibold text-[var(--app-text)]">Family Member Photo</p>
              <p className="text-[11px] text-[var(--app-text-muted)]">
                Drag &amp; drop portrait image or choose a file.
              </p>
              <div className="flex items-center gap-2">
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--app-surface)] hover:bg-[var(--app-border)]/40 border border-[var(--app-border)] text-[11px] font-medium text-[var(--app-text)]">
                  <Upload className="h-3 w-3 text-[var(--app-accent)]" />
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
                    className="text-[11px] text-rose-600 hover:text-rose-500 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="text-[11px] font-semibold text-[var(--app-text-muted)] block mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Priya Kumar"
                className="w-full h-9 px-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs text-[var(--app-text)] focus:outline-none focus:border-[var(--app-accent)]"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-[var(--app-text-muted)] block mb-1">
                Relationship *
              </label>
              <select
                value={relation}
                onChange={(e) => setRelation(e.target.value as FamilyRelation)}
                className="w-full h-9 px-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs text-[var(--app-text)] focus:outline-none focus:border-[var(--app-accent)]"
              >
                {RELATIONS.map((rel) => (
                  <option key={rel} value={rel}>
                    {rel}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-[var(--app-text-muted)] block mb-1">
                Blood Group *
              </label>
              <select
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className="w-full h-9 px-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs text-[var(--app-text)] focus:outline-none focus:border-[var(--app-accent)]"
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-[var(--app-text-muted)] block mb-1">
                Date of Birth
              </label>
              <input
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full h-9 px-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs text-[var(--app-text)] focus:outline-none focus:border-[var(--app-accent)]"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-[var(--app-text-muted)] block mb-1">
                Emergency Number
              </label>
              <input
                type="text"
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                placeholder="+91 9876543211"
                className="w-full h-9 px-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs text-[var(--app-text)] focus:outline-none focus:border-[var(--app-accent)]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="text-[11px] font-semibold text-[var(--app-text-muted)] block mb-1">
                Medical Notes / Allergies
              </label>
              <input
                type="text"
                value={medicalNotes}
                onChange={(e) => setMedicalNotes(e.target.value)}
                placeholder="e.g., Penicillin allergy · Mild asthma"
                className="w-full h-9 px-3 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] text-xs text-[var(--app-text)] focus:outline-none focus:border-[var(--app-accent)]"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--app-border)]">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="border-[var(--app-border)] text-[var(--app-text)] text-xs h-9 rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white font-semibold text-xs h-9 px-4 rounded-xl cursor-pointer"
            >
              {editingMember ? "Save Dependent Card" : "Create Dependent Card"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
