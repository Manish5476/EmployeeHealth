import React from "react";
import { PhoneCall, ShieldCheck, X } from "lucide-react";

export interface PhonePreviewTarget {
  isEmployee: boolean;
  fullName: string;
  idCode: string;
  bloodGroup: string;
  photoUrl: string | null;
  tokenPreview: string;
  isActive: boolean;
  relation?: string;
  dob?: string;
  medicalNotes?: string;
  parentName: string;
  parentEmployeeId: string;
  department?: string;
  location?: string | null;
  emergencyPhone?: string | null;
  emergencyUrl: string;
}

interface PhoneEmergencySimulatorModalProps {
  open: boolean;
  target: PhonePreviewTarget | null;
  onClose: () => void;
}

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

export const PhoneEmergencySimulatorModal: React.FC<PhoneEmergencySimulatorModalProps> = ({
  open,
  target,
  onClose,
}) => {
  if (!open || !target) return null;

  const telHref = target.emergencyPhone
    ? `tel:${target.emergencyPhone.replace(/\s+/g, "")}`
    : undefined;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md no-print">
      <div className="relative flex flex-col items-center">
        <button
          type="button"
          onClick={onClose}
          className="mb-3 px-3.5 py-1.5 rounded-full studio-glass-pill text-xs font-medium text-zinc-200 hover:text-white flex items-center gap-1.5 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" /> Close Mobile Preview
        </button>

        {/* iPhone-Inspired Hardware Frame */}
        <div className="w-[330px] sm:w-[356px] rounded-[46px] p-3 bg-gradient-to-b from-zinc-700 via-zinc-900 to-zinc-800 shadow-[0_32px_90px_rgba(0,0,0,0.9)] border border-white/15">
          <div className="rounded-[36px] bg-[#0B0E14] overflow-hidden border border-black flex flex-col max-h-[78vh]">
            {/* Dynamic Island Notch */}
            <div className="pt-2.5 pb-2 px-6 flex items-center justify-between text-[10px] font-mono text-zinc-300 bg-[#0B0E14]">
              <span>9:41</span>
              <div className="w-24 h-5 rounded-full bg-black border border-white/[0.07]" />
              <span>5G</span>
            </div>

            {/* Simulated Mobile Emergency Screen */}
            <div className="flex-1 overflow-y-auto px-4 pb-6 pt-2 space-y-3.5">
              {/* Verified Medical Header */}
              <div className="rounded-2xl p-3.5 bg-gradient-to-br from-emerald-950/90 to-zinc-900 border border-emerald-500/30 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-emerald-500/20 flex items-center justify-center text-emerald-400">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[11px] font-bold text-emerald-300">VERIFIED HEALTH ID</div>
                    <div className="font-mono text-[9px] text-zinc-400">
                      Token #{target.tokenPreview}
                    </div>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold ${
                    target.isActive
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-rose-500/20 text-rose-300"
                  }`}
                >
                  {target.isActive ? "ACTIVE" : "REVOKED"}
                </span>
              </div>

              {/* Patient Profile Card */}
              <div className="rounded-2xl p-4 bg-zinc-900/90 border border-white/[0.08] flex items-center gap-3.5">
                <div className="w-16 h-16 rounded-2xl overflow-hidden bg-zinc-800 border border-teal-500/40 flex items-center justify-center text-teal-300 font-bold text-lg shrink-0">
                  {target.photoUrl ? (
                    <img
                      src={target.photoUrl}
                      alt={target.fullName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    getInitials(target.fullName)
                  )}
                </div>
                <div className="min-w-0">
                  <div
                    className={`text-[10px] font-mono uppercase tracking-wider ${
                      target.isEmployee ? "text-teal-400" : "text-amber-400"
                    }`}
                  >
                    {target.isEmployee
                      ? "Primary Employee"
                      : `Family Dependent · ${target.relation || "Dependent"}`}
                  </div>
                  <div className="text-base font-bold text-white truncate">{target.fullName}</div>
                  <div className="font-mono text-[11px] text-zinc-400">{target.idCode}</div>
                </div>
              </div>

              {/* Blood Group & Medical Alert Tiles */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl p-3 bg-rose-500/15 border border-rose-500/35 text-center">
                  <div className="text-[9.5px] font-mono uppercase text-rose-300">Blood Group</div>
                  <div className="text-2xl font-mono font-extrabold text-white mt-0.5">
                    {target.bloodGroup || "O+"}
                  </div>
                </div>
                <div className="rounded-2xl p-3 bg-amber-500/15 border border-amber-500/30 flex flex-col justify-center">
                  <div className="text-[9.5px] font-mono uppercase text-amber-300">
                    Medical Alert
                  </div>
                  <div className="text-xs font-semibold text-white mt-0.5 leading-snug">
                    {target.isEmployee
                      ? "Standard Coverage"
                      : target.medicalNotes || "None reported"}
                  </div>
                </div>
              </div>

              {/* Primary Holder / Emergency Contact */}
              <div className="rounded-2xl p-3.5 bg-zinc-900/90 border border-white/[0.08] space-y-2.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                  {target.isEmployee ? "Organization & Contact" : "Primary Holder Reference"}
                </div>
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500">Holder</span>
                    <span className="text-white font-medium text-right">
                      {target.parentName} ({target.parentEmployeeId})
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500">Department</span>
                    <span className="text-zinc-200">{target.department || "—"}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500">Location</span>
                    <span className="text-zinc-200">{target.location || "—"}</span>
                  </div>
                  {!target.isEmployee && target.dob && (
                    <div className="flex justify-between gap-2">
                      <span className="text-zinc-500">DOB</span>
                      <span className="font-mono text-zinc-200">{target.dob}</span>
                    </div>
                  )}
                </div>
                {telHref && (
                  <a
                    href={telHref}
                    className="mt-2 w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs flex items-center justify-center gap-2 transition-colors"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    Call Emergency ({target.emergencyPhone})
                  </a>
                )}
                <a
                  href={target.emergencyUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="block text-center text-[10.5px] font-mono text-teal-400 hover:underline pt-1"
                >
                  Open Live Emergency URL →
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
