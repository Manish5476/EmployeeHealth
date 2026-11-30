import React, { useEffect, useState } from "react";
import { useParams } from "@tanstack/react-router";
import {
  AlertCircle,
  AlertTriangle,
  HeartPulse,
  PhoneCall,
  Pill,
  ShieldAlert,
  ShieldCheck,
  User,
  Activity,
  Calendar,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { loadStoredFamilyMembers, type FamilyMemberCardItem } from "@/lib/id-card-family";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface EmergencyPayload {
  status: "active" | "unavailable" | "rate_limited";
  message?: string;
  employee?: {
    full_name: string;
    employee_id?: string;
    department?: string;
    designation?: string;
    photo_url?: string;
  };
  medical?: {
    blood_group?: string;
    allergies?: Array<{ allergen: string; severity?: string }>;
    conditions?: Array<{ condition_name: string; diagnosis_date?: string; notes?: string }>;
    current_medications?: Array<{ name: string; dose?: string; frequency?: string }>;
    emergency_contacts?: Array<{
      name: string;
      relation?: string;
      phone: string;
      priority_order?: number;
    }>;
  };
  family_members?: Array<{
    id: string;
    full_name: string;
    relation?: string;
    blood_group?: string;
    date_of_birth?: string;
    phone?: string;
    dependent_code?: string;
    medical_notes?: string;
    card_number?: string;
    valid_until?: string;
    photo_url?: string | null;
  }>;
  visibility?: {
    blood_group?: boolean;
    allergies?: boolean;
    conditions?: boolean;
    medications?: boolean;
    emergency_contacts?: boolean;
    department_designation?: boolean;
    family_members?: boolean;
  };
}

// No hardcoded sample data — all profiles resolve live from Supabase via resolve_emergency_token RPC

export const EmergencyViewPage: React.FC = () => {
  const { token, suffix } = useParams({ strict: false }) as { token?: string; suffix?: string };
  const [data, setData] = useState<EmergencyPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setError("No emergency token provided in URL fragment.");
      setLoading(false);
      return;
    }

    const resolveToken = async () => {
      try {
        setLoading(true);

        const cleanToken = token.replace(/^EMERGENCY-TOKEN-/, "").trim();

        // 1. Resolve via Supabase RPC — handles cryptographic 128-bit tokens AND employee_id codes
        //    The RPC is SECURITY DEFINER so it bypasses RLS and checks DPDP consent internally.
        const { data: res, error: rpcErr } = await supabase.rpc("resolve_emergency_token", {
          _token: token,
        });

        if (!rpcErr && res && (res as EmergencyPayload).status === "active") {
          setData(res as EmergencyPayload);
          setLoading(false);
          return;
        }

        // 2. If original token had EMERGENCY-TOKEN- prefix, retry with stripped version
        if (cleanToken !== token) {
          const { data: cleanRes } = await supabase.rpc("resolve_emergency_token", {
            _token: cleanToken,
          });
          if (cleanRes && (cleanRes as EmergencyPayload).status === "active") {
            setData(cleanRes as EmergencyPayload);
            setLoading(false);
            return;
          }
        }

        // 3. If rate-limited, surface that explicitly
        if ((res as EmergencyPayload)?.status === "rate_limited") {
          setData(res as EmergencyPayload);
          setLoading(false);
          return;
        }

        // 4. Nothing resolved — unavailable
        setData({
          status: "unavailable",
          message: "Emergency profile is unavailable or inactive.",
        });
      } catch (err) {
        console.error("Fetch exception:", err);
        setData({
          status: "unavailable",
          message: "Emergency profile is unavailable or inactive.",
        });
      } finally {
        setLoading(false);
      }
    };

    resolveToken();
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
        <HeartPulse className="h-16 w-16 text-rose-500 animate-pulse mb-4" />
        <h1 className="text-xl font-bold tracking-tight">Resolving Medical Emergency Profile...</h1>
        <p className="text-sm text-slate-400 mt-2">
          Checking cryptographic token authenticity and rate limits
        </p>
      </div>
    );
  }

  // Generic Unavailable Screen (Anti-Leak / DPDP Compliant)
  if (!data || data.status === "unavailable" || error) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl">
          <ShieldAlert className="h-16 w-16 text-amber-400 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-slate-100">Profile Unavailable</h1>
          <p className="text-slate-400 text-sm mt-3 leading-relaxed">
            This emergency profile is unavailable, expired, revoked, or requires active consent.
          </p>
          <div className="mt-6 p-4 rounded-xl bg-slate-800/80 border border-slate-700 text-xs text-slate-300 text-left">
            <span className="font-semibold block text-slate-200 mb-1">Emergency Protocols:</span>
            • If immediate medical intervention is required, contact local emergency services (112 /
            911).
            <br />• Organizational helpline:{" "}
            <a href="tel:1800123456" className="text-teal-400 underline font-mono">
              1800-123-456
            </a>
          </div>
          <div className="mt-6 text-xs text-slate-500">
            Family DPDP-Compliant Cryptographic Scanner
          </div>
        </div>
      </div>
    );
  }

  // Rate-Limited Screen
  if (data.status === "rate_limited") {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full bg-slate-900 border border-rose-900/50 rounded-2xl p-8 shadow-2xl">
          <AlertCircle className="h-16 w-16 text-rose-500 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-slate-100">Scan Limit Reached</h1>
          <p className="text-slate-400 text-sm mt-3 leading-relaxed">
            Too many scan requests detected. To protect patient privacy, access is temporarily
            throttled. Please wait 5 minutes before re-scanning.
          </p>
          <div className="mt-6">
            <Button
              onClick={() => window.location.reload()}
              className="w-full bg-rose-600 hover:bg-rose-700 text-white min-h-[48px]"
            >
              Retry Scan
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const { employee, medical, family_members: dbFamilyMembers } = data;
  const suffixUpper = suffix?.toUpperCase() || "";
  const dbMatchedFamily = suffix
    ? (() => {
        const list = dbFamilyMembers || [];
        const exact = list.find(
          (m) =>
            m.dependent_code &&
            (m.dependent_code.toUpperCase().endsWith(`-${suffixUpper}`) ||
              m.dependent_code.toUpperCase() === suffixUpper),
        );
        if (exact) return exact;
        const idxMatch = /^F(\d+)$/i.exec(suffix);
        if (idxMatch) {
          const idx = Number(idxMatch[1]) - 1;
          if (idx >= 0 && idx < list.length) return list[idx];
        }
        return null;
      })()
    : null;

  const localFamilyMember: FamilyMemberCardItem | null =
    suffix && !dbMatchedFamily
      ? loadStoredFamilyMembers().find((m) => {
          const matchesSuffix =
            m.dependentCode.toUpperCase().endsWith(`-${suffixUpper}`) ||
            m.dependentCode.toUpperCase() === suffixUpper;
          const matchesParent =
            m.parentEmployeeId === token ||
            m.parentId === token ||
            (employee?.employee_id && m.parentEmployeeId === employee.employee_id) ||
            m.activeToken === token;
          return matchesSuffix && matchesParent;
        }) || null
      : null;

  const resolvedDependent = dbMatchedFamily
    ? {
        fullName: dbMatchedFamily.full_name,
        relation: dbMatchedFamily.relation
          ? dbMatchedFamily.relation.charAt(0).toUpperCase() + dbMatchedFamily.relation.slice(1)
          : "Dependent",
        bloodGroup: dbMatchedFamily.blood_group || medical?.blood_group || "Unknown",
        dependentCode:
          dbMatchedFamily.dependent_code ||
          `${employee?.employee_id || token}-${suffix}`,
        medicalNotes: dbMatchedFamily.medical_notes || null,
        phone: dbMatchedFamily.phone || null,
        photoUrl: dbMatchedFamily.photo_url || null,
      }
    : localFamilyMember
      ? {
          fullName: localFamilyMember.fullName,
          relation: localFamilyMember.relation,
          bloodGroup: localFamilyMember.bloodGroup,
          dependentCode: localFamilyMember.dependentCode,
          medicalNotes: localFamilyMember.medicalNotes,
          phone: localFamilyMember.emergencyContact,
          photoUrl: localFamilyMember.photoDataUrl || null,
        }
      : null;

  const activePhotoUrl = resolvedDependent ? resolvedDependent.photoUrl : employee?.photo_url || null;

  const bloodGroup = resolvedDependent?.bloodGroup || medical?.blood_group || "Unknown";
  const allergies = medical?.allergies || [];
  const conditions = medical?.conditions || [];
  const medications = medical?.current_medications || [];
  const baseContacts = medical?.emergency_contacts || [];
  const contacts =
    resolvedDependent?.phone &&
    !baseContacts.some((c) => c.phone === resolvedDependent.phone)
      ? [
          {
            name: `${resolvedDependent.fullName} Emergency Contact`,
            relation: resolvedDependent.relation,
            phone: resolvedDependent.phone,
            priority_order: 0,
          },
          ...baseContacts,
        ]
      : baseContacts;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center pb-12">
      {/* Top Clinical High-Visibility Alert Header */}
      <div className="w-full bg-rose-950 border-b-2 border-rose-600 px-4 py-3 sticky top-0 z-50 shadow-lg">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <HeartPulse className="h-6 w-6 text-rose-400 animate-pulse" />
            <span className="font-black text-rose-100 uppercase tracking-wider text-sm sm:text-base">
              Emergency Medical ID
            </span>
          </div>
          <span className="text-xs bg-rose-900/90 text-rose-200 border border-rose-700 px-2 py-0.5 rounded font-mono">
            CONFIDENTIAL
          </span>
        </div>
      </div>

      <div className="max-w-xl w-full px-4 pt-6 space-y-6">
        {/* Prominent Blood Group & Primary Patient Identity */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl flex flex-col sm:flex-row items-center gap-6 text-center sm:text-left">
          {activePhotoUrl && (
            <div className="flex-shrink-0 w-24 h-28 sm:w-28 sm:h-32 rounded-2xl overflow-hidden border-2 border-teal-500/50 shadow-xl bg-slate-800">
              <img
                src={activePhotoUrl}
                alt={resolvedDependent?.fullName || employee?.full_name || "Patient"}
                className="w-full h-full object-cover"
              />
            </div>
          )}
          {/* Giant Blood Group Badge */}
          {data.visibility?.blood_group !== false && (
            <div className="flex-shrink-0 flex flex-col items-center justify-center bg-rose-600 text-white rounded-2xl w-28 h-28 sm:w-32 sm:h-32 shadow-xl border-4 border-rose-500">
              <span className="text-xs uppercase font-extrabold tracking-widest opacity-90">
                Blood Type
              </span>
              <span className="text-4xl sm:text-5xl font-black tracking-tight">{bloodGroup}</span>
            </div>
          )}

          <div className="flex-1 space-y-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              {resolvedDependent?.fullName || employee?.full_name || "Patient Record"}
            </h1>
            <p className="text-teal-400 font-medium text-sm">
              {resolvedDependent
                ? `${resolvedDependent.relation} • Linked Primary: ${employee?.full_name || "Employee"}`
                : `${employee?.designation || ""} ${employee?.department ? `• ${employee.department}` : ""}`.trim()}
            </p>
            {(resolvedDependent?.dependentCode || employee?.employee_id) && (
              <p className="text-slate-400 text-xs font-mono">
                ID: {resolvedDependent?.dependentCode || (suffix ? `${employee?.employee_id || token}-${suffix}` : employee?.employee_id)}
              </p>
            )}
            {resolvedDependent?.medicalNotes && (
              <p className="text-amber-300 text-xs pt-1">{resolvedDependent.medicalNotes}</p>
            )}
            <div className="pt-2 flex flex-wrap gap-2 justify-center sm:justify-start">
              <span className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5" /> Consented Record
              </span>
              {suffix && (
                <span className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-teal-950 text-teal-300 border border-teal-800">
                  Family Dependent Card ({suffix})
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Critical Allergies Section */}
        {data.visibility?.allergies !== false && (
        <div className="bg-slate-900 border border-rose-900/60 rounded-2xl p-5 shadow-lg space-y-3">
          <div className="flex items-center gap-2 text-rose-400 font-bold text-lg border-b border-rose-950 pb-2">
            <AlertTriangle className="h-5 w-5 text-rose-500" />
            <h2>Allergies & Contraindications</h2>
          </div>
          {resolvedDependent ? (
            resolvedDependent.medicalNotes ? (
              <div className="bg-rose-950/70 border border-rose-700/80 rounded-xl p-3">
                <span className="text-base font-bold text-rose-100">
                  {resolvedDependent.medicalNotes}
                </span>
              </div>
            ) : (
              <p className="text-slate-400 text-sm italic">
                No acute alerts or allergies recorded for this dependent.
              </p>
            )
          ) : allergies.length === 0 ? (
            <p className="text-slate-400 text-sm italic">
              No known drug, food, or latex allergies recorded.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5">
              {allergies.map((alg, idx) => (
                <div
                  key={idx}
                  className="bg-rose-950/70 border border-rose-700/80 rounded-xl p-3 flex items-center justify-between"
                >
                  <span className="text-base font-bold text-rose-100">{alg.allergen}</span>
                  {alg.severity && (
                    <Badge className="bg-rose-700 text-white uppercase text-xs font-extrabold tracking-wider">
                      {alg.severity}
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        )}

        {/* Critical Medical Conditions (Primary Employee) */}
        {!resolvedDependent && data.visibility?.conditions !== false && (
        <div className="bg-slate-900 border border-amber-900/60 rounded-2xl p-5 shadow-lg space-y-3">
          <div className="flex items-center gap-2 text-amber-400 font-bold text-lg border-b border-amber-950 pb-2">
            <Activity className="h-5 w-5 text-amber-500" />
            <h2>Diagnosed Conditions</h2>
          </div>
          {conditions.length === 0 ? (
            <p className="text-slate-400 text-sm italic">
              No critical chronic conditions recorded.
            </p>
          ) : (
            <div className="space-y-2.5">
              {conditions.map((cond, idx) => (
                <div
                  key={idx}
                  className="bg-amber-950/50 border border-amber-800/60 rounded-xl p-3 text-sm space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-100 text-base">
                      {cond.condition_name}
                    </span>
                    {cond.diagnosis_date && (
                      <span className="text-xs text-amber-300/80 font-mono flex items-center gap-1">
                        <Calendar className="h-3 w-3" /> {cond.diagnosis_date}
                      </span>
                    )}
                  </div>
                  {cond.notes && <p className="text-xs text-amber-200/90">{cond.notes}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
        )}

        {/* Current Regular Medications (Primary Employee) */}
        {!resolvedDependent && data.visibility?.medications !== false && medications.length > 0 && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-3">
            <div className="flex items-center gap-2 text-teal-400 font-bold text-lg border-b border-slate-800 pb-2">
              <Pill className="h-5 w-5 text-teal-400" />
              <h2>Current Medications</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {medications.map((med, idx) => (
                <div
                  key={idx}
                  className="bg-slate-800/80 border border-slate-700 rounded-xl p-3 text-sm"
                >
                  <div className="font-bold text-slate-100">{med.name}</div>
                  <div className="text-xs text-teal-300 mt-0.5">
                    {med.dose ? `Dose: ${med.dose}` : ""}{" "}
                    {med.frequency ? `• ${med.frequency}` : ""}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* One-Tap Emergency Contacts */}
        {data.visibility?.emergency_contacts !== false && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-3">
          <div className="flex items-center gap-2 text-teal-400 font-bold text-lg border-b border-slate-800 pb-2">
            <PhoneCall className="h-5 w-5 text-teal-400" />
            <h2>Emergency Contacts</h2>
          </div>
          {contacts.length === 0 ? (
            <p className="text-slate-400 text-sm italic">No emergency contact numbers on file.</p>
          ) : (
            <div className="space-y-3">
              {contacts.map((contact, idx) => (
                <div
                  key={idx}
                  className="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold text-white text-base flex items-center gap-2">
                      {contact.name}
                      {contact.relation && (
                        <span className="text-xs font-normal text-slate-400 px-2 py-0.5 bg-slate-700 rounded-full">
                          {contact.relation}
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-mono text-teal-300 mt-0.5">{contact.phone}</div>
                  </div>
                  <a
                    href={`tel:${contact.phone.replace(/[^0-9+]/g, "")}`}
                    className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-2.5 rounded-xl shadow-md min-h-[48px] min-w-[130px] focus:ring-4 focus:ring-emerald-400 focus:outline-none transition-all active:scale-95"
                    aria-label={`Call emergency contact ${contact.name}`}
                  >
                    <PhoneCall className="h-4 w-4" />
                    <span>Call Now</span>
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
        )}

        {/* Public Empanelled Hospitals Directory Link */}
        <div className="pt-1">
          <a
            href="#/hospital"
            className="w-full py-3 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-teal-300 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            View Empanelled Hospitals &amp; Govt Schemes →
          </a>
        </div>

        {/* Scan Verification Notice */}
        <div className="text-center text-xs text-slate-500 pt-4 pb-8 space-y-1">
          <p>
            Scan verified and logged to organizational audit ledger with client IP verification.
          </p>
          <p>This profile view contains only whitelisted emergency data per DPDP Act standards.</p>
        </div>
      </div>
    </div>
  );
};
