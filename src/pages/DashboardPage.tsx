import React, { useState, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import {
  Users,
  CreditCard,
  ShieldCheck,
  Activity,
  ArrowRight,
  KeyRound,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { LandingPage } from "@/pages/LandingPage";

export const DashboardPage: React.FC = () => {
  const { user, organizationId, role, employeeId, loading: authLoading } = useAuth();
  const [stats, setStats] = useState({
    totalEmployees: 0,
    issuedCards: 0,
    activeConsents: 0,
    emergencyScans: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading || !user) return;
    let cancelled = false;

    const loadDashboardStats = async () => {
      setLoading(true);
      try {
        const [empRes, cardRes, consentRes, scanRes] = await Promise.all([
          supabase.from("employees").select("*", { count: "exact", head: true }).is("deleted_at", null),
          supabase.from("id_cards").select("*", { count: "exact", head: true }).eq("status", "active"),
          supabase
            .from("consents")
            .select("*", { count: "exact", head: true })
            .eq("health_data_consent", true)
            .is("withdrawn_at", null),
          supabase.from("qr_access_logs").select("*", { count: "exact", head: true }),
        ]);

        if (!cancelled) {
          setStats({
            totalEmployees: empRes.count || 0,
            issuedCards: cardRes.count || 0,
            activeConsents: consentRes.count || 0,
            emergencyScans: scanRes.count || 0,
          });
        }
      } catch (e) {
        console.warn("Stats load error:", e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadDashboardStats();
    return () => {
      cancelled = true;
    };
  }, [organizationId, authLoading, user]);

  if (!authLoading && !user) {
    return <LandingPage />;
  }

  return (
    <div className="space-y-6">
      {/* Editorial Hero Banner */}
      <div className="bg-[var(--app-surface)] rounded-2xl p-6 sm:p-8 text-[var(--app-text)] shadow-2xs border border-[var(--app-border)] flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="max-w-2xl space-y-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] uppercase font-bold tracking-wider bg-[var(--app-accent-soft)] text-[var(--app-accent-text)] px-2.5 py-0.5 rounded-full border border-[var(--app-border)]">
              Family Health & Identity
            </span>
            <span className="text-[11px] font-medium text-[var(--app-text-muted)]">
              DPDP Act 2023 Compliant
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--app-text)]">
            Family Health & Emergency Identity
          </h1>
          <p className="text-[var(--app-text-muted)] text-sm leading-relaxed">
            Centralized family & staff directory with cryptographic 128-bit QR emergency cards,
            granular visibility ceilings, and audit-governed health records.
          </p>
        </div>
        <div className="flex sm:flex-col gap-2.5 shrink-0 w-full sm:w-auto">
          {role === "employee" ? (
            <>
              <Link to={employeeId ? `/employees/${employeeId}` : "/claim"} className="flex-1 sm:flex-initial">
                <Button
                  size="sm"
                  className="bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white font-medium shadow-xs text-xs min-h-[40px] w-full rounded-xl px-4"
                >
                  <Users className="h-4 w-4 mr-1.5" /> My Health ID &amp; Family
                </Button>
              </Link>
              <Link to="/privacy" className="flex-1 sm:flex-initial">
                <Button
                  size="sm"
                  variant="outline"
                  className="border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-text)] hover:bg-[var(--app-surface-2)] font-medium text-xs min-h-[40px] w-full rounded-xl px-4"
                >
                  <ShieldCheck className="h-4 w-4 mr-1.5 text-[var(--app-accent)]" /> Privacy &amp; Consent
                </Button>
              </Link>
            </>
          ) : (
            <>
              <Link to="/employees" className="flex-1 sm:flex-initial">
                <Button
                  size="sm"
                  className="bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white font-medium shadow-xs text-xs min-h-[40px] w-full rounded-xl px-4"
                >
                  <Users className="h-4 w-4 mr-1.5" /> Manage Directory
                </Button>
              </Link>
              <Link to="/cards" className="flex-1 sm:flex-initial">
                <Button
                  size="sm"
                  variant="outline"
                  className="border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-text)] hover:bg-[var(--app-surface-2)] font-medium text-xs min-h-[40px] w-full rounded-xl px-4"
                >
                  <CreditCard className="h-4 w-4 mr-1.5 text-[var(--app-accent)]" /> Card Studio
                </Button>
              </Link>
            </>
          )}
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[var(--app-surface)] rounded-2xl border border-[var(--app-border)] p-5 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--app-text-muted)]">
              Total Members
            </span>
            <div className="h-8 w-8 rounded-xl bg-[var(--app-accent-soft)] flex items-center justify-center text-[var(--app-accent-text)]">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="font-display text-3xl font-bold text-[var(--app-text)]">
            {loading ? "..." : stats.totalEmployees}
          </div>
          <p className="text-xs text-[var(--app-text-muted)]">Active roster records</p>
        </div>

        <div className="bg-[var(--app-surface)] rounded-2xl border border-[var(--app-border)] p-5 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--app-text-muted)]">
              Active ID Cards
            </span>
            <div className="h-8 w-8 rounded-xl bg-[var(--app-surface-2)] flex items-center justify-center text-[var(--app-accent)]">
              <CreditCard className="h-4 w-4" />
            </div>
          </div>
          <div className="font-display text-3xl font-bold text-[var(--app-text)]">
            {loading ? "..." : stats.issuedCards}
          </div>
          <p className="text-xs text-[var(--app-text-muted)]">CR80 tokens generated</p>
        </div>

        <div className="bg-[var(--app-surface)] rounded-2xl border border-[var(--app-border)] p-5 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--app-text-muted)]">
              Active Consents
            </span>
            <div className="h-8 w-8 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="font-display text-3xl font-bold text-emerald-700 dark:text-emerald-400">
            {loading ? "..." : stats.activeConsents}
          </div>
          <p className="text-xs text-[var(--app-text-muted)]">DPDP compliant grants</p>
        </div>

        <div className="bg-[var(--app-surface)] rounded-2xl border border-[var(--app-border)] p-5 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--app-text-muted)]">
              Emergency Scans
            </span>
            <div className="h-8 w-8 rounded-xl bg-rose-500/10 flex items-center justify-center text-rose-600 dark:text-rose-400">
              <Activity className="h-4 w-4" />
            </div>
          </div>
          <div className="font-display text-3xl font-bold text-[var(--app-text)]">
            {loading ? "..." : stats.emergencyScans}
          </div>
          <p className="text-xs text-[var(--app-text-muted)]">Audit-logged resolutions</p>
        </div>
      </div>

      {/* Quick Action Cards (Admins & HR only) */}
      {role !== "employee" && (
      <div className="space-y-3 pt-1">
        <h2 className="font-display text-lg font-bold text-[var(--app-text)]">Operations & Tools</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link
            to="/cards"
            className="group bg-[var(--app-surface)] rounded-2xl border border-[var(--app-border)] p-5 shadow-2xs hover:border-[var(--app-accent)] transition-all flex flex-col justify-between"
          >
            <div className="space-y-3">
              <div className="h-10 w-10 rounded-xl bg-[var(--app-accent-soft)] border border-[var(--app-border)] flex items-center justify-center text-[var(--app-accent-text)] group-hover:bg-[var(--app-accent)] group-hover:text-white transition-colors">
                <CreditCard className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-[var(--app-text)] text-base">
                  CR80 ID Card Studio
                </h3>
                <p className="text-xs text-[var(--app-text-muted)] mt-1 leading-relaxed">
                  Issue physical CR80 cards with 128-bit SHA-256 emergency QR codes, 300/600 DPI
                  exports, and 10-up A4 bulk printing.
                </p>
              </div>
            </div>
            <div className="pt-4 flex items-center text-xs font-semibold text-[var(--app-accent)]">
              Open Studio{" "}
              <ArrowRight className="h-3.5 w-3.5 ml-1 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>

          <Link
            to="/employees"
            className="group bg-[var(--app-surface)] rounded-2xl border border-[var(--app-border)] p-5 shadow-2xs hover:border-[var(--app-accent)] transition-all flex flex-col justify-between"
          >
            <div className="space-y-3">
              <div className="h-10 w-10 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] flex items-center justify-center text-[var(--app-accent)] group-hover:bg-[var(--app-accent)] group-hover:text-white transition-colors">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-[var(--app-text)] text-base">
                  Member Directory
                </h3>
                <p className="text-xs text-[var(--app-text-muted)] mt-1 leading-relaxed">
                  Filter by department, manage member codes, import via bulk CSV, and view clinical
                  dossiers with logged reason gates.
                </p>
              </div>
            </div>
            <div className="pt-4 flex items-center text-xs font-semibold text-[var(--app-accent)]">
              Browse Directory{" "}
              <ArrowRight className="h-3.5 w-3.5 ml-1 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>

          <Link
            to="/permissions"
            className="group bg-[var(--app-surface)] rounded-2xl border border-[var(--app-border)] p-5 shadow-2xs hover:border-[var(--app-accent)] transition-all flex flex-col justify-between"
          >
            <div className="space-y-3">
              <div className="h-10 w-10 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] flex items-center justify-center text-[var(--app-text)] group-hover:bg-[var(--app-accent)] group-hover:text-white transition-colors">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-[var(--app-text)] text-base">
                  Permissions & Ceilings
                </h3>
                <p className="text-xs text-[var(--app-text-muted)] mt-1 leading-relaxed">
                  Grant granular section edit rights (Personal, Family, Health) and configure the
                  emergency disclosure ceiling.
                </p>
              </div>
            </div>
            <div className="pt-4 flex items-center text-xs font-semibold text-[var(--app-accent)]">
              Configure Matrix{" "}
              <ArrowRight className="h-3.5 w-3.5 ml-1 group-hover:translate-x-1 transition-transform" />
            </div>
          </Link>
        </div>
      </div>
      )}
    </div>
  );
};
