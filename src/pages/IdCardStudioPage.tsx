import React, { useState, useEffect, useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  CreditCard,
  Download,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Building,
  User,
  HeartPulse,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface EmployeeOption {
  id: string;
  full_name: string;
  employee_id: string;
  department: string;
  designation: string;
  user_id: string | null;
  blood_group?: string;
}

export const IdCardStudioPage: React.FC = () => {
  const { organizationId } = useAuth();
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [selectedEmp, setSelectedEmp] = useState<EmployeeOption | null>(null);
  const [activeToken, setActiveToken] = useState<string | null>(null);
  const [rawToken, setRawToken] = useState<string | null>(null);
  const [cardNumber, setCardNumber] = useState<string>("CR80-PENDING");
  const [validUntil, setValidUntil] = useState<string>("2027-12-31");
  const [loading, setLoading] = useState(true);
  const [issuing, setIssuing] = useState(false);
  const [dpiOption, setDpiOption] = useState<300 | 600>(300);
  const [search, setSearch] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [printMode, setPrintMode] = useState<"single" | "10up" | null>(null);

  const cardFrontRef = useRef<HTMLDivElement>(null);
  const cardBackRef = useRef<HTMLDivElement>(null);

  // Load employees
  useEffect(() => {
    const loadEmps = async () => {
      setLoading(true);
      try {
        let query = supabase
          .from("employees")
          .select("id, full_name, employee_id, department, designation, user_id, organization_id")
          .eq("is_active", true)
          .is("deleted_at", null)
          .order("full_name");

        if (organizationId) {
          query = query.eq("organization_id", organizationId);
        }

        const { data, error } = await query;
        if (error) throw error;
        if (data && data.length > 0) {
          setEmployees(data);
          setSelectedEmp(data[0]);
        }
      } catch (err) {
        console.error("Failed to load employees:", err);
      } finally {
        setLoading(false);
      }
    };

    loadEmps();
  }, [organizationId]);

  // Load active card & token when employee changes
  useEffect(() => {
    if (!selectedEmp) return;

    const loadCardAndToken = async () => {
      try {
        // 1. Fetch active ID card
        const { data: card } = await supabase
          .from("id_cards")
          .select("id, card_number, valid_until, status")
          .eq("employee_id", selectedEmp.id)
          .eq("status", "active")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (card) {
          setCardNumber(card.card_number);
          setValidUntil(card.valid_until || "2027-12-31");
        } else {
          setCardNumber(`CR80-${selectedEmp.employee_id || "NEW"}`);
        }

        // 2. Fetch medical profile for blood group
        if (selectedEmp.user_id) {
          const { data: med } = await supabase
            .from("medical_profiles")
            .select("blood_group")
            .eq("owner_user_id", selectedEmp.user_id)
            .maybeSingle();
          if (med?.blood_group) {
            setSelectedEmp((prev) => (prev ? { ...prev, blood_group: med.blood_group } : null));
          }
        }
      } catch (e) {
        console.warn("Card load error:", e);
      }
    };

    loadCardAndToken();
  }, [selectedEmp?.id]);

  // Handle Token Issue / Reissue
  const handleIssueToken = async () => {
    if (!selectedEmp) return;
    setIssuing(true);
    setStatusMessage(null);

    try {
      const { data, error } = await supabase.rpc("issue_qr_token", {
        _employee_id: selectedEmp.id,
      });

      if (error) throw error;

      if (data?.raw_token) {
        setRawToken(data.raw_token);
        setActiveToken(data.raw_token);
        setStatusMessage("✅ New 128-bit cryptographic QR token issued and previous card revoked.");
      }
    } catch (err: unknown) {
      console.error("Failed to issue token:", err);
      setStatusMessage(`❌ Issuance failed: ${(err as Error).message}`);
    } finally {
      setIssuing(false);
    }
  };

  // Compute public QR URL fragment: https://<domain>/#/e/<token>
  const qrTargetUrl = `${window.location.origin}${window.location.pathname}#/e/${rawToken || activeToken || "SAMPLE_EMERGENCY_TOKEN"}`;

  // Canvas PNG Export (300 DPI = 1012x638 px; 600 DPI = 2024x1276 px)
  const exportCardAsPng = (side: "front" | "back") => {
    const scale = dpiOption === 600 ? 2 : 1;
    const width = 1012 * scale;
    const height = 638 * scale;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Draw background
    ctx.fillStyle = side === "front" ? "#042f2e" : "#0f172a"; // Teal-950 or Slate-900
    ctx.fillRect(0, 0, width, height);

    // Border
    ctx.strokeStyle = side === "front" ? "#0d9488" : "#334155";
    ctx.lineWidth = 12 * scale;
    ctx.strokeRect(10 * scale, 10 * scale, width - 20 * scale, height - 20 * scale);

    if (side === "front") {
      // Header banner
      ctx.fillStyle = "#115e59";
      ctx.fillRect(20 * scale, 20 * scale, width - 40 * scale, 80 * scale);

      ctx.fillStyle = "#ffffff";
      ctx.font = `bold ${32 * scale}px sans-serif`;
      ctx.fillText("MEDICARD HEALTH ID", 40 * scale, 72 * scale);

      // Photo placeholder box
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(50 * scale, 130 * scale, 180 * scale, 220 * scale);
      ctx.fillStyle = "#94a3b8";
      ctx.font = `${24 * scale}px sans-serif`;
      ctx.fillText("PHOTO", 100 * scale, 250 * scale);

      // Employee details
      ctx.fillStyle = "#ffffff";
      ctx.font = `bold ${44 * scale}px sans-serif`;
      ctx.fillText(selectedEmp?.full_name || "Employee Name", 260 * scale, 180 * scale);

      ctx.fillStyle = "#2dd4bf";
      ctx.font = `bold ${28 * scale}px sans-serif`;
      ctx.fillText(
        `${selectedEmp?.designation || "Designation"} • ${selectedEmp?.department || "Department"}`,
        260 * scale,
        225 * scale,
      );

      ctx.fillStyle = "#cbd5e1";
      ctx.font = `${24 * scale}px sans-serif`;
      ctx.fillText(`EMP ID: ${selectedEmp?.employee_id || "EMP-0000"}`, 260 * scale, 275 * scale);
      ctx.fillText(`CARD NO: ${cardNumber}`, 260 * scale, 315 * scale);
      ctx.fillText(`VALID UNTIL: ${validUntil}`, 260 * scale, 355 * scale);

      // Blood group pill
      ctx.fillStyle = "#e11d48";
      ctx.fillRect(width - 240 * scale, 130 * scale, 180 * scale, 90 * scale);
      ctx.fillStyle = "#ffffff";
      ctx.font = `bold ${20 * scale}px sans-serif`;
      ctx.fillText("BLOOD GROUP", width - 230 * scale, 160 * scale);
      ctx.font = `bold ${40 * scale}px sans-serif`;
      ctx.fillText(selectedEmp?.blood_group || "O+", width - 190 * scale, 205 * scale);
    } else {
      // Back side: Emergency instructions & QR code placeholder note
      ctx.fillStyle = "#ffffff";
      ctx.font = `bold ${32 * scale}px sans-serif`;
      ctx.fillText("EMERGENCY MEDICAL ID & RESPONSE", 50 * scale, 80 * scale);

      ctx.fillStyle = "#94a3b8";
      ctx.font = `${22 * scale}px sans-serif`;
      ctx.fillText(
        "Scan QR code below with any smartphone camera for medical data.",
        50 * scale,
        120 * scale,
      );
      ctx.fillText(
        "Helpline: 1800-123-456  •  Return Address: MediCard Administration",
        50 * scale,
        160 * scale,
      );
      ctx.fillText("Confidential. Protected under DPDP Act 2023.", 50 * scale, 200 * scale);

      ctx.fillStyle = "#38bdf8";
      ctx.font = `bold ${24 * scale}px sans-serif`;
      ctx.fillText(`Token Link: ${qrTargetUrl}`, 50 * scale, 580 * scale);
    }

    // Trigger download
    const link = document.createElement("a");
    link.download = `ID-Card-${selectedEmp?.employee_id || "card"}-${side}-${dpiOption}DPI.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const handlePrint = (mode: "single" | "10up") => {
    setPrintMode(mode);
    setTimeout(() => {
      window.print();
    }, 200);
  };

  const filteredEmployees = employees.filter(
    (e) =>
      e.full_name.toLowerCase().includes(search.toLowerCase()) ||
      e.employee_id?.toLowerCase().includes(search.toLowerCase()) ||
      e.department?.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <CreditCard className="h-8 w-8 text-teal-600" />
            ID Card Studio
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            Standard CR80 (85.6 × 54 mm) pixel-perfect physical and digital identity card
            generation.
          </p>
        </div>

        {/* DPI Toggle & Export Tools */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-xs">
            <button
              onClick={() => setDpiOption(300)}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                dpiOption === 300
                  ? "bg-white text-slate-900 shadow-2xs font-semibold"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              300 DPI
            </button>
            <button
              onClick={() => setDpiOption(600)}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                dpiOption === 600
                  ? "bg-white text-slate-900 shadow-2xs font-semibold"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              600 DPI
            </button>
          </div>

          <Button
            variant="outline"
            onClick={() => exportCardAsPng("front")}
            className="text-xs min-h-[38px] flex items-center gap-1.5 border-slate-200 text-slate-700 hover:bg-slate-50 font-medium rounded-lg"
          >
            <Download className="h-4 w-4 text-slate-400" /> Export Front PNG
          </Button>
          <Button
            variant="outline"
            onClick={() => exportCardAsPng("back")}
            className="text-xs min-h-[38px] flex items-center gap-1.5 border-slate-200 text-slate-700 hover:bg-slate-50 font-medium rounded-lg"
          >
            <Download className="h-4 w-4 text-slate-400" /> Export Back PNG
          </Button>
          <Button
            variant="outline"
            onClick={() => handlePrint("single")}
            className="border-slate-200 text-slate-700 hover:bg-slate-50 text-xs min-h-[38px] flex items-center gap-1.5 font-medium rounded-lg"
          >
            <Printer className="h-4 w-4 text-slate-400" /> Print Card (Bleed)
          </Button>
          <Button
            onClick={() => handlePrint("10up")}
            className="bg-blue-600 hover:bg-blue-700 text-white text-xs min-h-[38px] flex items-center gap-1.5 rounded-lg shadow-xs font-medium"
          >
            <Printer className="h-4 w-4" /> 10-Up A4 Sheet
          </Button>
        </div>
      </div>

      {statusMessage && (
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-sm font-medium flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 flex-shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Employee Selector & Issuance Controls */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <User className="h-4 w-4 text-teal-600" />
              Select Target Employee
            </h2>

            <div className="relative">
              <Search className="h-4 w-4 absolute left-3 top-3.5 text-slate-400" />
              <Input
                placeholder="Search by name, ID, or department..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 min-h-[44px]"
              />
            </div>

            <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1 divide-y divide-slate-100">
              {filteredEmployees.map((emp) => (
                <button
                  key={emp.id}
                  onClick={() => {
                    setSelectedEmp(emp);
                    setRawToken(null);
                    setStatusMessage(null);
                  }}
                  className={`w-full text-left p-3 rounded-xl transition-colors min-h-[44px] flex items-center justify-between ${
                    selectedEmp?.id === emp.id
                      ? "bg-teal-50 border-2 border-teal-600 font-semibold text-teal-950"
                      : "hover:bg-slate-50 text-slate-800"
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold">{emp.full_name}</div>
                    <div className="text-xs text-slate-500 font-mono">
                      {emp.employee_id} • {emp.department}
                    </div>
                  </div>
                  {emp.blood_group && (
                    <Badge variant="outline" className="text-rose-700 border-rose-300">
                      {emp.blood_group}
                    </Badge>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Cryptographic Reissue Actions */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <RefreshCw className="h-4 w-4 text-teal-600" />
              Token & Card Issuance
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Issuing generates a 128-bit random token via pgcrypto, stores only the SHA-256 hash in
              PostgreSQL, and immediately revokes all prior tokens for this employee.
            </p>

            <Button
              onClick={handleIssueToken}
              disabled={!selectedEmp || issuing}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white min-h-[42px] font-medium flex items-center justify-center gap-2 shadow-xs rounded-lg transition-colors text-sm"
            >
              <RefreshCw className={`h-4 w-4 ${issuing ? "animate-spin" : ""}`} />
              <span>{rawToken ? "Reissue & Invalidate Token" : "Issue New QR Card Token"}</span>
            </Button>

            {rawToken && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs space-y-1">
                <span className="font-bold text-amber-900 block">
                  Raw 128-bit Token (Shown ONCE):
                </span>
                <span className="font-mono text-amber-800 break-all select-all">{rawToken}</span>
              </div>
            )}
          </div>
        </div>

        {/* Right 2 Columns: Live CR80 Interactive Card Previews */}
        <div className="lg:col-span-2 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">
              Pixel-Perfect CR80 Preview (85.6 × 54 mm)
            </h2>
            <span className="text-xs text-slate-500">Aspect Ratio: 1.586 (CR80 Standard)</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* FRONT CARD */}
            <div className="space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Front Side
              </span>
              <div
                ref={cardFrontRef}
                className="w-full aspect-[85.6/54] bg-teal-950 text-white rounded-2xl p-5 shadow-xl border-2 border-teal-800 flex flex-col justify-between relative overflow-hidden"
              >
                {/* Header */}
                <div className="flex items-center justify-between pb-2 border-b border-teal-800/80">
                  <div className="flex items-center gap-2">
                    <Building className="h-5 w-5 text-teal-400" />
                    <span className="font-extrabold text-sm tracking-wider uppercase">
                      MediCard Org
                    </span>
                  </div>
                  <Badge className="bg-rose-600 text-white font-extrabold text-xs px-2.5 py-0.5">
                    {selectedEmp?.blood_group || "O+"}
                  </Badge>
                </div>

                {/* Body Content */}
                <div className="flex items-center gap-4 my-auto">
                  {/* Photo Placeholder */}
                  <div className="w-20 h-24 rounded-xl bg-slate-800 border-2 border-teal-600 flex flex-col items-center justify-center text-slate-400 flex-shrink-0 shadow-inner">
                    <User className="h-8 w-8 text-teal-400" />
                    <span className="text-[10px] mt-1 font-mono uppercase">Photo</span>
                  </div>

                  <div className="space-y-1 overflow-hidden">
                    <h3 className="font-extrabold text-lg text-white truncate leading-tight">
                      {selectedEmp?.full_name || "Employee Name"}
                    </h3>
                    <p className="text-xs text-teal-300 font-medium truncate">
                      {selectedEmp?.designation || "Designation"}
                    </p>
                    <p className="text-[11px] text-slate-300 truncate">
                      {selectedEmp?.department || "Department"}
                    </p>
                    <p className="text-[10px] text-slate-400 font-mono">
                      ID: {selectedEmp?.employee_id || "EMP-0000"}
                    </p>
                  </div>
                </div>

                {/* Footer Info */}
                <div className="pt-2 border-t border-teal-800/80 flex items-center justify-between text-[10px] text-slate-300 font-mono">
                  <span>CARD: {cardNumber}</span>
                  <span>EXP: {validUntil}</span>
                </div>
              </div>
            </div>

            {/* BACK CARD */}
            <div className="space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Back Side (QR & Emergency)
              </span>
              <div
                ref={cardBackRef}
                className="w-full aspect-[85.6/54] bg-slate-900 text-slate-100 rounded-2xl p-5 shadow-xl border-2 border-slate-700 flex flex-col justify-between relative overflow-hidden"
              >
                {/* Emergency Instructions Header */}
                <div className="border-b border-slate-800 pb-1.5 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-rose-400">
                    <HeartPulse className="h-4 w-4" />
                    <span className="text-xs font-extrabold uppercase tracking-wider">
                      Emergency Medical Scan
                    </span>
                  </div>
                  <span className="text-[9px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded font-mono">
                    DPDP ACT 2023
                  </span>
                </div>

                {/* Center QR Code and Instructions */}
                <div className="flex items-center gap-4 my-auto">
                  {/* High Quality Error Correction QR Code */}
                  <div className="bg-white p-2 rounded-xl shadow-md flex-shrink-0 flex items-center justify-center">
                    <QRCodeSVG
                      value={qrTargetUrl}
                      size={88}
                      level="Q" // Error correction Q
                      includeMargin={false}
                    />
                  </div>

                  <div className="text-[11px] text-slate-300 space-y-1 leading-snug">
                    <p className="font-semibold text-white">
                      Scan in event of medical incident or accident.
                    </p>
                    <p className="text-slate-400 text-[10px]">
                      Accesses vital blood group, severe allergies, and contacts.
                    </p>
                    <div className="pt-1 text-[10px] text-teal-400 font-mono">
                      Helpline: 1800-123-456
                    </div>
                  </div>
                </div>

                {/* Back Footer */}
                <div className="pt-2 border-t border-slate-800 text-[9px] text-slate-400 flex items-center justify-between">
                  <span>If found, return to HR Operations</span>
                  <span className="font-mono text-slate-500">Fragment Protected</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Hidden Print Styling Layout for Clean 10-up A4 Sheets and Single Bleed Card */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #print-container, #print-container * {
            visibility: visible;
          }
          #print-container {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
          }
        }
      `}</style>

      {/* Print Target Sheet */}
      <div id="print-container" className="hidden print:block">
        {printMode === "single" && (
          <div className="p-8 flex flex-col items-center gap-8">
            <h2 className="text-xl font-bold">Printable Single Card (3mm Bleed Margin)</h2>
            <div className="border border-dashed border-slate-400 p-2">
              <div className="w-[85.6mm] h-[54mm] bg-teal-950 text-white p-4 rounded-lg flex flex-col justify-between">
                <div className="font-bold text-sm">MEDICARD IDENTITY CARD</div>
                <div className="text-lg font-bold">{selectedEmp?.full_name}</div>
                <div className="text-xs">
                  {selectedEmp?.designation} • {selectedEmp?.department}
                </div>
                <div className="text-xs font-mono">BLOOD: {selectedEmp?.blood_group || "O+"}</div>
              </div>
            </div>
          </div>
        )}

        {printMode === "10up" && (
          <div className="p-4 grid grid-cols-2 gap-4">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="border border-slate-300 p-2 rounded">
                <div className="w-[85.6mm] h-[54mm] bg-teal-950 text-white p-3 rounded flex flex-col justify-between">
                  <div className="font-bold text-xs">MEDICARD HEALTH ID</div>
                  <div className="text-sm font-bold">{selectedEmp?.full_name}</div>
                  <div className="text-[10px]">
                    {selectedEmp?.designation} • {selectedEmp?.department}
                  </div>
                  <div className="text-[10px] font-mono">
                    CR80 #{i + 1} • BLOOD: {selectedEmp?.blood_group || "O+"}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
