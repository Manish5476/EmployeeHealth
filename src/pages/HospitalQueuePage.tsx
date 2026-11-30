import React, { useEffect, useState } from "react";
import {
  Building2,
  Clock,
  Edit3,
  Mail,
  MapPin,
  PhoneCall,
  Plus,
  Search,
  ShieldCheck,
  Stethoscope,
  Trash2,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface EmpanelledHospital {
  id: string;
  organization_id: string;
  hospital_name: string;
  specialties: string[];
  government_schemes: string[];
  phone: string;
  emergency_phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  is_24x7: boolean;
  notes: string | null;
}

const COMMON_SPECIALTIES = [
  "Trauma & Emergency",
  "Cardiology",
  "General Medicine",
  "Pediatrics",
  "Orthopedics",
  "Maternity & Gynecology",
  "Neurology",
  "Oncology",
  "Diagnostics & Lab",
];

const GOVT_SCHEMES = [
  "Ayushman Bharat (PM-JAY)",
  "CGHS",
  "ESIC",
  "ECHS",
  "State Health Scheme",
  "Cashless TPA",
];

export const HospitalQueuePage: React.FC = () => {
  const { organizationId, role } = useAuth();
  const canManage =
    role === "super_admin" || role === "admin" || role === "org_admin" || role === "hr";

  const [hospitals, setHospitals] = useState<EmpanelledHospital[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [specialtyFilter, setSpecialtyFilter] = useState("ALL");
  const [schemeFilter, setSchemeFilter] = useState("ALL");
  const [notice, setNotice] = useState<string | null>(null);

  // Add / Edit Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EmpanelledHospital | null>(null);
  const [saving, setSaving] = useState(false);

  const [hospitalName, setHospitalName] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [email, setEmail] = useState("");
  const [selectedSpecialties, setSelectedSpecialties] = useState<string[]>([
    "Trauma & Emergency",
    "General Medicine",
  ]);
  const [selectedSchemes, setSelectedSchemes] = useState<string[]>(["Ayushman Bharat (PM-JAY)"]);
  const [is24x7, setIs24x7] = useState(true);
  const [notes, setNotes] = useState("");

  const fetchHospitals = async () => {
    setLoading(true);
    try {
      let query = supabase
        .from("empanelled_hospitals")
        .select("*")
        .eq("is_active", true)
        .is("deleted_at", null)
        .order("hospital_name");

      if (organizationId) {
        query = query.eq("organization_id", organizationId);
      }

      const { data, error } = await query;
      if (error) throw error;
      setHospitals((data as EmpanelledHospital[]) || []);
    } catch (err) {
      console.warn("Could not load empanelled_hospitals:", (err as Error).message);
      setHospitals([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchHospitals();
  }, [organizationId]);

  const openAddModal = () => {
    setEditing(null);
    setHospitalName("");
    setCity("");
    setAddress("");
    setPhone("");
    setEmergencyPhone("");
    setEmail("");
    setSelectedSpecialties(["Trauma & Emergency", "General Medicine"]);
    setSelectedSchemes(["Ayushman Bharat (PM-JAY)"]);
    setIs24x7(true);
    setNotes("");
    setModalOpen(true);
  };

  const openEditModal = (h: EmpanelledHospital) => {
    setEditing(h);
    setHospitalName(h.hospital_name);
    setCity(h.city || "");
    setAddress(h.address || "");
    setPhone(h.phone || "");
    setEmergencyPhone(h.emergency_phone || "");
    setEmail(h.email || "");
    setSelectedSpecialties(h.specialties || []);
    setSelectedSchemes(h.government_schemes || []);
    setIs24x7(h.is_24x7);
    setNotes(h.notes || "");
    setModalOpen(true);
  };

  const toggleItem = (list: string[], value: string, setter: (v: string[]) => void) => {
    setter(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  };

  const handleSaveHospital = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hospitalName.trim() || !phone.trim()) return;
    setSaving(true);
    setNotice(null);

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

      const payload = {
        organization_id: targetOrgId,
        hospital_name: hospitalName.trim(),
        city: city.trim() || null,
        address: address.trim() || null,
        phone: phone.trim(),
        emergency_phone: emergencyPhone.trim() || null,
        email: email.trim() || null,
        specialties: selectedSpecialties,
        government_schemes: selectedSchemes,
        is_24x7: is24x7,
        notes: notes.trim() || null,
        updated_at: new Date().toISOString(),
      };

      if (editing) {
        const { error } = await supabase
          .from("empanelled_hospitals")
          .update(payload)
          .eq("id", editing.id);
        if (error) throw error;
        setNotice(`✅ Updated ${hospitalName.trim()}.`);
      } else {
        const { error } = await supabase.from("empanelled_hospitals").insert(payload);
        if (error) throw error;
        setNotice(`✅ Added ${hospitalName.trim()} to the hospital directory.`);
      }

      setModalOpen(false);
      await fetchHospitals();
    } catch (err) {
      setNotice(`❌ Save failed: ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteHospital = async (h: EmpanelledHospital) => {
    if (!confirm(`Remove ${h.hospital_name} from the directory?`)) return;
    try {
      const { error } = await supabase
        .from("empanelled_hospitals")
        .update({ deleted_at: new Date().toISOString(), is_active: false })
        .eq("id", h.id);
      if (error) throw error;
      setNotice(`Removed ${h.hospital_name}.`);
      await fetchHospitals();
    } catch (err) {
      setNotice(`❌ Delete failed: ${(err as Error).message}`);
    }
  };

  const allSpecialties = Array.from(
    new Set([...COMMON_SPECIALTIES, ...hospitals.flatMap((h) => h.specialties || [])]),
  );
  const allSchemes = Array.from(
    new Set([...GOVT_SCHEMES, ...hospitals.flatMap((h) => h.government_schemes || [])]),
  );

  const q = search.trim().toLowerCase();
  const filtered = hospitals.filter((h) => {
    const matchesSearch =
      !q ||
      h.hospital_name.toLowerCase().includes(q) ||
      (h.city || "").toLowerCase().includes(q) ||
      (h.address || "").toLowerCase().includes(q);
    const matchesSpec =
      specialtyFilter === "ALL" || (h.specialties || []).includes(specialtyFilter);
    const matchesScheme =
      schemeFilter === "ALL" || (h.government_schemes || []).includes(schemeFilter);
    return matchesSearch && matchesSpec && matchesScheme;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--app-border)]">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--app-text)] tracking-tight flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-[var(--app-accent-soft)] flex items-center justify-center text-[var(--app-accent-text)]">
              <Stethoscope className="h-4 w-4" />
            </div>
            Empanelled Hospitals &amp; Govt Schemes
          </h1>
          <p className="text-[var(--app-text-muted)] text-sm mt-1">
            Find approved hospitals by medical specialty, 24×7 emergency desk, and accepted
            government health schemes.
          </p>
        </div>

        {canManage && (
          <Button
            onClick={openAddModal}
            className="bg-[var(--app-accent)] hover:opacity-90 text-white text-xs min-h-[38px] px-4 rounded-xl flex items-center gap-1.5 shrink-0"
          >
            <Plus className="h-4 w-4" /> Add Hospital
          </Button>
        )}
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-[var(--app-accent-soft)] border border-[var(--app-accent)]/25 text-xs font-medium text-[var(--app-accent-text)]">
          {notice}
        </div>
      )}

      {/* Search & Specialty / Govt Scheme Filters */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-5 relative">
          <Search className="h-4 w-4 absolute left-3 top-3 text-[var(--app-text-muted)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search hospital name, city, or area..."
            className="pl-9 h-10 bg-[var(--app-surface)] border-[var(--app-border)] rounded-xl text-sm"
          />
        </div>
        <div className="md:col-span-4">
          <select
            value={specialtyFilter}
            onChange={(e) => setSpecialtyFilter(e.target.value)}
            className="w-full h-10 px-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] text-sm text-[var(--app-text)]"
          >
            <option value="ALL">All Specialties</option>
            {allSpecialties.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3">
          <select
            value={schemeFilter}
            onChange={(e) => setSchemeFilter(e.target.value)}
            className="w-full h-10 px-3 rounded-xl bg-[var(--app-surface)] border border-[var(--app-border)] text-sm text-[var(--app-text)]"
          >
            <option value="ALL">All Govt / Cashless Schemes</option>
            {allSchemes.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Hospital Cards Grid */}
      {loading ? (
        <div className="p-12 text-center text-sm text-[var(--app-text-muted)]">
          Loading hospital directory...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-[var(--app-surface)] border border-dashed border-[var(--app-border)] rounded-2xl p-10 text-center space-y-2">
          <Building2 className="h-10 w-10 text-[var(--app-text-muted)] mx-auto opacity-60" />
          <div className="text-sm font-semibold text-[var(--app-text)]">
            No matching hospitals found
          </div>
          <p className="text-xs text-[var(--app-text-muted)] max-w-md mx-auto">
            {canManage
              ? "Click 'Add Hospital' above to add empanelled hospitals, specialties, and accepted government schemes."
              : "Try clearing your specialty or government scheme filters."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((h) => (
            <div
              key={h.id}
              className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-2xl p-5 shadow-2xs flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-bold text-[var(--app-text)]">
                        {h.hospital_name}
                      </h3>
                      {h.is_24x7 && (
                        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px]">
                          <Clock className="h-3 w-3 mr-1" /> 24×7 Emergency
                        </Badge>
                      )}
                    </div>
                    {(h.city || h.address) && (
                      <p className="text-xs text-[var(--app-text-muted)] mt-1 flex items-start gap-1.5">
                        <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        <span>{[h.address, h.city].filter(Boolean).join(", ")}</span>
                      </p>
                    )}
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(h)}
                        className="p-1.5 rounded-lg border border-[var(--app-border)] text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer"
                        title="Edit hospital"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteHospital(h)}
                        className="p-1.5 rounded-lg border border-[var(--app-border)] text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        title="Remove hospital"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Specialties */}
                {h.specialties?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {h.specialties.map((spec) => (
                      <Badge key={spec} variant="outline" className="text-[11px]">
                        {spec}
                      </Badge>
                    ))}
                  </div>
                )}

                {/* Government Schemes */}
                {h.government_schemes?.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] flex items-center gap-1 mr-1">
                      <ShieldCheck className="h-3.5 w-3.5 text-teal-600" /> Govt / Cashless:
                    </span>
                    {h.government_schemes.map((sch) => (
                      <Badge
                        key={sch}
                        className="bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30 text-[10.5px]"
                      >
                        {sch}
                      </Badge>
                    ))}
                  </div>
                )}

                {h.notes && (
                  <p className="text-xs text-[var(--app-text-muted)] italic">{h.notes}</p>
                )}
              </div>

              {/* Contact Actions */}
              <div className="pt-3 border-t border-[var(--app-border)] flex flex-wrap items-center gap-2">
                {h.emergency_phone && (
                  <a
                    href={`tel:${h.emergency_phone.replace(/[^0-9+]/g, "")}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
                  >
                    <PhoneCall className="h-3.5 w-3.5" />
                    Emergency: {h.emergency_phone}
                  </a>
                )}
                <a
                  href={`tel:${h.phone.replace(/[^0-9+]/g, "")}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--app-surface-2)] hover:bg-[var(--app-accent-soft)] border border-[var(--app-border)] text-xs font-semibold text-[var(--app-text)]"
                >
                  <PhoneCall className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                  Desk: {h.phone}
                </a>
                {h.email && (
                  <a
                    href={`mailto:${h.email}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--app-border)] text-xs text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    {h.email}
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Hospital Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[var(--app-surface)] rounded-2xl max-w-xl w-full p-5 sm:p-6 shadow-2xl border border-[var(--app-border)] space-y-4 max-h-[90vh] overflow-y-auto themed-scrollbar">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[var(--app-text)]">
                {editing ? "Edit Empanelled Hospital" : "Add Empanelled Hospital"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveHospital} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="font-semibold text-[var(--app-text)] block mb-1">
                    Hospital / Clinic Name *
                  </label>
                  <Input
                    required
                    value={hospitalName}
                    onChange={(e) => setHospitalName(e.target.value)}
                    placeholder="e.g. City Care Multi-Specialty Hospital"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[var(--app-text)] block mb-1">
                    Reception / Desk Phone *
                  </label>
                  <Input
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 11-2345-6789"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[var(--app-text)] block mb-1">
                    24×7 Emergency Phone
                  </label>
                  <Input
                    value={emergencyPhone}
                    onChange={(e) => setEmergencyPhone(e.target.value)}
                    placeholder="108 / +91 9876543210"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[var(--app-text)] block mb-1">City</label>
                  <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Delhi" />
                </div>
                <div>
                  <label className="font-semibold text-[var(--app-text)] block mb-1">Email</label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="helpdesk@hospital.org"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-semibold text-[var(--app-text)] block mb-1">Address</label>
                  <Input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Sector 14, Main Ring Road"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-[var(--app-text)] block mb-1.5">
                  Medical Specialties
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {COMMON_SPECIALTIES.map((s) => {
                    const active = selectedSpecialties.includes(s);
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => toggleItem(selectedSpecialties, s, setSelectedSpecialties)}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                          active
                            ? "bg-[var(--app-accent-soft)] border-[var(--app-accent)] text-[var(--app-accent-text)]"
                            : "bg-[var(--app-bg)] border-[var(--app-border)] text-[var(--app-text-muted)]"
                        }`}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="font-semibold text-[var(--app-text)] block mb-1.5">
                  Accepted Government / Cashless Schemes
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {GOVT_SCHEMES.map((s) => {
                    const active = selectedSchemes.includes(s);
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => toggleItem(selectedSchemes, s, setSelectedSchemes)}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                          active
                            ? "bg-teal-500/15 border-teal-500 text-teal-700 dark:text-teal-300"
                            : "bg-[var(--app-bg)] border-[var(--app-border)] text-[var(--app-text-muted)]"
                        }`}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--app-bg)] border border-[var(--app-border)]">
                <span className="font-semibold text-[var(--app-text)]">
                  24×7 Emergency Desk Available
                </span>
                <input
                  type="checkbox"
                  checked={is24x7}
                  onChange={(e) => setIs24x7(e.target.checked)}
                  className="h-4 w-4 accent-teal-600 cursor-pointer"
                />
              </div>

              <div>
                <label className="font-semibold text-[var(--app-text)] block mb-1">
                  Notes (TPA desk, gate info, etc.)
                </label>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Ayushman desk open 24x7 at Ground Floor Wing B"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={saving}
                  className="bg-[var(--app-accent)] hover:opacity-90 text-white"
                >
                  {saving ? "Saving..." : editing ? "Save Changes" : "Add Hospital"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
