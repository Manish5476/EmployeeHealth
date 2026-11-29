import React, { useState, useEffect } from "react";
import { FileText, Download, Search, ShieldCheck, Filter, Calendar, Activity } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface AdminHealthAccessLog {
  id: string;
  created_at: string;
  admin_user_id: string;
  target_employee_id: string;
  reason: string;
  expires_at: string;
}

interface QrAccessLog {
  id: string;
  created_at: string;
  request_ip?: string;
  access_granted: boolean;
  device_info?: string;
  reason?: string;
}

export const AuditLogsPage: React.FC = () => {
  const { organizationId } = useAuth();
  const [activeTab, setActiveTab] = useState<"admin" | "qr">("admin");
  const [adminLogs, setAdminLogs] = useState<AdminHealthAccessLog[]>([]);
  const [qrLogs, setQrLogs] = useState<QrAccessLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const fetchLogs = async () => {
    setLoading(true);
    try {
      // 1. Fetch admin health access logs
      let adminQuery = supabase
        .from("admin_health_access_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);

      if (organizationId) {
        adminQuery = adminQuery.eq("organization_id", organizationId);
      }

      const { data: aLogs } = await adminQuery;
      setAdminLogs(aLogs || []);

      // 2. Fetch QR scan logs
      let qrQuery = supabase
        .from("qr_access_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);

      if (organizationId) {
        qrQuery = qrQuery.eq("organization_id", organizationId);
      }

      const { data: qLogs } = await qrQuery;
      setQrLogs(qLogs || []);
    } catch (e) {
      console.error("Failed to load audit logs:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [organizationId]);

  const exportToCsv = () => {
    const dataToExport = activeTab === "admin" ? adminLogs : qrLogs;
    if (dataToExport.length === 0) return;

    const headers = Object.keys(dataToExport[0]).join(",");
    const rows = dataToExport.map((row) =>
      Object.values(row)
        .map((val) => `"${String(val || "").replace(/"/g, '""')}"`)
        .join(","),
    );

    const csvContent = [headers, ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `family-${activeTab}-audit-log-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
              <FileText className="h-4 w-4" />
            </div>
            Audit Ledger & Access Logs
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            Tamper-proof ledger of administrative clinical reads and anonymous emergency QR scans.
          </p>
        </div>

        <Button
          onClick={exportToCsv}
          className="bg-blue-600 hover:bg-blue-700 text-white min-h-[38px] flex items-center gap-2 font-medium text-xs rounded-lg shadow-xs"
        >
          <Download className="h-3.5 w-3.5" /> Export CSV Log
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 space-x-2">
        <button
          onClick={() => setActiveTab("admin")}
          className={`py-2.5 px-3.5 text-xs font-medium border-b-2 min-h-[40px] flex items-center gap-2 transition-colors ${
            activeTab === "admin"
              ? "border-blue-600 text-blue-700 font-semibold"
              : "border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-300"
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" /> Admin Health Reads ({adminLogs.length})
        </button>
        <button
          onClick={() => setActiveTab("qr")}
          className={`py-2.5 px-3.5 text-xs font-medium border-b-2 min-h-[40px] flex items-center gap-2 transition-colors ${
            activeTab === "qr"
              ? "border-blue-600 text-blue-700 font-semibold"
              : "border-transparent text-slate-500 hover:text-slate-900 hover:border-slate-300"
          }`}
        >
          <Activity className="h-3.5 w-3.5" /> Emergency QR Scans ({qrLogs.length})
        </button>
      </div>

      {/* Table */}
      <div className="bg-[var(--app-surface)] rounded-2xl border border-[var(--app-border)] shadow-2xs overflow-hidden">
        <div className="h-[calc(100vh-310px)] min-h-[260px] overflow-y-auto overflow-x-auto themed-scrollbar">
        {activeTab === "admin" ? (
          <table className="w-full text-left border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-[var(--app-surface-2)] border-b border-[var(--app-border)]">
              <tr className="text-xs font-bold uppercase tracking-wider text-[var(--app-text-muted)]">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Admin User ID</th>
                <th className="py-3 px-4">Target Employee ID</th>
                <th className="py-3 px-4">Clinical Justification</th>
                <th className="py-3 px-4">Access Expiry Window</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    Loading admin audit entries...
                  </td>
                </tr>
              ) : adminLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No administrative health reads logged yet.
                  </td>
                </tr>
              ) : (
                adminLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-4 text-xs font-mono text-slate-600">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700 truncate max-w-[120px]">
                      {log.admin_user_id}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700 truncate max-w-[120px]">
                      {log.target_employee_id}
                    </td>
                    <td className="py-3.5 px-4 text-slate-800 font-medium">{log.reason}</td>
                    <td className="py-3.5 px-4 text-xs font-mono text-slate-500">
                      {new Date(log.expires_at).toLocaleTimeString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-[var(--app-surface-2)] border-b border-[var(--app-border)]">
              <tr className="text-xs font-bold uppercase tracking-wider text-[var(--app-text-muted)]">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Request IP</th>
                <th className="py-3 px-4">Outcome</th>
                <th className="py-3 px-4">Device Info / UA</th>
                <th className="py-3 px-4">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    Loading QR access entries...
                  </td>
                </tr>
              ) : qrLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No emergency QR scans logged yet.
                  </td>
                </tr>
              ) : (
                qrLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-4 text-xs font-mono text-slate-600">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-800">
                      {log.request_ip || "127.0.0.1"}
                    </td>
                    <td className="py-3.5 px-4">
                      {log.access_granted ? (
                        <Badge className="bg-emerald-600 text-white">Disclosed</Badge>
                      ) : (
                        <Badge variant="outline" className="text-rose-600 border-rose-300">
                          Denied
                        </Badge>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 truncate max-w-[200px]">
                      {log.device_info || "Mobile Browser"}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">{log.reason || "Public Scan"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
        </div>
      </div>
    </div>
  );
};
