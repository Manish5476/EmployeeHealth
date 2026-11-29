import React, { useState, useEffect } from "react";
import {
  ShieldCheck,
  ShieldAlert,
  Download,
  AlertTriangle,
  FileText,
  CheckCircle2,
  Trash2,
  Edit3,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

export const PrivacyPage: React.FC = () => {
  const { user, organizationId } = useAuth();
  const [consentActive, setConsentActive] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [withdrawing, setWithdrawing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Rectification form
  const [requestType, setRequestType] = useState<"correction" | "erasure">("correction");
  const [fieldName, setFieldName] = useState("");
  const [proposedValue, setProposedValue] = useState("");
  const [rectificationReason, setRectificationReason] = useState("");
  const [submittingRequest, setSubmittingRequest] = useState(false);

  const fetchConsent = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("consents")
        .select("health_data_consent, withdrawn_at")
        .eq("user_id", user.id)
        .is("withdrawn_at", null)
        .maybeSingle();

      if (data && data.health_data_consent) {
        setConsentActive(true);
      } else {
        setConsentActive(false);
      }
    } catch (e) {
      console.error("Consent fetch error:", e);
      setConsentActive(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConsent();
  }, [user]);

  // One-click consent withdrawal
  const handleToggleConsent = async (activate: boolean) => {
    if (!user) return;
    setWithdrawing(true);
    setMessage(null);

    try {
      if (activate) {
        // Re-grant consent
        const { error } = await supabase.from("consents").upsert({
          user_id: user.id,
          organization_id: organizationId || "00000000-0000-0000-0000-000000000001",
          health_data_consent: true,
          withdrawn_at: null,
          consented_at: new Date().toISOString(),
        });
        if (error) throw error;
        setConsentActive(true);
        setMessage("✅ Health data consent granted. Emergency QR profile is now active.");
      } else {
        // Withdraw consent
        const { error } = await supabase
          .from("consents")
          .update({
            health_data_consent: false,
            withdrawn_at: new Date().toISOString(),
          })
          .eq("user_id", user.id);

        if (error) throw error;
        setConsentActive(false);
        setMessage(
          "🛑 Health data consent withdrawn. All administrative and emergency access revoked immediately.",
        );
      }
    } catch (err: unknown) {
      setMessage(`❌ Failed to update consent: ${(err as Error).message}`);
    } finally {
      setWithdrawing(false);
    }
  };

  // Export My Data (DPDP personal archive)
  const handleExportData = async () => {
    setExporting(true);
    setMessage(null);

    try {
      const { data, error } = await supabase.rpc("export_my_data");
      if (error) throw error;

      // Trigger browser download of complete JSON
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `my-medicard-health-archive-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);

      setMessage("✅ Personal data archive generated and downloaded.");
    } catch (err: unknown) {
      setMessage(`❌ Export failed: ${(err as Error).message}`);
    } finally {
      setExporting(false);
    }
  };

  // Submit Rectification / Erasure Request
  const handleSubmitRectification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rectificationReason.trim()) return;

    setSubmittingRequest(true);
    setMessage(null);

    try {
      const { data, error } = await supabase.rpc("request_data_rectification", {
        _type: requestType,
        _field: fieldName.trim() || null,
        _proposed_value: proposedValue.trim() || null,
        _reason: rectificationReason.trim(),
      });

      if (error) throw error;

      setMessage(
        `✅ Data ${requestType} request submitted for Data Protection Officer (DPO) review.`,
      );
      setFieldName("");
      setProposedValue("");
      setRectificationReason("");
    } catch (err: unknown) {
      setMessage(`❌ Request failed: ${(err as Error).message}`);
    } finally {
      setSubmittingRequest(false);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      {/* Header */}
      <div className="pb-4 border-b border-slate-200">
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
          <ShieldCheck className="h-8 w-8 text-teal-600" />
          Data Privacy & DPDP Act 2023 Compliance
        </h1>
        <p className="text-slate-500 text-sm mt-1">
          Manage your personal health data consent, exercise the right to data portability,
          correction, and erasure.
        </p>
      </div>

      {message && (
        <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-sm font-medium flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5 text-teal-600 flex-shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {/* Purpose Limitation & Consent Status Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Health Data Processing Consent</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Purpose: Emergency clinical discovery, triage response, and corporate medical
              benefits.
            </p>
          </div>
          <div>
            {loading ? (
              <Badge variant="outline">Checking status...</Badge>
            ) : consentActive ? (
              <Badge className="bg-emerald-600 text-white font-bold px-3 py-1 text-xs">
                Active Consent
              </Badge>
            ) : (
              <Badge className="bg-rose-600 text-white font-bold px-3 py-1 text-xs">
                Consent Withdrawn / Inactive
              </Badge>
            )}
          </div>
        </div>

        <div className="text-xs text-slate-600 space-y-2 bg-slate-50 p-4 rounded-xl border border-slate-200/70 leading-relaxed">
          <p className="font-semibold text-slate-800">DPDP Act 2023 Statutory Purpose Notice:</p>
          <p>
            Your health information (blood group, allergies, conditions, and emergency contacts) is
            collected solely for facilitating timely medical response in the event of workplace
            accidents or acute emergencies.
          </p>
          <p>
            You have the right to withdraw this consent at any moment. Withdrawing consent
            immediately invalidates all QR code access and blocks administrative health record
            reads.
          </p>
        </div>

        <div className="pt-2 flex items-center justify-between">
          <span className="text-xs text-slate-500">
            Current Status:{" "}
            {consentActive
              ? "QR profile is active and scannable"
              : "Emergency QR profile is offline"}
          </span>

          {consentActive ? (
            <Button
              variant="outline"
              onClick={() => handleToggleConsent(false)}
              disabled={withdrawing}
              className="border-rose-300 text-rose-700 hover:bg-rose-50 hover:text-rose-800 min-h-[44px] text-xs font-bold"
            >
              <Trash2 className="h-4 w-4 mr-1.5" />
              {withdrawing ? "Processing..." : "Withdraw Health Data Consent"}
            </Button>
          ) : (
            <Button
              onClick={() => handleToggleConsent(true)}
              disabled={withdrawing}
              className="bg-emerald-600 hover:bg-emerald-700 text-white min-h-[44px] text-xs font-bold"
            >
              <CheckCircle2 className="h-4 w-4 mr-1.5" />
              {withdrawing ? "Processing..." : "Grant Health Data Consent"}
            </Button>
          )}
        </div>
      </div>

      {/* Right to Data Portability (Export My Data) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Download className="h-5 w-5 text-teal-600" />
              Right to Data Portability
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Export a complete personal archive of all your personal details, conditions,
              medications, and audit logs.
            </p>
          </div>

          <Button
            onClick={handleExportData}
            disabled={exporting}
            className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs min-h-[38px] flex items-center gap-1.5 rounded-lg shadow-xs"
          >
            <Download className="h-4 w-4" />
            <span>{exporting ? "Compiling Archive..." : "Export My Data (JSON)"}</span>
          </Button>
        </div>
      </div>

      {/* Right to Correction and Erasure */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Edit3 className="h-5 w-5 text-teal-600" />
            Right to Correction & Erasure
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Submit a formal request to rectify inaccurate medical/personal entries or request
            erasure of specific records.
          </p>
        </div>

        <form onSubmit={handleSubmitRectification} className="space-y-4 pt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Request Type</label>
              <select
                value={requestType}
                onChange={(e) => setRequestType(e.target.value as "correction" | "erasure")}
                className="w-full h-11 px-3 border border-slate-300 rounded-md bg-white text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                <option value="correction">Data Correction / Rectification</option>
                <option value="erasure">Data Erasure / Deletion</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Target Field / Record Name
              </label>
              <Input
                placeholder="e.g. Allergies: Penicillin or Emergency Contact Phone"
                value={fieldName}
                onChange={(e) => setFieldName(e.target.value)}
                className="min-h-[44px]"
              />
            </div>
          </div>

          {requestType === "correction" && (
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Proposed Correct Value
              </label>
              <Input
                placeholder="e.g. Severe Latex allergy with anaphylaxis reaction"
                value={proposedValue}
                onChange={(e) => setProposedValue(e.target.value)}
                className="min-h-[44px]"
              />
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Clinical or Factual Reason *
            </label>
            <textarea
              rows={3}
              required
              placeholder="State why this record needs correction or erasure..."
              value={rectificationReason}
              onChange={(e) => setRectificationReason(e.target.value)}
              className="w-full p-3 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={submittingRequest || !rectificationReason.trim()}
              className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs min-h-[44px]"
            >
              {submittingRequest ? "Submitting..." : "Submit Formal Request"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
