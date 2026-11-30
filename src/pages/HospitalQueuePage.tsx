import React, { useState, useEffect } from "react";
import { Stethoscope, CheckCircle, XCircle, ShieldAlert, Building, Clock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface HospitalStaffApplication {
  id: string;
  organization_id: string;
  user_id: string;
  hospital_name: string;
  medical_license_number: string;
  status: "pending" | "approved" | "rejected" | "revoked";
  created_at: string;
}

export const HospitalQueuePage: React.FC = () => {
  const { organizationId, role } = useAuth();
  const [applications, setApplications] = useState<HospitalStaffApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const fetchApplications = async () => {
    setLoading(true);
    try {
      let query = supabase
        .from("hospital_staff_approvals")
        .select("*")
        .order("created_at", { ascending: false });

      if (organizationId) {
        query = query.eq("organization_id", organizationId);
      }

      const { data, error } = await query;
      if (error) throw error;
      setApplications(data || []);
    } catch (e) {
      console.error("Failed to load hospital applications:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchApplications();
  }, [organizationId]);

  const handleUpdateStatus = async (id: string, newStatus: "approved" | "rejected") => {
    try {
      const { error } = await supabase
        .from("hospital_staff_approvals")
        .update({
          status: newStatus,
          approved_at: newStatus === "approved" ? new Date().toISOString() : null,
        })
        .eq("id", id);

      if (error) throw error;

      setActionMessage(`✅ Application successfully ${newStatus}.`);
      fetchApplications();
    } catch (err: unknown) {
      setActionMessage(`❌ Action failed: ${(err as Error).message}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="pb-4 border-b border-slate-200">
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
          <Stethoscope className="h-8 w-8 text-amber-600" />
          Hospital Staff Approval Queue
        </h1>
        <p className="text-slate-500 text-sm mt-1">
          Review and approve licensed healthcare practitioners requesting clinical viewing
          privileges.
        </p>
      </div>

      {actionMessage && (
        <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-sm font-medium">
          {actionMessage}
        </div>
      )}

      {/* Desktop Applications Table */}
      <div className="hidden md:block bg-[var(--app-surface)] rounded-2xl border border-[var(--app-border)] shadow-2xs overflow-hidden">
        <div className="h-[calc(100vh-290px)] min-h-[260px] overflow-y-auto overflow-x-auto themed-scrollbar">
        <table className="w-full text-left border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-[var(--app-surface-2)] border-b border-[var(--app-border)]">
            <tr className="text-xs font-bold uppercase tracking-wider text-[var(--app-text-muted)]">
              <th className="py-3.5 px-4">Hospital / Clinic</th>
              <th className="py-3.5 px-4">Medical License #</th>
              <th className="py-3.5 px-4">Submitted Date</th>
              <th className="py-3.5 px-4">Current Status</th>
              <th className="py-3.5 px-4 text-right">Approval Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-slate-400">
                  Loading applications...
                </td>
              </tr>
            ) : applications.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-slate-500">
                  No hospital staff applications pending review.
                </td>
              </tr>
            ) : (
              applications.map((app) => (
                <tr key={app.id} className="hover:bg-slate-50">
                  <td className="py-3.5 px-4 font-bold text-slate-900">{app.hospital_name}</td>
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-700">
                    {app.medical_license_number}
                  </td>
                  <td className="py-3.5 px-4 text-slate-500 text-xs">
                    {new Date(app.created_at).toLocaleDateString()}
                  </td>
                  <td className="py-3.5 px-4">
                    {app.status === "approved" && (
                      <Badge className="bg-emerald-600 text-white">Approved Practitioner</Badge>
                    )}
                    {app.status === "pending" && (
                      <Badge className="bg-amber-500 text-white">Pending Verification</Badge>
                    )}
                    {app.status === "rejected" && (
                      <Badge variant="outline" className="text-rose-600 border-rose-300">
                        Rejected
                      </Badge>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right space-x-2">
                    {app.status === "pending" && (
                      <>
                        <Button
                          size="sm"
                          onClick={() => handleUpdateStatus(app.id, "approved")}
                          className="bg-emerald-700 hover:bg-emerald-800 text-white min-h-[36px] text-xs font-bold"
                        >
                          <CheckCircle className="h-3.5 w-3.5 mr-1" /> Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleUpdateStatus(app.id, "rejected")}
                          className="border-rose-300 text-rose-700 hover:bg-rose-50 min-h-[36px] text-xs font-bold"
                        >
                          <XCircle className="h-3.5 w-3.5 mr-1" /> Reject
                        </Button>
                      </>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        </div>
      </div>

      {/* Mobile Card View */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="p-6 text-center text-xs text-[var(--app-text-muted)]">
            Loading applications...
          </div>
        ) : applications.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--app-text-muted)]">
            No hospital staff applications pending.
          </div>
        ) : (
          applications.map((app) => (
            <div
              key={app.id}
              className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-2xl p-4 space-y-3 shadow-2xs text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-sm text-[var(--app-text)]">
                    {app.hospital_name}
                  </div>
                  <div className="font-mono text-[11px] text-[var(--app-text-muted)] mt-0.5">
                    License: {app.medical_license_number}
                  </div>
                </div>
                <Badge
                  variant="outline"
                  className={
                    app.status === "approved"
                      ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/30 text-[10px]"
                      : app.status === "rejected"
                        ? "bg-rose-500/10 text-rose-700 border-rose-500/30 text-[10px]"
                        : "bg-amber-500/10 text-amber-700 border-amber-500/30 text-[10px]"
                  }
                >
                  {app.status}
                </Badge>
              </div>
              {app.status === "pending" && (
                <div className="flex items-center gap-2 pt-2 border-t border-[var(--app-border)]">
                  <Button
                    size="sm"
                    onClick={() => handleUpdateStatus(app.id, "approved")}
                    className="flex-1 bg-emerald-700 hover:bg-emerald-800 text-white h-9 text-xs font-bold rounded-xl"
                  >
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleUpdateStatus(app.id, "rejected")}
                    className="flex-1 border-rose-300 text-rose-700 hover:bg-rose-50 h-9 text-xs font-bold rounded-xl"
                  >
                    Reject
                  </Button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
