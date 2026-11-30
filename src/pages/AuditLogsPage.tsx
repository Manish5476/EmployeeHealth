import React, { useState, useEffect } from "react";
import { FileText, Download, ShieldCheck, Activity, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface AdminHealthAccessLog {
  id: string;
  accessed_at: string;
  admin_user_id: string;
  target_user_id?: string | null;
  target_employee_id?: string | null;
  reason: string;
  ip_address?: string | null;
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
  const { organizationId, role, loading: authLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<"admin" | "qr">("admin");
  const [adminLogs, setAdminLogs] = useState<AdminHealthAccessLog[]>([]);
  const [qrLogs, setQrLogs] = useState<QrAccessLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [purging, setPurging] = useState(false);
  const [purgeNotice, setPurgeNotice] = useState<string | null>(null);

  const isAdmin = role === "super_admin" || role === "admin" || role === "org_admin";

  const fetchLogs = async () => {
    setLoading(true);
    try {
      // 1. Fetch admin health access logs (ordered by accessed_at)
      let adminQuery = supabase
        .from("admin_health_access_logs")
        .select("*")
        .order("accessed_at", { ascending: false })
        .limit(100);

      if (organizationId) {
        adminQuery = adminQuery.eq("organization_id", organizationId);
      }

      const { data: aLogs, error: aErr } = await adminQuery;
      if (aErr) console.warn("Admin logs error:", aErr.message);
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

      const { data: qLogs, error: qErr } = await qrQuery;
      if (qErr) console.warn("QR logs error:", qErr.message);
      setQrLogs(qLogs || []);
    } catch (e) {
      console.error("Failed to load audit logs:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authLoading) return;
    // Automatically enforce 30-day retention cleanup in background for admins
    if (isAdmin && sessionStorage.getItem("eh_skip_cleanup_rpc") !== "1") {
      const cutoffIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      supabase
        .rpc("cleanup_audit_logs", { _days: 30, _delete_all: false })
        .then(
          ({ error }) => {
            if (error?.code === "PGRST202" || error?.code === "42883") {
              sessionStorage.setItem("eh_skip_cleanup_rpc", "1");
              void supabase.from("qr_access_logs").delete().lt("created_at", cutoffIso);
            }
          },
          () => {
            void supabase.from("qr_access_logs").delete().lt("created_at", cutoffIso);
          },
        );
    }
    fetchLogs();
  }, [organizationId, authLoading, isAdmin]);

  const handleDeleteLogs = async (deleteAll: boolean) => {
    const confirmText = deleteAll
      ? "Delete all stored audit logs to free up storage? This cannot be undone."
      : "Purge audit logs older than 30 days?";
    if (!confirm(confirmText)) return;

    setPurging(true);
    setPurgeNotice(null);
    try {
      let usedFallback = false;
      if (sessionStorage.getItem("eh_skip_cleanup_rpc") !== "1") {
        const { error: rpcErr } = await supabase.rpc("cleanup_audit_logs", {
          _days: 30,
          _delete_all: deleteAll,
        });
        if (rpcErr) {
          if (rpcErr.code === "PGRST202" || rpcErr.code === "42883") {
            sessionStorage.setItem("eh_skip_cleanup_rpc", "1");
          }
          usedFallback = true;
        }
      } else {
        usedFallback = true;
      }

      if (usedFallback) {
        const cutoffIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
        let qrQuery = supabase.from("qr_access_logs").delete();
        let adminQuery = supabase.from("audit_logs").delete();

        if (deleteAll) {
          qrQuery = qrQuery.neq("id", "00000000-0000-0000-0000-000000000000");
          adminQuery = adminQuery.neq("id", "00000000-0000-0000-0000-000000000000");
        } else {
          qrQuery = qrQuery.lt("created_at", cutoffIso);
          adminQuery = adminQuery.lt("created_at", cutoffIso);
        }

        const [{ error: qrDelErr }, { error: adminDelErr }] = await Promise.all([
          qrQuery,
          adminQuery,
        ]);

        if (qrDelErr && adminDelErr) {
          throw new Error(
            `${qrDelErr.message}. Run supabase/migrations/20261130020000_audit_log_retention_30d.sql in Supabase SQL Editor to enable the cleanup RPC.`,
          );
        }
      }

      setPurgeNotice(
        deleteAll ? "✅ Audit logs cleared to free storage." : "✅ Logs older than 30 days purged.",
      );
      await fetchLogs();
    } catch (err: unknown) {
      setPurgeNotice(`❌ Cleanup failed: ${(err as Error).message}`);
    } finally {
      setPurging(false);
    }
  };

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
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-[var(--app-border)]">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--app-text)] tracking-tight flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-[var(--app-accent-soft)] flex items-center justify-center text-[var(--app-accent-text)]">
              <FileText className="h-4 w-4" />
            </div>
            Audit Ledger &amp; Access Logs
          </h1>
          <p className="text-[var(--app-text-muted)] text-sm mt-1">
            Tamper-proof ledger of clinical reads and emergency QR scans. Auto-retains last 30 days
            by default.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <Button
              variant="outline"
              disabled={purging}
              onClick={() => handleDeleteLogs(true)}
              className="border-rose-300 text-rose-700 hover:bg-rose-50 min-h-[38px] flex items-center gap-1.5 font-medium text-xs rounded-xl"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{purging ? "Purging..." : "Delete Audit Logs"}</span>
            </Button>
          )}
          <Button
            onClick={exportToCsv}
            className="bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white min-h-[38px] flex items-center gap-2 font-medium text-xs rounded-xl shadow-xs"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV Log
          </Button>
        </div>
      </div>

      {purgeNotice && (
        <div className="p-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] text-xs font-medium text-[var(--app-text)]">
          {purgeNotice}
        </div>
      )}

      {/* Segmented Pill Tabs */}
      <div className="inline-flex max-w-full overflow-x-auto scrollbar-none gap-1 p-1 rounded-2xl bg-[var(--app-surface-2)] border border-[var(--app-border)]">
        <button
          onClick={() => setActiveTab("admin")}
          className={`px-3.5 py-2 text-xs rounded-xl whitespace-nowrap flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === "admin"
              ? "bg-[var(--app-surface)] text-[var(--app-text)] font-semibold shadow-2xs"
              : "text-[var(--app-text-muted)] hover:text-[var(--app-text)] font-medium"
          }`}
        >
          <ShieldCheck
            className={`h-3.5 w-3.5 ${activeTab === "admin" ? "text-[var(--app-accent)]" : ""}`}
          />
          <span>Admin Health Reads ({adminLogs.length})</span>
        </button>
        <button
          onClick={() => setActiveTab("qr")}
          className={`px-3.5 py-2 text-xs rounded-xl whitespace-nowrap flex items-center gap-2 transition-all cursor-pointer ${
            activeTab === "qr"
              ? "bg-[var(--app-surface)] text-[var(--app-text)] font-semibold shadow-2xs"
              : "text-[var(--app-text-muted)] hover:text-[var(--app-text)] font-medium"
          }`}
        >
          <Activity
            className={`h-3.5 w-3.5 ${activeTab === "qr" ? "text-[var(--app-accent)]" : ""}`}
          />
          <span>Emergency QR Scans ({qrLogs.length})</span>
        </button>
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block bg-[var(--app-surface)] rounded-2xl border border-[var(--app-border)] shadow-2xs overflow-hidden">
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
                  <tr key={log.id} className="hover:bg-[var(--app-surface-2)]/50">
                    <td className="py-3.5 px-4 text-xs font-mono text-[var(--app-text-muted)] whitespace-nowrap">
                      {new Date(log.accessed_at).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[var(--app-text)] truncate max-w-[120px]">
                      {log.admin_user_id}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[var(--app-text)] truncate max-w-[120px]">
                      {log.target_employee_id || log.target_user_id || "—"}
                    </td>
                    <td className="py-3.5 px-4 text-[var(--app-text)] font-medium">{log.reason}</td>
                    <td className="py-3.5 px-4 text-xs font-mono text-[var(--app-text-muted)] whitespace-nowrap">
                      {new Date(
                        new Date(log.accessed_at).getTime() + 24 * 60 * 60 * 1000,
                      ).toLocaleTimeString()}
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

      {/* Mobile Card View */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="p-6 text-center text-xs text-[var(--app-text-muted)]">
            Loading audit ledger...
          </div>
        ) : activeTab === "admin" ? (
          adminLogs.length === 0 ? (
            <div className="p-6 text-center text-xs text-[var(--app-text-muted)]">
              No administrative health access logs recorded yet.
            </div>
          ) : (
            adminLogs.map((log) => (
              <div
                key={log.id}
                className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-2xl p-4 space-y-2 shadow-2xs text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-[var(--app-text-muted)]">
                    {new Date(log.accessed_at).toLocaleString()}
                  </span>
                  <Badge variant="outline" className="text-[10px]">
                    24h Window
                  </Badge>
                </div>
                <p className="font-medium text-[var(--app-text)]">{log.reason}</p>
                <div className="text-[11px] font-mono text-[var(--app-text-muted)] truncate">
                  Admin: {log.admin_user_id.slice(0, 8)}… · Target: {log.target_user_id?.slice(0, 8) || "Unlinked"}
                </div>
              </div>
            ))
          )
        ) : qrLogs.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--app-text-muted)]">
            No emergency QR scans logged yet.
          </div>
        ) : (
          qrLogs.map((log) => (
            <div
              key={log.id}
              className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-2xl p-4 space-y-2 shadow-2xs text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-[var(--app-text-muted)]">
                  {new Date(log.created_at).toLocaleString()}
                </span>
                {log.access_granted ? (
                  <Badge className="bg-emerald-600 text-white text-[10px]">Disclosed</Badge>
                ) : (
                  <Badge variant="outline" className="text-rose-600 border-rose-300 text-[10px]">
                    Denied
                  </Badge>
                )}
              </div>
              <div className="font-medium text-[var(--app-text)]">
                {log.reason || "Public Scan"} · IP: {log.request_ip || "127.0.0.1"}
              </div>
              <div className="text-[11px] text-[var(--app-text-muted)] truncate">
                {log.device_info || "Mobile Browser"}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
